// Avisa o TypeScript que window.faxina pode existir (é o preload que cria).
import type { FaxinaApi } from '../../shared/types'

declare global {
  interface Window {
    faxina?: FaxinaApi
  }
}

export {}
