// Catálogo do que o Sweepwise sabe reconhecer, com a explicação de cada coisa.
// É só texto e caminhos: não toca no disco. O processo principal usa para
// procurar; a demonstração usa para mostrar os mesmos textos.
import type { Safety } from './types'

export interface CacheEntry {
  id: string
  label: string
  /**
   * Começa com %LOCALAPPDATA%, %APPDATA%, %TEMP% ou %USERPROFILE%.
   * Um "*" vale qualquer subpasta (ex.: os perfis do Chrome).
   */
  path: string
  safety: Safety
  whatIs: string
  ifDeleted: string
}

const SHADER = {
  safety: 'caution' as const,
  whatIs: 'Shaders (efeitos gráficos) já compilados de jogos e programas.',
  ifDeleted:
    'Os jogos compilam de novo: a primeira abertura de cada jogo fica mais lenta e pode engasgar um pouco nos primeiros minutos.'
}

const BROWSER = {
  safety: 'safe' as const,
  whatIs: 'Cópias de imagens, scripts e páginas dos sites que você visitou.',
  ifDeleted: 'Os sites carregam um pouco mais devagar na primeira visita. Logins, senhas e favoritos não são afetados.'
}

export const CACHE_CATALOG: CacheEntry[] = [
  {
    id: 'temp',
    label: 'Arquivos temporários do Windows',
    path: '%TEMP%',
    safety: 'safe',
    whatIs: 'Arquivos que os programas criam enquanto rodam e esquecem de apagar.',
    ifDeleted: 'Nada muda. Arquivos que estiverem em uso agora são pulados.'
  },
  {
    id: 'crashdumps',
    label: 'Relatórios de travamento',
    path: '%LOCALAPPDATA%\\CrashDumps',
    safety: 'safe',
    whatIs: 'Cópias da memória salvas quando algum programa travou.',
    ifDeleted: 'Nada muda. Só serviriam para investigar travamentos antigos.'
  },
  { id: 'd3dscache', label: 'Cache de shaders do DirectX', path: '%LOCALAPPDATA%\\D3DSCache', ...SHADER },
  { id: 'nvidia-dx', label: 'Cache de shaders da NVIDIA (DirectX)', path: '%LOCALAPPDATA%\\NVIDIA\\DXCache', ...SHADER },
  { id: 'nvidia-gl', label: 'Cache de shaders da NVIDIA (OpenGL)', path: '%LOCALAPPDATA%\\NVIDIA\\GLCache', ...SHADER },
  { id: 'amd-dx', label: 'Cache de shaders da AMD (DirectX)', path: '%LOCALAPPDATA%\\AMD\\DxCache', ...SHADER },
  { id: 'amd-dxc', label: 'Cache de shaders da AMD (DXC)', path: '%LOCALAPPDATA%\\AMD\\DxcCache', ...SHADER },
  { id: 'amd-gl', label: 'Cache de shaders da AMD (OpenGL)', path: '%LOCALAPPDATA%\\AMD\\GLCache', ...SHADER },
  {
    id: 'steam-html',
    label: 'Steam: páginas da loja',
    path: '%LOCALAPPDATA%\\Steam\\htmlcache',
    safety: 'safe',
    whatIs: 'Páginas da loja e da comunidade da Steam guardadas no PC.',
    ifDeleted: 'A Steam baixa de novo ao abrir a loja. Seus jogos não são afetados.'
  },
  { id: 'chrome', label: 'Google Chrome: cache', path: '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\*\\Cache', ...BROWSER },
  { id: 'chrome-code', label: 'Google Chrome: cache de código', path: '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\*\\Code Cache', ...BROWSER },
  { id: 'edge', label: 'Microsoft Edge: cache', path: '%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\*\\Cache', ...BROWSER },
  { id: 'edge-code', label: 'Microsoft Edge: cache de código', path: '%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\*\\Code Cache', ...BROWSER },
  { id: 'opera-gx', label: 'Opera GX: cache', path: '%LOCALAPPDATA%\\Opera Software\\Opera GX Stable\\Cache', ...BROWSER },
  { id: 'firefox', label: 'Firefox: cache', path: '%LOCALAPPDATA%\\Mozilla\\Firefox\\Profiles\\*\\cache2', ...BROWSER },
  {
    id: 'discord',
    label: 'Discord: cache',
    path: '%APPDATA%\\discord\\Cache',
    safety: 'safe',
    whatIs: 'Imagens, vídeos e figurinhas dos chats que você abriu.',
    ifDeleted: 'O Discord baixa de novo quando você abrir o chat. Mensagens e conta não são afetadas.'
  },
  {
    id: 'discord-code',
    label: 'Discord: cache de código',
    path: '%APPDATA%\\discord\\Code Cache',
    safety: 'safe',
    whatIs: 'Partes do próprio Discord já preparadas para abrir mais rápido.',
    ifDeleted: 'O Discord prepara de novo; a próxima abertura demora um pouco mais.'
  },
  {
    id: 'spotify',
    label: 'Spotify: músicas guardadas',
    path: '%LOCALAPPDATA%\\Spotify\\Storage',
    safety: 'caution',
    whatIs: 'Músicas tocadas recentemente, guardadas para não baixar de novo.',
    ifDeleted: 'As músicas voltam a ser baixadas ao tocar. Músicas salvas para ouvir offline podem precisar ser baixadas de novo.'
  },
  {
    id: 'capcut',
    label: 'CapCut: cache',
    path: '%LOCALAPPDATA%\\CapCut\\User Data\\Cache',
    safety: 'safe',
    whatIs: 'Prévias, miniaturas e arquivos temporários de edição do CapCut.',
    ifDeleted:
      'Seus projetos não são afetados: o CapCut recria as prévias. A primeira abertura de um projeto pode demorar mais, e efeitos baixados podem ser baixados de novo.'
  },
  {
    id: 'adobe-media',
    label: 'Adobe: cache de mídia',
    path: '%APPDATA%\\Adobe\\Common\\Media Cache Files',
    safety: 'safe',
    whatIs: 'Áudio e prévias que o Premiere e o After Effects geram dos seus vídeos.',
    ifDeleted: 'São recriados ao abrir o projeto, que demora um pouco mais na primeira vez.'
  },
  {
    id: 'vscode',
    label: 'VS Code: cache',
    path: '%APPDATA%\\Code\\Cache',
    safety: 'safe',
    whatIs: 'Arquivos temporários da parte web do VS Code.',
    ifDeleted: 'Nada muda. Configurações e extensões não são afetadas.'
  },
  {
    id: 'vscode-data',
    label: 'VS Code: dados em cache',
    path: '%APPDATA%\\Code\\CachedData',
    safety: 'safe',
    whatIs: 'Código do VS Code já preparado para abrir mais rápido.',
    ifDeleted: 'O VS Code prepara de novo; a próxima abertura demora um pouco mais.'
  },
  {
    id: 'npm',
    label: 'Cache do npm',
    path: '%LOCALAPPDATA%\\npm-cache',
    safety: 'safe',
    whatIs: 'Pacotes que o npm já baixou, guardados para os próximos projetos.',
    ifDeleted: 'O próximo npm install baixa de novo o que precisar.'
  },
  {
    id: 'yarn',
    label: 'Cache do Yarn',
    path: '%LOCALAPPDATA%\\Yarn\\Cache',
    safety: 'safe',
    whatIs: 'Pacotes que o Yarn já baixou.',
    ifDeleted: 'O próximo yarn install baixa de novo o que precisar.'
  },
  {
    id: 'pip',
    label: 'Cache do pip (Python)',
    path: '%LOCALAPPDATA%\\pip\\cache',
    safety: 'safe',
    whatIs: 'Pacotes Python que o pip já baixou.',
    ifDeleted: 'O próximo pip install baixa de novo o que precisar.'
  },
  {
    id: 'gradle',
    label: 'Cache do Gradle',
    path: '%USERPROFILE%\\.gradle\\caches',
    safety: 'caution',
    whatIs: 'Bibliotecas baixadas para projetos Android e Java.',
    ifDeleted: 'O próximo build baixa tudo de novo, o que pode demorar bastante.'
  },
  {
    id: 'nuget',
    label: 'Pacotes do NuGet (.NET)',
    path: '%USERPROFILE%\\.nuget\\packages',
    safety: 'caution',
    whatIs: 'Bibliotecas baixadas para projetos C# e .NET.',
    ifDeleted: 'O próximo build de cada projeto baixa de novo o que precisar.'
  },
  {
    id: 'unity-cache',
    label: 'Unity: pacotes baixados',
    path: '%LOCALAPPDATA%\\Unity\\cache',
    safety: 'caution',
    whatIs: 'Pacotes do Unity e da Asset Store que já foram baixados.',
    ifDeleted: 'São baixados de novo quando algum projeto precisar.'
  }
]

/** Pastas que ferramentas de desenvolvimento recriam sozinhas. */
export const LEFTOVER_TEXT = {
  node_modules: {
    dirName: 'node_modules',
    label: 'node_modules',
    whatIs: 'Bibliotecas que o npm baixou para este projeto, que está parado.',
    ifDeleted: 'Nada se perde: rode "npm install" no projeto para baixar de novo.'
  },
  unity: {
    dirName: 'Library',
    label: 'Library do Unity',
    whatIs: 'Arquivos que o Unity gera a partir da pasta Assets deste projeto parado.',
    ifDeleted: 'O Unity recria tudo ao abrir o projeto (a primeira abertura demora).'
  },
  godot: {
    dirName: '.godot',
    label: '.godot (cache do Godot)',
    whatIs: 'Cache de importação do Godot deste projeto parado.',
    ifDeleted: 'O Godot reimporta tudo ao abrir o projeto (a primeira abertura demora).'
  }
} as const

export type LeftoverType = keyof typeof LEFTOVER_TEXT

export const STALE_TEXT = {
  whatIs: (age: string) => `Nenhum arquivo aqui dentro mudou ${age}.`,
  ifDeleted:
    'Só você sabe se ainda precisa. Confira antes se não tem fotos, documentos ou saves de jogo. Vai para a Lixeira, então dá para voltar atrás.'
}

/** Pasta parada com programas (.exe) dentro: pode ser um programa portátil, sem instalador. */
export const STALE_PROGRAM_TEXT = {
  whatIs: (age: string) => `Nenhum arquivo aqui dentro mudou ${age}. Tem programas (.exe) dentro: pode ser um programa que roda sem instalador.`,
  ifDeleted:
    'Se for um programa que você ainda usa, ele para de abrir. Confira antes. Vai para a Lixeira, então dá para voltar atrás.'
}

export const DOWNLOAD_TEXT = {
  whatIs: (age: string) => `Instalador ou arquivo compactado baixado ${age}.`,
  ifDeleted: 'Se precisar de novo, é só baixar outra vez (de preferência a versão mais nova).'
}

/** Extensões de arquivos baixados que costumam sobrar depois de instalar. */
export const DOWNLOAD_EXTENSIONS = ['.exe', '.msi', '.zip', '.rar', '.7z', '.iso']
