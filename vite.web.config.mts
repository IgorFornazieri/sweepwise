// Build "só web" da tela, sem Electron. Sem o Electron não existe acesso ao
// disco, então a tela usa dados de demonstração (src/renderer/src/demoApi.ts).
// É isso que vai para o GitHub Pages, para qualquer pessoa testar no navegador.
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  root: here('./src/renderer'),
  base: './',
  plugins: [react()],
  define: { __DEMO__: 'true' },
  build: {
    outDir: here('./dist-web'),
    emptyOutDir: true,
    // React + MUI juntos passam um pouco de 500 KB; é esperado.
    chunkSizeWarningLimit: 800
  }
})
