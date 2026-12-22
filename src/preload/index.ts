// Preload: roda antes da tela carregar e é a ÚNICA ponte entre a tela e o Node.
// Ele expõe em window.sweepwise só estas funções, nada mais.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { SweepwiseApi, FullScanProgress } from '../shared/types'
import { CHANNELS, PROGRESS_CHANNEL, type InvokeName } from '../shared/channels'

/** Pergunta ao processo principal pelo canal da função `name` (ver shared/channels.ts). */
function call<K extends InvokeName>(name: K) {
  return (...args: Parameters<SweepwiseApi[K]>) => ipcRenderer.invoke(CHANNELS[name], ...args) as ReturnType<SweepwiseApi[K]>
}

const api: SweepwiseApi = {
  scanCaches: call('scanCaches'),
  pickFolder: call('pickFolder'),
  scanStale: call('scanStale'),
  listDrives: call('listDrives'),
  fullScan: call('fullScan'),
  cancelScan: call('cancelScan'),
  // "invoke" é pergunta e resposta; o andamento é o contrário: o processo
  // principal manda mensagens sozinho, e a tela fica ouvindo.
  onFullScanProgress: (callback) => {
    const listener = (_event: IpcRendererEvent, progress: FullScanProgress) => callback(progress)
    ipcRenderer.on(PROGRESS_CHANNEL, listener)
    return () => ipcRenderer.removeListener(PROGRESS_CHANNEL, listener)
  },
  clean: call('clean'),
  showInFolder: call('showInFolder')
}

contextBridge.exposeInMainWorld('sweepwise', api)
