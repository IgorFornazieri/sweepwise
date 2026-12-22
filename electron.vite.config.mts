// Configuração do electron-vite: ele roda o Vite três vezes, uma para cada
// "pedaço" do app Electron.
//   main     -> processo principal (Node.js: acessa arquivos, abre janelas)
//   preload  -> ponte segura entre o Node e a tela
//   renderer -> a tela em React (roda no Chrome embutido)
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    // original-fs vem embutido no Electron (ver src/main/fs.ts): não é para empacotar.
    build: { rollupOptions: { external: ['original-fs'] } }
  },
  preload: {},
  renderer: {
    plugins: [react()],
    // O app instalado nunca vira a demonstração (ver src/renderer/src/api.ts).
    define: { __DEMO__: 'false' }
  }
})
