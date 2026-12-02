// DSH session-log bridge for the standalone desktop pet.
//
// The three DSH-only features (per-turn cost, question/approval prompts, and
// the conversation-name module) are driven by the same `session/event` stream
// the real DSH host feeds the widget.  DSH persists that stream locally as
// `sessions/<project>/<session-id>/session.v4.jsonl.zstd` (one JSON event per
// line, concatenated zstd frames).  We tail the newest session log and feed
// the *unchanged* widget plugin handlers with those exact events, so the
// original accounting / wait-state / title logic runs as-is.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { detectDshHomes } from './lib/dsh-homes.mjs'

const require = createRequire(import.meta.url)
let fzstd = null
try { fzstd = require('fzstd') } catch (err) { fzstd = null }

const POLL_MS = 1000

function safeReadJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch (err) { return null }
}

function cacheInfo(file) {
  const j = safeReadJson(file)
  if (!j || !j.record || !j.record.rows) return null
  const rows = j.record.rows
  const val = (k) => (rows[k] && rows[k].val !== undefined ? rows[k].val : null)
  const title = typeof val('title') === 'string' ? val('title') : ''
  const meta = val('sessionListMetadata') || {}
  const identity = j.record.identity || {}
  return {
    title,
    blank: meta.blank === true,
    lastPromptAt: Number(meta.lastPromptAt) || 0,
    cwd: identity.cwd || '',
    model: (((val('modelSelection') || {}).lastUsed) || {}).model || '',
    sub: !!(identity.origin === 'subagent' || identity.parentSession),
  }
}

function newestCache(homes) {
  let best = null
  for (const home of homes) {
    const dir = path.join(home, 'storages', 'session_projcache', 'sessions')
    let names = []
    try { names = fs.readdirSync(dir) } catch (err) { continue }
    for (const name of names) {
      if (!/^session-.+\.json$/.test(name)) continue
      const file = path.join(dir, name)
      let st = null
      try { st = fs.statSync(file) } catch (err) { continue }
      const info = cacheInfo(file)
      if (!info || info.sub) continue
      const id = name.slice('session-'.length, -'.json'.length)
      const cand = { home, file, id, mtimeMs: st.mtimeMs, ...info }
      if (!best || st.mtimeMs > best.mtimeMs) best = cand
    }
  }
  return best
}

function findLog(home, id) {
  const sessions = path.join(home, 'sessions')
  let projects = []
  try { projects = fs.readdirSync(sessions) } catch (err) { return '' }
  for (const project of projects) {
    const dir = path.join(sessions, project, 'session-' + id)
    for (const name of ['session.v4.jsonl.zstd', 'session.v3.jsonl.zstd', 'session.v2.jsonl.zstd']) {
      const f = path.join(dir, name)
      try { if (fs.statSync(f).isFile()) return f } catch (err) {}
    }
  }
  return ''
}

function newestLog(homes) {
  let best = ''
  let bestMs = -1
  for (const home of homes) {
    const sessions = path.join(home, 'sessions')
    let projects = []
    try { projects = fs.readdirSync(sessions) } catch (err) { continue }
    for (const project of projects) {
      const pdir = path.join(sessions, project)
      let dirs = []
      try { dirs = fs.readdirSync(pdir) } catch (err) { continue }
      for (const d of dirs) {
        const dir = path.join(pdir, d)
        let files = []
        try { files = fs.readdirSync(dir) } catch (err) { continue }
        for (const name of files) {
          if (!/^session\.v\d+\.jsonl\.zstd$/.test(name)) continue
          const f = path.join(dir, name)
          try {
            const st = fs.statSync(f)
            if (st.mtimeMs > bestMs) { bestMs = st.mtimeMs; best = f }
          } catch (err) {}
        }
      }
    }
  }
  return best
}

function parseLines(text) {
  const out = []
  for (const line of String(text || '').split('\n')) {
    const s = line.trim()
    if (!s) continue
    try {
      const o = JSON.parse(s)
      if (o && typeof o.type === 'string') out.push(o)
    } catch (err) {}
  }
  return out
}

export function startDshBridge({ emit, log = () => {}, dshHome = '' } = {}) {
  if (!fzstd) { log('bridge: fzstd unavailable, DSH features disabled'); return { stop() {} } }
  if (typeof emit !== 'function') return { stop() {} }

  const homes = detectDshHomes({ extra: [dshHome].filter(Boolean) })
  if (!homes.length) {
    log('bridge: no DSH data folder found, DSH features disabled')
    return { stop() {} }
  }
  log('bridge: watching ' + homes.join(' | '))

  let current = null
  let timer = null
  let stopped = false
  let lastTitle = ''

  function emitEvent(session, ev, state) {
    if (!ev || typeof ev.type !== 'string') return
    if (typeof ev.seq === 'number') {
      if (ev.seq <= state.lastSeq) return
      state.lastSeq = ev.seq
    }
    if (ev.type === 'session/title' && ev.data && ev.data.title) {
      const t = String(ev.data.title).trim()
      if (t) { session.name = t; session.title = t }
    }
    emit('session/event', session, ev)
  }

  function emitTitle(session, title) {
    const t = String(title || '').trim()
    if (!t || t === lastTitle) return
    lastTitle = t
    session.name = t
    session.title = t
    emit('session/event', session, { type: 'session/title', seq: 0, time: Date.now(), data: { title: t } })
  }

  function attach(cache, homes) {
    const logPath = findLog(cache.home, cache.id) || newestLog(homes)
    if (!logPath) { log('bridge: no session log found'); return null }
    let buf
    try { buf = fs.readFileSync(logPath) } catch (err) { log('bridge: read log failed ' + err); return null }
    let text
    try { text = Buffer.from(fzstd.decompress(buf)).toString('utf8') } catch (err) { log('bridge: decompress failed ' + err); return null }
    const parsed = parseLines(text)
    const header = parsed.find((x) => x.type === 'session') || {}
    const session = { id: header.id || ('session-' + cache.id), name: cache.title || '', title: cache.title || '' }
    let title = cache.title || ''
    for (const ev of parsed) {
      if (ev.type === 'session/title' && ev.data && ev.data.title) title = ev.data.title
    }
    session.name = title; session.title = title
    lastTitle = title
    if (title) emit('session/event', session, { type: 'session/title', seq: 0, time: Date.now(), data: { title } })

    let lastStart = -1
    for (let i = 0; i < parsed.length; i++) if (parsed[i].type === 'turn/start') lastStart = i
    let ended = false
    for (let i = lastStart + 1; i < parsed.length; i++) {
      if (parsed[i].type === 'turn/end') { ended = true; break }
    }
    const replayFrom = (lastStart >= 0 && !ended) ? lastStart : parsed.length
    let maxSeq = 0
    for (const ev of parsed) if (typeof ev.seq === 'number' && ev.seq > maxSeq) maxSeq = ev.seq
    const state = { logPath, offset: buf.length, lastSeq: 0, session, textBuf: '', cacheId: cache.id, cacheHome: cache.home }
    // Replay the open turn (if any) so a turn already in progress is accounted
    // from its first message, and pending question/approval events are restored.
    for (let i = replayFrom; i < parsed.length; i++) {
      const ev = parsed[i]
      if (ev.type === 'session') continue
      // A turn that ended before attach must not re-emit its turn/end (it would
      // pop a cost bubble for an old turn); replayFrom already excludes that.
      emitEvent(session, ev, state)
    }
    // Everything already in the file has been considered; only newer seqs are live.
    state.lastSeq = Math.max(state.lastSeq, maxSeq)
    try {
      state.decoder = new fzstd.Decompress((chunk) => {
        state.textBuf += Buffer.from(chunk).toString('utf8')
        let idx
        while ((idx = state.textBuf.indexOf('\n')) >= 0) {
          const line = state.textBuf.slice(0, idx)
          state.textBuf = state.textBuf.slice(idx + 1)
          if (!line.trim()) continue
          let ev = null
          try { ev = JSON.parse(line) } catch (err) { continue }
          if (!ev || ev.type === 'session') continue
          emitEvent(session, ev, state)
        }
      })
    } catch (err) {
      log('bridge: decoder init failed ' + err)
      return null
    }
    log('bridge: attached ' + path.basename(path.dirname(logPath)) + ' (' + buf.length + ' bytes, replay from ' + replayFrom + '/' + parsed.length + ')')
    return state
  }

  function poll() {
    if (stopped) return
    try {
      const cache = newestCache(homes)
      if (!cache) return
      if (!current || current.cacheId !== cache.id) {
        if (current) emit('session/disposed', current.session)
        current = attach(cache, homes)
        return
      }
      // Title may be projected before the corresponding log event arrives.
      if (cache.title && cache.title !== lastTitle) emitTitle(current.session, cache.title)
      let st = null
      try { st = fs.statSync(current.logPath) } catch (err) { return }
      if (st.size < current.offset) {
        // Log replaced/rotated: re-attach from scratch.
        emit('session/disposed', current.session)
        current = attach(cache, homes)
        return
      }
      if (st.size === current.offset) return
      const fd = fs.openSync(current.logPath, 'r')
      try {
        const len = st.size - current.offset
        const buf = Buffer.allocUnsafe(len)
        const read = fs.readSync(fd, buf, 0, len, current.offset)
        current.offset += read
        if (read > 0) current.decoder.push(new Uint8Array(buf.subarray(0, read)))
      } finally {
        try { fs.closeSync(fd) } catch (err) {}
      }
    } catch (err) {
      log('bridge: poll error ' + (err && err.stack || err))
    }
  }

  try { poll() } catch (err) {}
  timer = setInterval(poll, POLL_MS)
  try { timer.unref && timer.unref() } catch (err) {}

  return {
    stop() {
      stopped = true
      if (timer) { try { clearInterval(timer) } catch (err) {}; timer = null }
    },
  }
}
