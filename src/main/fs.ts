// Acesso ao disco "cru" para a varredura.
//
// Dentro do Electron, o módulo "fs" normal abre arquivos .asar (os pacotes de
// outros apps Electron, como Discord, VS Code, Upscayl...) como se fossem
// pastas, com datas e tamanhos de dentro do pacote. Para um limpador de disco
// isso atrapalha: um .asar é um arquivo só. O Electron oferece o mesmo fs sem
// esse truque, no módulo "original-fs". Fora do Electron (nos testes), usamos
// o fs do Node, que já é assim.
import * as nodeFsPromises from 'node:fs/promises'

type FsPromises = typeof nodeFsPromises

function pick(): FsPromises {
  if (!process.versions.electron) return nodeFsPromises
  // (Marcado como externo no electron.vite.config.mts.)
  return (require('original-fs') as typeof import('node:fs')).promises as unknown as FsPromises
}

export const fsp = pick()
