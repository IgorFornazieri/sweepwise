// Decide de onde vêm os dados:
// - dentro do Electron existe window.sweepwise (criado pelo preload) -> disco de verdade;
// - num navegador comum não existe -> dados de demonstração.
import type { SweepwiseApi } from '../../shared/types'
import { createDemoApi } from './demoApi'

export const isDemo = typeof window === 'undefined' || !window.sweepwise

export const api: SweepwiseApi = isDemo ? createDemoApi() : window.sweepwise!
