// Configuração do electron-vite: ele roda o Vite três vezes, uma para cada
// "pedaço" do app Electron.
//   main     -> processo principal (Node.js: acessa arquivos, abre janelas)
//   preload  -> ponte segura entre o Node e a tela
//   renderer -> a tela em React (roda no Chrome embutido)
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [react()]
  }
})
