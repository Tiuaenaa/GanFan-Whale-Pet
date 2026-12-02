// Minimal host shim: reuses the real DSH widget plugin (lib/index.js) unchanged,
// but provides only the handful of services it actually touches.
//
// The plugin is a Cordis plugin: it calls root.effect/root.on/root.inject, then
// registers HTTP routes on ctx.webServer and asks for ctx.credentials,
// ctx.get('connection'|'sessionTitle'|'deepseekAccount') and ctx.on(...).
// We implement exactly those, so every route / feature of the plugin keeps
// working outside DSH.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }

export async function startHost({ dataDir, packageRoot, credentials, indexHtml, dshHome = '', log = () => {} }) {
  // Keep the real DSH home for the read-only session bridge before pointing the
  // widget's own storage at this app's data folder.
  const realDshHome = dshHome || process.env.DSH_HOME || ''
  process.env.DSH_HOME = dataDir

  const routes = new Map()
  let indexTap = null
  const disposers = []
  const listeners = new Map()

  function on(name, fn) {
    if (typeof fn !== 'function') return () => {}
    if (!listeners.has(name)) listeners.set(name, new Set())
    listeners.get(name).add(fn)
    return () => { try { listeners.get(name).delete(fn) } catch (err) {} }
  }

  function emit(name, ...args) {
    const set = listeners.get(name)
    if (!set || set.size === 0) return
    for (const fn of Array.from(set)) {
      try { fn(...args) } catch (err) { log('listener error (' + name + '): ' + (err && err.stack || err)) }
    }
  }

  const ctx = {
    webServer: {
      register(route) {
        if (!route || typeof route.path !== 'string' || typeof route.handler !== 'function') {
          throw new Error('invalid route registration')
        }
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      },
      tapIndex(fn) {
        if (typeof fn === 'function') indexTap = fn
        return () => { indexTap = null }
      },
    },
    credentials,
    connection: null,
    get() { return null },
    on,
    emit,
    effect(fn) {
      try {
        const d = fn()
        if (typeof d === 'function') disposers.push(d)
      } catch (err) { log('effect error: ' + (err && err.stack || err)) }
      return () => {}
    },
    inject(_deps, cb) {
      try { cb(ctx) } catch (err) { log('inject error: ' + (err && err.stack || err)) }
    },
  }

  const root = {
    effect: ctx.effect,
    on,
    inject: ctx.inject,
  }

  const entry = pathToFileURL(path.join(packageRoot, 'lib', 'index.js')).href
  const mod = await import(entry)
  if (!mod || !mod.default || typeof mod.default.apply !== 'function') {
    throw new Error('widget host plugin entry not found: ' + entry)
  }
  mod.default.apply(root)
  log(`host plugin loaded, routes=${routes.size}`)

  // Feed the plugin's own session/event handlers from the DSH session log so
  // per-turn cost, question/approval prompts and the conversation name work
  // without modifying either side's code.
  let bridge = null
  if (process.env.DSHPET_NO_DSH === '1') {
    log('session bridge disabled by DSHPET_NO_DSH')
  } else {
    try {
      const { startDshBridge } = await import('./dsh-log-bridge.mjs')
      bridge = startDshBridge({ emit, log, dshHome: realDshHome })
    } catch (err) {
      log('session bridge failed: ' + (err && err.stack || err))
    }
  }

  let html = String(indexHtml || '<!doctype html><html><body></body></html>')
  try { if (indexTap) html = indexTap(html) } catch (err) { log('tapIndex error: ' + err) }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = url.pathname

      if (pathname === '/' || pathname === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(html)
        return
      }

      const route = routes.get(pathname)
      if (route) {
        await route.handler(req, res)
        return
      }

      if (pathname === '/branding.js') {
        const file = path.join(packageRoot, 'branding.js')
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(fs.readFileSync(file))
        return
      }

      if (pathname === '/deskpet-overlay.js') {
        const file = path.join(packageRoot, 'overlay.js')
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(fs.readFileSync(file))
        return
      }

      if (pathname === '/favicon.ico') {
        res.writeHead(204)
        res.end()
        return
      }

      res.writeHead(404, JSON_HEADERS)
      res.end(JSON.stringify({ ok: false, error: 'not found' }))
    } catch (err) {
      log('request error: ' + (err && err.stack || err))
      try {
        if (!res.headersSent) res.writeHead(500, JSON_HEADERS)
        res.end(JSON.stringify({ ok: false, error: String(err && err.message || err) }))
      } catch (e2) {}
    }
  })

  // A stable origin keeps the widget's localStorage (position, role, last seq)
  // across restarts.  Fall back to an ephemeral port only if it is taken.
  const fixedPort = Number(process.env.DSHPET_PORT || 47821)
  const listen = (port) => new Promise((resolve, reject) => {
    const onError = (err) => { server.removeListener('listening', onListening); reject(err) }
    const onListening = () => { server.removeListener('error', onError); resolve() }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
  try {
    await listen(fixedPort)
  } catch (err) {
    log('port ' + fixedPort + ' unavailable (' + (err && err.message || err) + '), using an ephemeral port')
    await listen(0)
  }
  const port = server.address().port
  log('http listening on 127.0.0.1:' + port)

  return {
    port,
    routes,
    server,
    close() {
      try { if (bridge) bridge.stop() } catch (err) {}
      for (const d of disposers) { try { d() } catch (err) {} }
      return new Promise((resolve) => server.close(() => resolve()))
    },
  }
}
