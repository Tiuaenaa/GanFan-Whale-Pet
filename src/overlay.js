// Desktop hit-testing bridge.
//
// The overlay window covers the whole primary screen.  It must be click-through
// everywhere except the whale / bubbles / menus, otherwise it would swallow
// every click on the desktop.  Electron's `setIgnoreMouseEvents(true, {forward:
// true})` keeps delivering mousemove events to this renderer, so we can decide
// per movement whether the cursor is over an interactive widget element.
(function () {
  var api = window.__deskPet
  if (!api || typeof api.setIgnore !== 'function') return

  var interactive = false
  var queued = false
  var lastX = -1
  var lastY = -1
  var pressed = false
  var outsideSince = 0
  var LEAVE_GRACE_MS = 350

  // While a widget popup / modal is open, the whole overlay must accept input.
  // Otherwise a click in the gap between the whale and the panel (or a click
  // made right after the panel opened) can fall through to the desktop and the
  // panel looks "unclickable".  Every one of these popups closes itself on an
  // outside pointerdown, so one click dismisses it and returns the desktop.
  var PANEL_SELECTORS = [
    '.dshwv-menu.dshwv-menu-open',
    '.dshwv-audiomask', '.dshwv-cropmask', '.dshwv-gifmask', '.dshwv-confirmmask',
    '.dshwv-snapmask', '.dshwv-bubmask', '.dshwv-framemask', '.dshwv-usage-mask',
    '.dshwv-resmask', '.dshwv-usagepanel', '.dshwv-qedit', '.dshwv-rolelist',
    '.dshwv-audiolist', '.dshwv-slotlist', '.dshwv-custmenu',
  ]

  function anyPanelOpen() {
    for (var i = 0; i < PANEL_SELECTORS.length; i++) {
      var el = document.querySelector(PANEL_SELECTORS[i])
      if (!el) continue
      var cs = window.getComputedStyle(el)
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue
      if (parseFloat(cs.opacity) === 0) continue
      if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) continue
      var r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) continue
      return true
    }
    return false
  }

  function isWidgetHit(x, y) {
    try {
      if (anyPanelOpen()) return true
      if (document.querySelector('.dshwv-dragging')) return true
      var stack = document.elementsFromPoint(x, y) || []
      for (var i = 0; i < stack.length; i++) {
        var el = stack[i]
        if (!el || el === document.documentElement || el === document.body) continue
        var cs = window.getComputedStyle(el)
        if (!cs) continue
        if (cs.display === 'none' || cs.visibility === 'hidden') continue
        if (parseFloat(cs.opacity) === 0) continue
        var pe = cs.pointerEvents
        if (pe && pe !== 'none') return true
      }
    } catch (err) {}
    return false
  }

  function apply(next, buttons) {
    var desired = !!(next || buttons)
    if (desired) {
      outsideSince = 0
      if (interactive) return
      interactive = true
      api.setIgnore(false)
      return
    }
    if (!interactive) return
    if (!outsideSince) outsideSince = Date.now()
    if (Date.now() - outsideSince < LEAVE_GRACE_MS) return
    outsideSince = 0
    interactive = false
    api.setIgnore(true)
  }

  function check(x, y, buttons) {
    lastX = x
    lastY = y
    if (queued) return
    queued = true
    var run = function () {
      queued = false
      apply(isWidgetHit(lastX, lastY), buttons)
    }
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(run)
    else setTimeout(run, 16)
  }

  window.addEventListener('mousemove', function (e) {
    check(e.clientX, e.clientY, e.buttons)
  }, true)

  // Main polls the OS cursor so the first click works even if the pointer was
  // already resting on the pet when the app started.
  if (typeof api.onCursor === 'function') {
    api.onCursor(function (point) {
      if (!point) return
      var x = point.css ? point.x : (point.x - (window.screenX || 0))
      var y = point.css ? point.y : (point.y - (window.screenY || 0))
      check(x, y, pressed ? 1 : 0)
    })
  }

  window.addEventListener('mousedown', function (e) {
    pressed = true
    if (!interactive && !isWidgetHit(e.clientX, e.clientY)) {
      // The cursor reached a transparent area without a move (e.g. warp):
      // restore click-through immediately so the next click is not swallowed.
      apply(false, 0)
    }
  }, true)

  window.addEventListener('mouseup', function (e) {
    pressed = false
    check(e.clientX, e.clientY, 0)
  }, true)

  window.addEventListener('blur', function () {
    if (interactive) apply(false, 0)
  })

  // One overlay spans every monitor, so the widget's viewport is the union of
  // all work areas (which can include a void below the shorter monitor).  Keep
  // the pet inside a real monitor: on first show, if its default bottom-right
  // lands in the void, move it to the primary screen's bottom-right.
  var LAYOUT = null
  try { LAYOUT = (api.layout && api.layout()) || null } catch (err) { LAYOUT = null }
  function ensurePosition() {
    if (!LAYOUT || !LAYOUT.monitors || !LAYOUT.monitors.length) return
    var root = document.querySelector('.dshwv-root')
    if (!root) return
    var r = root.getBoundingClientRect()
    if (!r || r.width < 2 || r.height < 2) return
    var cx = r.left + r.width / 2
    var cy = r.top + r.height / 2
    var inside = false
    for (var i = 0; i < LAYOUT.monitors.length; i++) {
      var m = LAYOUT.monitors[i].css
      if (cx >= m.x && cx <= m.x + m.w && cy >= m.y && cy <= m.y + m.h) { inside = true; break }
    }
    if (inside) return
    var target = null
    for (var j = 0; j < LAYOUT.monitors.length; j++) {
      if (LAYOUT.monitors[j].primary) { target = LAYOUT.monitors[j]; break }
    }
    if (!target) target = LAYOUT.monitors[0]
    var c = target.css
    var x = Math.max(c.x, c.x + c.w - r.width - 8)
    var y = Math.max(c.y, c.y + c.h - r.height - 8)
    try {
      root.style.left = x + 'px'
      root.style.top = y + 'px'
      root.style.right = 'auto'
      root.style.bottom = 'auto'
      localStorage.setItem('dshw-pos', JSON.stringify({ v: 2, hAnchor: 'left', hDist: Math.round(x), vAnchor: 'top', vDist: Math.round(y) }))
    } catch (err) {}
  }
  if (LAYOUT) {
    var seedTimer = setInterval(function () {
      if (document.querySelector('.dshwv-root')) {
        ensurePosition()
        clearInterval(seedTimer)
      }
    }, 100)
    setInterval(ensurePosition, 500)
  }

  // Start click-through until the pointer proves it is over the pet.
  api.setIgnore(true)
})()
