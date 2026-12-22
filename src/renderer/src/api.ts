// Decide de onde vêm os dados. Isso é decidido na COMPILAÇÃO (__DEMO__):
// - no app Electron, __DEMO__ = false: os dados vêm de window.sweepwise
//   (criado pelo preload), ou seja, do disco de verdade;
// - no site de demonstração e nos testes, __DEMO__ = true: dados de mentira.
// Se o app instalado não achar a ponte (o preload não carregou), ele mostra um
// erro em vez de virar a demonstração sem avisar.
import type { SweepwiseApi } from '../../shared/types'
import { createDemoApi } from './demoApi'

export const isDemo: boolean = __DEMO__

/** O app de verdade abriu sem a ponte com o disco. */
export const bridgeMissing = !isDemo && (typeof window === 'undefined' || !window.sweepwise)

/** Uma API que recusa tudo, para a tela não quebrar enquanto mostra o erro. */
function unavailableApi(): SweepwiseApi {
  const fail = async () => {
    throw new Error('A ponte com o disco não carregou.')
  }
  return {
    scanCaches: fail,
    pickFolder: fail,
    scanStale: fail,
    listDrives: async () => [],
    fullScan: fail,
    cancelScan: async () => {},
    onFullScanProgress: () => () => {},
    clean: fail,
    showInFolder: async () => {}
  }
}

export const api: SweepwiseApi = isDemo ? createDemoApi() : (window.sweepwise ?? unavailableApi())
