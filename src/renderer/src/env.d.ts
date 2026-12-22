// Avisa o TypeScript que window.sweepwise pode existir (é o preload que cria).
import type { SweepwiseApi } from '../../shared/types'

/** true só no site de demonstração e nos testes (ver vite.web.config.mts e vitest.config.mts). */
declare global {
  const __DEMO__: boolean

  interface Window {
    sweepwise?: SweepwiseApi
  }
}

export {}
