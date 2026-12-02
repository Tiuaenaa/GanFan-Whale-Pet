const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('__deskPet', {
  setIgnore: (ignore) => ipcRenderer.send('deskpet:ignore', !!ignore),
  hide: () => ipcRenderer.send('deskpet:hide'),
  quit: () => ipcRenderer.send('deskpet:quit'),
  state: () => ipcRenderer.invoke('deskpet:state'),
  layout: () => ipcRenderer.sendSync('deskpet:layout'),
  onCursor: (cb) => ipcRenderer.on('deskpet:cursor', (_event, point) => { try { cb(point) } catch (err) {} }),
})
