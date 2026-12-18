// Avisa o TypeScript que window.sweepwise pode existir (é o preload que cria).
import type { SweepwiseApi } from '../../shared/types'

declare global {
  interface Window {
    sweepwise?: SweepwiseApi
  }
}

export {}
