// Decide de onde vêm os dados:
// - dentro do Electron existe window.faxina (criado pelo preload) -> disco de verdade;
// - num navegador comum não existe -> dados de demonstração.
import type { FaxinaApi } from '../../shared/types'
import { createDemoApi } from './demoApi'

export const isDemo = typeof window === 'undefined' || !window.faxina

export const api: FaxinaApi = isDemo ? createDemoApi() : window.faxina!
