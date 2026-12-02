const {
  app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen, shell, dialog,
  safeStorage, globalShortcut,
} = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const APP_DIR = __dirname
const APP_NAME = 'DSH-Whale-Pet'
const TEST_MODE = process.env.DSHPET_TEST === '1' || process.argv.includes('--test')

app.setName('GanFan Whale Pet')
app.setAppUserModelId('dev.ganfan.whalepet')
// Keep the data folder name stable so existing installs keep their settings.
// DSHPET_DATA_DIR is for tests and portable runs only.
app.setPath(
  'userData',
  process.env.DSHPET_DATA_DIR
    ? path.resolve(process.env.DSHPET_DATA_DIR)
    : path.join(app.getPath('appData'), APP_NAME),
)

const DATA_DIR = app.getPath('userData')
const LOG_DIR = path.join(DATA_DIR, 'logs')
const LOG_FILE = path.join(LOG_DIR, 'main.log')

fs.mkdirSync(LOG_DIR, { recursive: true })
function log(msg) {
  const line = `[${new Date().toISOString()}] ${String(msg)}\n`
  try { fs.appendFileSync(LOG_FILE, line) } catch (err) {}
  try { console.log(line.trimEnd()) } catch (err) {}
}

process.on('uncaughtException', (err) => log('uncaughtException: ' + (err && err.stack || err)))
process.on('unhandledRejection', (err) => log('unhandledRejection: ' + (err && err.stack || err)))

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
// Use one device scale for the whole transparent desktop window.  With
// per-monitor DPI a window spanning 125% + 150% screens gets resized by
// Windows (the pet cannot cover both); rendering at 100% makes the window's
// DIP size equal physical pixels and lets one window cover the whole virtual
// desktop.  The pet is a bit smaller; its own scale slider still works.
if (!TEST_MODE) app.commandLine.appendSwitch('force-device-scale-factor', '1')

// Optional escape hatch for drivers that cannot composite the transparent
// overlay; normal runs keep hardware acceleration for smooth animations.
if (process.env.DSHPET_GPU === '0') app.disableHardwareAcceleration()

if (TEST_MODE) app.commandLine.appendSwitch('remote-debugging-port', '9333')
if (process.env.DSHPET_DEBUG === '1') app.commandLine.appendSwitch('remote-debugging-port', '9334')

let win = null
let tray = null
let host = null
let quitting = false
let cursorTimer = null
let lastIgnore = null
let scaleSyncing = false

function startCursorWatch() {
  if (TEST_MODE || cursorTimer) return
  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed() || !win.isVisible()) return
    try {
      const p = screen.getCursorScreenPoint()
      let x = p.x
      let y = p.y
      let css = false
      if (cachedLayout && cachedLayout.monitors && cachedLayout.monitors.length) {
        const d = screen.getDisplayNearestPoint(p)
        const s = d && d.scaleFactor ? d.scaleFactor : 1
        x = (p.x * s - cachedLayout.phys.left) / cachedLayout.targetScale
        y = (p.y * s - cachedLayout.phys.top) / cachedLayout.targetScale
        css = true
      }
      win.webContents.send('deskpet:cursor', { x, y, css })
    } catch (err) {}
  }, 120)
}

/* ------------------------------------------------------------------ */
/* data + credentials migration                                        */
/* ------------------------------------------------------------------ */

// Filled in after app.whenReady(); never contains a hard-coded personal path.
let dshHomes = []
let saveDshHome = null

function copyIfMissing(src, dst) {
  try {
    if (!fs.existsSync(src) || fs.existsSync(dst)) return false
    fs.cpSync(src, dst, { recursive: true, force: false, errorOnExist: false })
    return true
  } catch (err) {
    log('copy failed ' + src + ' -> ' + dst + ': ' + (err && err.message || err))
    return false
  }
}

function migrateData() {
  if (process.env.DSHW_NO_MIGRATE === '1') { log('data migration disabled by DSHW_NO_MIGRATE'); return }
  if (!dshHomes.length) { log('no DSH data folder found; skip data migration'); return }
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const marker = path.join(DATA_DIR, '.standalone-migrated-v1')
  if (fs.existsSync(marker)) return
  let copied = 0
  for (const home of dshHomes) {
    try {
      if (!fs.existsSync(home)) continue
      for (const name of fs.readdirSync(home)) {
        if (!/^(\.dshw[-.].*|whale-(roles|audio|bubble-imgs))$/.test(name)) continue
        if (copyIfMissing(path.join(home, name), path.join(DATA_DIR, name))) copied += 1
      }
    } catch (err) { log('migrate scan failed ' + home + ': ' + (err && err.message || err)) }
  }
  try { fs.writeFileSync(marker, new Date().toISOString()) } catch (err) {}
  log('data migration copied ' + copied + ' item(s) into ' + DATA_DIR)
}

function parseCredentialRefs(file) {
  const out = {}
  let inRefs = false
  let txt = ''
  try { txt = fs.readFileSync(file, 'utf8') } catch (err) { return out }
  for (const line of txt.split(/\r?\n/)) {
    if (/^refs:\s*$/.test(line)) { inRefs = true; continue }
    if (!inRefs) continue
    if (/^\S/.test(line)) break
    const m = /^\s+([A-Za-z0-9_]+)\s*:\s*(.*)$/.exec(line)
    if (!m) continue
    let value = m[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (value && !value.startsWith('ref:') && !value.startsWith('secret:')) out[m[1]] = value
  }
  return out
}

class CredentialStore {
  constructor(dir, file) {
    this.file = file || path.join(dir, 'credentials.bin')
    this.map = {}
    this.encrypted = false
    this.load()
  }

  load() {
    try {
      if (!fs.existsSync(this.file)) return
      const raw = fs.readFileSync(this.file)
      if (raw.subarray(0, 5).toString('ascii') === 'ENC1:') {
        if (safeStorage.isEncryptionAvailable()) {
          const json = safeStorage.decryptString(Buffer.from(raw.subarray(5).toString('ascii'), 'base64'))
          this.map = JSON.parse(json) || {}
          this.encrypted = true
        }
      } else {
        this.map = JSON.parse(raw.toString('utf8')) || {}
      }
    } catch (err) { log('credentials load failed: ' + (err && err.message || err)) }
  }

  save() {
    const json = JSON.stringify(this.map)
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const enc = safeStorage.encryptString(json)
        fs.writeFileSync(this.file, Buffer.concat([Buffer.from('ENC1:', 'ascii'), Buffer.from(enc.toString('base64'), 'ascii')]), { mode: 0o600 })
        this.encrypted = true
      } else {
        fs.writeFileSync(this.file, json, { encoding: 'utf8', mode: 0o600 })
      }
    } catch (err) { log('credentials save failed: ' + (err && err.message || err)) }
  }

  resolve(ref) {
    if (!ref) return null
    // A key in the environment wins over the local store: handy for a quick
    // test and for portable installs that never write credentials to disk.
    const envValue = process.env[ref]
    if (envValue) return { value: String(envValue) }
    if (!Object.prototype.hasOwnProperty.call(this.map, ref)) return null
    // DSH's credential service returns a record; the widget host reads `.value`.
    return { value: this.map[ref] }
  }

  set(ref, value) {
    if (!ref) return
    this.map[String(ref)] = String(value)
    this.save()
  }

  delete(ref) {
    if (!ref) return
    delete this.map[String(ref)]
    this.save()
  }
}

function migrateCredentials(store) {
  if (process.env.DSHW_NO_MIGRATE === '1') return
  if (store.resolve('DEEPSEEK_API_KEY')) return
  if (!dshHomes.length) {
    log('no DSH data folder found; balance will show 未配置 until a key is added')
    return
  }
  for (const home of dshHomes) {
    const file = path.join(home, '.credentials.yaml')
    if (!fs.existsSync(file)) continue
    const refs = parseCredentialRefs(file)
    let n = 0
    for (const [key, value] of Object.entries(refs)) {
      if (!store.resolve(key)) { store.set(key, value); n += 1 }
    }
    if (n > 0) log('migrated ' + n + ' credential(s) from ' + file)
    if (store.resolve('DEEPSEEK_API_KEY')) return
  }
  log('no DEEPSEEK_API_KEY found in DSH credential files; balance will show 未配置 until a key is added')
}

/* ------------------------------------------------------------------ */
/* window                                                              */
/* ------------------------------------------------------------------ */

function desktopLayout(forceScale) {
  const displays = screen.getAllDisplays()
  const primary = screen.getPrimaryDisplay()
  const list = displays.map((d) => {
    const a = d.workArea || d.bounds
    const s = d.scaleFactor || 1
    return {
      id: d.id,
      label: d.label,
      primary: String(d.id) === String(primary.id),
      scaleFactor: s,
      phys: { x: a.x * s, y: a.y * s, w: a.width * s, h: a.height * s },
    }
  })
  const left = Math.min(...list.map((x) => x.phys.x))
  const top = Math.min(...list.map((x) => x.phys.y))
  const right = Math.max(...list.map((x) => x.phys.x + x.phys.w))
  const bottom = Math.max(...list.map((x) => x.phys.y + x.phys.h))
  // Render at the primary display's scale (the window's effective DPI on this
  // machine).  The whole physical work-area union is divided by that scale, so
  // the transparent window physically covers every monitor.  If the renderer
  // reports a different DPI after loading, did-finish-load recomputes with it.
  const S = Number(forceScale) || ((list.find((x) => x.primary) || list[0]).scaleFactor || 1)
  const monitors = list.map((x) => ({
    id: x.id,
    label: x.label,
    primary: x.primary,
    scaleFactor: x.scaleFactor,
    css: {
      x: (x.phys.x - left) / S,
      y: (x.phys.y - top) / S,
      w: x.phys.w / S,
      h: x.phys.h / S,
    },
  }))
  return {
    bounds: {
      x: Math.round(left / S),
      y: Math.round(top / S),
      width: Math.max(320, Math.round((right - left) / S)),
      height: Math.max(240, Math.round((bottom - top) / S)),
    },
    targetScale: S,
    phys: { left, top, right, bottom },
    monitors,
  }
}

let cachedLayout = null

function displayBounds() {
  cachedLayout = desktopLayout()
  try { log('desktop: ' + JSON.stringify(cachedLayout)) } catch (err) {}
  return cachedLayout.bounds
}

function resetPosition() {
  if (!win || win.isDestroyed()) return
  try {
    win.webContents.executeJavaScript("try{localStorage.removeItem('dshw-pos')}catch(e){}; location.reload()")
  } catch (err) { log('reset position reload failed: ' + err) }
}

function createWindow(port) {
  const b = displayBounds()
  const opts = TEST_MODE
    ? { x: 80, y: 80, width: 760, height: 700, transparent: false, backgroundColor: '#dfe7f5' }
    : {
        x: b.x, y: b.y, width: b.width, height: b.height,
        transparent: true, backgroundColor: '#00000000',
      }

  win = new BrowserWindow(Object.assign({}, opts, {
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: !TEST_MODE,
    alwaysOnTop: !TEST_MODE,
    hasShadow: false,
    focusable: true,
    show: false,
    icon: appIcon(),
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  }))

  win.setMenuBarVisibility(false)
  try { win.webContents.setBackgroundThrottling(false) } catch (err) {}
  if (!TEST_MODE) {
    win.setAlwaysOnTop(true, 'screen-saver')
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    win.setIgnoreMouseEvents(true, { forward: true })
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const base = `http://127.0.0.1:${port}/`
    if (!url.startsWith(base)) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    }
  })
  win.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    if (level >= 2) log(`renderer[${level}] ${message} (${sourceId}:${line})`)
  })
  win.webContents.on('render-process-gone', (_e, details) => {
    log('renderer gone: ' + JSON.stringify(details))
    if (!quitting) setTimeout(() => { try { win.reload() } catch (err) {} }, 800)
  })
  win.webContents.on('did-fail-load', (_e, code, desc) => {
    log('did-fail-load ' + code + ' ' + desc)
    if (!quitting) setTimeout(() => { try { win.loadURL(`http://127.0.0.1:${port}/`) } catch (err) {} }, 1000)
  })
  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript('({inner:[innerWidth,innerHeight],dpr:devicePixelRatio,screen:[screenX,screenY],screenSize:[screen.width,screen.height]})')
      .then((info) => {
        log('renderer viewport: ' + JSON.stringify(info))
        if (TEST_MODE || !cachedLayout) return
        const dpr = Number(info && info.dpr) || cachedLayout.targetScale
        if (Math.abs(dpr - cachedLayout.targetScale) > 0.01 && !scaleSyncing) {
          scaleSyncing = true
          cachedLayout = desktopLayout(dpr)
          try { win.setBounds(cachedLayout.bounds) } catch (err) { log('dpr setBounds failed: ' + err) }
          log('sync layout to dpr ' + dpr + ' ' + JSON.stringify(cachedLayout.bounds))
          try { win.webContents.reload() } catch (err) {}
        }
      })
      .catch(() => {})
  })

  win.once('ready-to-show', () => {
    if (TEST_MODE) win.show()
    else win.showInactive()
    log('window shown ' + JSON.stringify(win.getBounds()))
    if (!TEST_MODE) {
      // Windows can clamp a frameless window created on a secondary display;
      // re-apply the target work area once the window exists.
      try {
        win.setBounds(displayBounds())
        log('bounds after ready ' + JSON.stringify(win.getBounds()))
      } catch (err) { log('bounds after ready failed: ' + err) }
    }
  })
  win.on('close', (event) => {
    // Closing the overlay (Alt+F4) should hide the pet, not leave a tray-only
    // process with no way to bring it back.
    if (!quitting) {
      event.preventDefault()
      win.hide()
    }
  })
  win.on('closed', () => { win = null })

  win.loadURL(`http://127.0.0.1:${port}/`).catch((err) => log('loadURL failed: ' + err))
}

function fitWindowToDisplay() {
  if (!win || win.isDestroyed() || TEST_MODE) return
  scaleSyncing = false
  cachedLayout = desktopLayout()
  try { win.setBounds(cachedLayout.bounds) } catch (err) { log('setBounds failed: ' + err) }
  try { win.webContents.reload() } catch (err) {}
}

// Dev-only: DSHPET_TEST=1 DSHPET_SCREENSHOT=docs/screenshot.png npm start
// opens the opaque test window, clicks the pet once, saves a PNG and exits.
function setupScreenshotCapture() {
  const target = process.env.DSHPET_SCREENSHOT
  if (!target || !TEST_MODE || !win) return
  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        await win.webContents.executeJavaScript(
          "(() => { const el = document.querySelector('.dshwv-img'); if (el) el.click(); return !!el })()",
        )
      } catch (err) { log('screenshot click failed: ' + err) }
      setTimeout(async () => {
        try {
          if (!win || win.isDestroyed()) return
          const image = await win.webContents.capturePage()
          const out = path.resolve(target)
          fs.mkdirSync(path.dirname(out), { recursive: true })
          fs.writeFileSync(out, image.toPNG())
          log('screenshot saved: ' + out)
        } catch (err) { log('screenshot failed: ' + err) }
        quitting = true
        app.quit()
      }, 1400)
    }, 2200)
  })
}

/* ------------------------------------------------------------------ */
/* tray                                                                */
/* ------------------------------------------------------------------ */

function loadImage(file) {
  try {
    const img = nativeImage.createFromBuffer(fs.readFileSync(file))
    return img.isEmpty() ? null : img
  } catch (err) {
    return null
  }
}

function appIcon() {
  return loadImage(path.join(APP_DIR, 'build', 'icon.png')) || nativeImage.createEmpty()
}

function trayImage() {
  const png = loadImage(path.join(APP_DIR, 'build', 'icon.png'))
  if (png) return png.resize({ width: 16, height: 16 })
  const fallback = loadImage(path.join(APP_DIR, 'assets', 'DSniang1.png'))
  return fallback ? fallback.resize({ width: 16, height: 16 }) : nativeImage.createEmpty()
}

function chooseDshHome() {
  const result = dialog.showOpenDialogSync({
    title: '选择 DSH 数据目录（应包含 sessions 与 storages 文件夹）',
    defaultPath: dshHomes[0] || app.getPath('home'),
    properties: ['openDirectory'],
  })
  if (!result || !result[0]) return
  try {
    const saved = saveDshHome ? saveDshHome(DATA_DIR, result[0]) : ''
    if (!saved) throw new Error('未找到保存模块，请重启后再试')
    log('saved DSH home: ' + saved)
    dialog.showMessageBoxSync({
      type: 'info',
      title: '已保存',
      message: '已保存 DSH 数据目录，重启桌宠后生效。',
      detail: saved,
    })
  } catch (err) {
    dialog.showMessageBoxSync({
      type: 'error',
      title: '目录不可用',
      message: String(err && err.message || err),
    })
  }
}

function createTray() {
  try {
    tray = new Tray(trayImage())
    tray.setToolTip('干饭 · DeepSeek 鲸鱼桌宠')
    const rebuild = () => {
      const menu = Menu.buildFromTemplate([
        { label: win && win.isVisible() ? '隐藏桌宠' : '显示桌宠', click: toggleWindow },
        { label: '重新加载', click: () => { try { win && win.reload() } catch (err) {} } },
        { label: '重置桌宠位置', click: resetPosition },
        { label: '打开数据目录', click: () => shell.openPath(DATA_DIR) },
        { label: 'DSH 数据目录…', click: chooseDshHome },
        { type: 'separator' },
        {
          label: '开机启动',
          type: 'checkbox',
          checked: !!app.getLoginItemSettings().openAtLogin,
          click: (item) => app.setLoginItemSettings({ openAtLogin: !!item.checked, path: process.execPath }),
        },
        { type: 'separator' },
        { label: '退出', click: () => { quitting = true; app.quit() } },
      ])
      tray.setContextMenu(menu)
    }
    rebuild()
    tray.on('click', toggleWindow)
    tray.on('right-click', rebuild)
  } catch (err) { log('tray failed: ' + err) }
}

function toggleWindow() {
  if (!win || win.isDestroyed()) return
  if (win.isVisible()) win.hide()
  else { win.showInactive(); if (!TEST_MODE) win.setIgnoreMouseEvents(true, { forward: true }) }
}

/* ------------------------------------------------------------------ */
/* bootstrap                                                           */
/* ------------------------------------------------------------------ */

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) { win.showInactive(); win.focus() }
  })

  app.whenReady().then(async () => {
    try {
      const dshHomesModule = await import('./lib/dsh-homes.mjs')
      saveDshHome = dshHomesModule.saveDshHome
      dshHomes = dshHomesModule.detectDshHomes({
        appData: app.getPath('appData'),
        extra: [
          dshHomesModule.readSavedDshHome(DATA_DIR),
          process.env.DSHW_MIGRATE_FROM,
        ].filter(Boolean),
      })
      log('DSH homes: ' + (dshHomes.length ? dshHomes.join(' | ') : 'not found'))

      migrateData()
      const creds = new CredentialStore(DATA_DIR)
      migrateCredentials(creds)

      const indexHtml = fs.readFileSync(path.join(APP_DIR, 'index.html'), 'utf8')
      const { startHost } = await import('./host-shim.mjs')
      host = await startHost({
        dataDir: DATA_DIR,
        packageRoot: APP_DIR,
        credentials: creds,
        indexHtml,
        dshHome: dshHomes[0] || '',
        log,
      })

      createWindow(host.port)
      setupScreenshotCapture()
      startCursorWatch()
      createTray()

      if (!TEST_MODE) {
        try {
          globalShortcut.register('CommandOrControl+Alt+Shift+Q', () => { quitting = true; app.quit() })
          globalShortcut.register('CommandOrControl+Alt+Shift+H', toggleWindow)
          globalShortcut.register('CommandOrControl+Alt+Shift+R', resetPosition)
        } catch (err) { log('globalShortcut failed: ' + err) }
      }

      screen.on('display-metrics-changed', fitWindowToDisplay)
      screen.on('display-added', fitWindowToDisplay)
      screen.on('display-removed', fitWindowToDisplay)
    } catch (err) {
      log('bootstrap failed: ' + (err && err.stack || err))
      app.quit()
    }
  })

  app.on('before-quit', () => { quitting = true })

  app.on('will-quit', () => {
    if (cursorTimer) { try { clearInterval(cursorTimer) } catch (err) {} cursorTimer = null }
    try { globalShortcut.unregisterAll() } catch (err) {}
    try { if (host) host.close() } catch (err) {}
  })

  app.on('window-all-closed', () => {
    if (quitting) app.quit()
  })
}

ipcMain.on('deskpet:ignore', (_event, ignore) => {
  if (TEST_MODE) return
  if (!win || win.isDestroyed()) return
  try {
    if (ignore) win.setIgnoreMouseEvents(true, { forward: true })
    else win.setIgnoreMouseEvents(false)
    if (ignore !== lastIgnore) {
      lastIgnore = ignore
      log('click-through=' + (ignore ? 'on' : 'off'))
    }
  } catch (err) { log('setIgnoreMouseEvents failed: ' + err) }
})

ipcMain.on('deskpet:quit', () => { quitting = true; app.quit() })
ipcMain.on('deskpet:hide', toggleWindow)
ipcMain.on('deskpet:layout', (event) => { try { event.returnValue = cachedLayout } catch (err) { event.returnValue = null } })

ipcMain.handle('deskpet:state', () => ({
  test: TEST_MODE,
  dataDir: DATA_DIR,
  version: app.getVersion(),
  bounds: win && !win.isDestroyed() ? win.getBounds() : null,
  display: displayBounds(),
}))
