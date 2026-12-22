// Processo principal do Electron: é o "programa" em si. Ele cria a janela
// e carrega nela a tela React. Roda em Node.js, então pode mexer no disco.
import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { registerIpc } from './ipc'

// "Sweepwise.exe --smoke-test": abre a janela, confere que a ponte com o disco
// (o preload) carregou e sai com 0 (ok) ou 1. O GitHub roda isso no app
// empacotado antes de publicar uma versão (release.yml).
const smokeTest = process.argv.includes('--smoke-test')

function createWindow(): void {
  const win = new BrowserWindow({
    show: !smokeTest,
    width: 1100,
    height: 760,
    minWidth: 760,
    minHeight: 560,
    title: 'Sweepwise',
    autoHideMenuBar: true,
    // Janela sem a barra de título padrão: a tela desenha a própria barra,
    // e o Windows só sobrepõe os botões de minimizar/maximizar/fechar.
    backgroundColor: '#090c0b',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#8a9892', height: 40 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Segurança: a tela não tem acesso ao Node. Só ao que o preload expõe.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // Links externos abrem no navegador, não dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  // Em desenvolvimento (npm run dev) o Vite serve a tela com recarga instantânea.
  // No app final, a tela é um arquivo HTML já compilado.
  if (smokeTest) {
    const fail = setTimeout(() => app.exit(2), 30_000)
    win.webContents.once('did-finish-load', async () => {
      const bridge = await win.webContents.executeJavaScript('typeof window.sweepwise === "object" && typeof window.sweepwise.clean === "function"')
      const drawn = await win.webContents.executeJavaScript('document.getElementById("root")?.childElementCount > 0')
      clearTimeout(fail)
      app.exit(bridge && drawn ? 0 : 1)
    })
  }

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
