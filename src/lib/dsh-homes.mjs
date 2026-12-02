// Locate DSH data directories without hard-coding anybody's install path.
//
// DSH keeps sessions under `<home>/sessions` and its local storages under
// `<home>/storages`.  A normal install points DSH_HOME at `%APPDATA%\...`
// (or `~/.dsh`); portable/custom installs can put it on any drive, so the
// folder picker in the tray saves an explicit path in `dsh-home.txt`.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function defaultAppDataDir() {
  if (process.env.APPDATA) return process.env.APPDATA
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support')
  return path.join(os.homedir(), '.config')
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory() } catch (err) { return false }
}

/** A directory looks like a DSH home when it has both sessions/ and storages/. */
export function isDshHome(dir) {
  if (!dir) return false
  return isDir(path.join(dir, 'sessions')) && isDir(path.join(dir, 'storages'))
}

function normalize(p) {
  try { return path.resolve(String(p)) } catch (err) { return '' }
}

/**
 * Return existing DSH homes in priority order.
 *
 * Priority:
 *   1. DSHW_DSH_HOME (this project's override)
 *   2. DSH_HOME (the official environment variable)
 *   3. `extra` paths (for example a folder picked in the tray)
 *   4. common per-user locations
 *   5. every direct child of appData that looks like a DSH home
 *
 * @param {{ appData?: string, home?: string, env?: Record<string,string|undefined>, extra?: string[] }} [options]
 * @returns {string[]}
 */
export function detectDshHomes(options = {}) {
  const appData = options.appData || defaultAppDataDir()
  const home = options.home || os.homedir()
  const env = options.env || process.env
  const extra = Array.isArray(options.extra) ? options.extra : []

  const found = []
  const seen = new Set()
  const add = (value) => {
    const p = normalize(value)
    if (!p) return
    const key = process.platform === 'win32' ? p.toLowerCase() : p
    if (seen.has(key)) return
    seen.add(key)
    if (!isDshHome(p)) return
    found.push(p)
  }

  add(env.DSHW_DSH_HOME)
  add(env.DSH_HOME)
  for (const p of extra) add(p)

  add(path.join(home, '.dsh'))
  add(path.join(appData, 'DSH'))
  add(path.join(appData, 'DeepSeek Harness'))
  add(path.join(appData, 'DeepSeekHarness'))

  // Portable installs often keep the data next to the app under a custom name.
  // A shallow scan of appData finds those without touching the whole disk.
  try {
    for (const name of fs.readdirSync(appData)) {
      add(path.join(appData, name))
    }
  } catch (err) {}

  return found
}

/** Read the path saved by the tray's "DSH data folder" picker. */
export function readSavedDshHome(userDataDir) {
  try {
    const p = fs.readFileSync(path.join(userDataDir, 'dsh-home.txt'), 'utf8').trim()
    return isDshHome(p) ? p : ''
  } catch (err) {
    return ''
  }
}

/** Persist a user-picked DSH home so the next launch can use it. */
export function saveDshHome(userDataDir, dir) {
  const p = normalize(dir)
  if (!isDshHome(p)) throw new Error('所选目录不是 DSH 数据目录（应包含 sessions 与 storages 文件夹）')
  fs.mkdirSync(userDataDir, { recursive: true })
  fs.writeFileSync(path.join(userDataDir, 'dsh-home.txt'), p + os.EOL, 'utf8')
  return p
}
