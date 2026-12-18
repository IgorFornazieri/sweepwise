// Preload: roda antes da tela carregar e é a ÚNICA ponte entre a tela e o Node.
// Ele expõe em window.faxina só estas 5 funções, nada mais.
import { contextBridge, ipcRenderer } from 'electron'
import type { FaxinaApi } from '../shared/types'

const api: FaxinaApi = {
  scanCaches: () => ipcRenderer.invoke('scan:caches'),
  pickFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
  scanStale: (folder, months) => ipcRenderer.invoke('scan:stale', folder, months),
  clean: (ids) => ipcRenderer.invoke('clean', ids),
  showInFolder: (path) => ipcRenderer.invoke('showInFolder', path)
}

contextBridge.exposeInMainWorld('faxina', api)
