// Medição de pastas e as buscas de caches e de pastas paradas (roda no
// processo principal, que tem Node.js).
import { fsp } from './fs'
import { basename, dirname, join, win32 } from 'node:path'
import type { Safety, ScanItem } from '../shared/types'
import { describeAge, isInsidePath, isProtectedPath, isStale, normalizePath, type SystemFolders } from '../shared/rules'
import { STALE_PROGRAM_TEXT, STALE_TEXT, type LeftoverType } from '../shared/catalog'
import { appError } from '../shared/errors'
import { makeBlocker, shouldSkip, type Blocker } from './skipRules'

export interface FolderStats {
  sizeBytes: number
  fileCount: number
  /** Data (ms) do arquivo ou pasta mais nova, sem contar as partes "sem data" (ver MeasureOptions). */
  newestMtime: number
  /**
   * Alguma parte foi pulada por `stopAt` ou não pôde ser lida (pasta ou
   * arquivo). Uma pasta incompleta não vira sugestão e não passa na
   * conferência antes de limpar: levaria junto o que não foi olhado.
   */
  incomplete: boolean
  /** Tem algum .exe lá dentro (pode ser um programa portátil). */
  hasExe: boolean
}

export interface MeasureOptions {
  signal?: AbortSignal
  /**
   * Subpastas que contam no tamanho, mas não na data (os restos de projeto:
   * um `npm install` de ontem não quer dizer que o projeto está em uso).
   */
  undated?: (name: string, siblings: Set<string>) => boolean
  /** Não entra nesta subpasta e marca o resultado como incompleto (ex.: steamapps). */
  stopAt?: Blocker
}

/**
 * A data que conta como "uso" de um arquivo ou pasta: a mais nova entre a
 * última modificação e a criação. Instaladores e cópias preservam a data de
 * modificação, então um programa instalado ontem pode ter arquivos "de 1985".
 * A data de uma pasta muda quando algo entra, sai ou é renomeado nela: uma
 * pasta montada ontem com fotos antigas não está parada.
 */
export function fileActivity(
  info: { mtimeMs: number; birthtimeMs: number },
  useCreationTime = activityOptions.useCreationTime
): number {
  return useCreationTime ? Math.max(info.mtimeMs, info.birthtimeMs || 0) : info.mtimeMs
}

/**
 * Nos testes, os arquivos de exemplo acabaram de ser criados e não dá para
 * mudar a data de criação deles; lá ela é desligada (ver src/test-setup.ts).
 * O arquivo activity.test.ts testa as buscas com ela ligada, como no app.
 */
export const activityOptions = { useCreationTime: true }

/**
 * É um "resto" de projeto, que a ferramenta recria?
 * Só conta se os arquivos do projeto estiverem ao lado (`siblings` = nomes
 * em minúsculas da mesma pasta). Um node_modules sem package.json ao lado
 * (de um plugin ou programa instalado) não é recriado por `npm install`.
 */
export function leftoverType(dirName: string, siblings: Set<string>): LeftoverType | null {
  const n = dirName.toLowerCase()
  if (n === 'node_modules' && siblings.has('package.json')) return 'node_modules'
  if (n === 'library' && siblings.has('assets') && siblings.has('projectsettings')) return 'unity'
  if (n === '.godot' && siblings.has('project.godot')) return 'godot'
  return null
}

/**
 * Quanto um arquivo devolve ao disco se for para a Lixeira (e ela for esvaziada):
 * - com mais de um hard link (ex.: node_modules do pnpm, que aponta para uma
 *   loja central), apagar um nome não libera nada: conta 0;
 * - se ocupa menos do que o tamanho dele (arquivo só na nuvem, como os do
 *   Dropbox e do Google Drive, esparso ou comprimido), conta o que ocupa.
 * Arquivos pequenos (até 4 KB) podem morar dentro da tabela do NTFS e
 * aparecer com 0 blocos: para eles vale o tamanho.
 */
export function diskBytes(info: { size: number; blocks?: number; nlink?: number }): number {
  if ((info.nlink ?? 1) > 1) return 0
  if (info.size > 4096 && typeof info.blocks === 'number') return Math.min(info.size, info.blocks * 512)
  return info.size
}

/** Para não datar as pastas de restos ao medir (`undated` do measureFolder). */
export const isLeftoverDir = (name: string, siblings: Set<string>): boolean => leftoverType(name, siblings) !== null

const NO_NAMES = new Set<string>()

/**
 * Soma o tamanho de tudo dentro de uma pasta e acha a data mais nova
 * (arquivos e pastas, inclusive a própria).
 * - Não segue atalhos/junções (evita contar duas vezes ou entrar em loop).
 * - O que não consegue ler (sem permissão, apagado no meio) marca `incomplete`.
 * - Ver MeasureOptions para as partes sem data e as que não entra.
 */
export async function measureFolder(dir: string, options: MeasureOptions = {}): Promise<FolderStats> {
  const { signal, undated, stopAt } = options
  const stats: FolderStats = { sizeBytes: 0, fileCount: 0, newestMtime: 0, incomplete: false, hasExe: false }
  const pending: { path: string; dated: boolean }[] = []
  const note = (info: { mtimeMs: number; birthtimeMs: number }) => {
    stats.newestMtime = Math.max(stats.newestMtime, fileActivity(info))
  }

  /** Lê uma pasta: soma os arquivos e põe as subpastas na fila. */
  async function readOne(current: string, dated: boolean): Promise<void> {
    let names: string[]
    try {
      names = await fsp.readdir(current)
    } catch {
      stats.incomplete = true
      return
    }
    const siblings = dated && undated ? new Set(names.map((n) => n.toLowerCase())) : NO_NAMES
    for (const name of names) {
      const full = join(current, name)
      let info
      try {
        info = await fsp.lstat(full)
      } catch {
        stats.incomplete = true // sem permissão ou apagado no meio do caminho
        continue
      }
      if (info.isSymbolicLink()) continue
      if (info.isDirectory()) {
        // Dentro de um resto (node_modules) não há o que pular: ele é medido inteiro.
        if (dated && stopAt?.(full, name, basename(current))) {
          stats.incomplete = true
          continue
        }
        const childDated = dated && !undated?.(name, siblings)
        if (childDated) note(info)
        pending.push({ path: full, dated: childDated })
      } else {
        stats.sizeBytes += diskBytes(info)
        stats.fileCount++
        if (name.toLowerCase().endsWith('.exe')) stats.hasExe = true
        if (dated) note(info)
      }
    }
  }

  // Cada "trabalhador" pega pastas da fila até ela esvaziar.
  // Vários trabalhadores ao mesmo tempo = mais rápido. Se a busca for
  // cancelada (signal), eles param na próxima pasta.
  async function worker(): Promise<void> {
    while (pending.length > 0 && !signal?.aborted) {
      const next = pending.pop()!
      await readOne(next.path, next.dated)
    }
  }

  try {
    note(await fsp.lstat(dir))
  } catch {
    stats.incomplete = true
    return stats
  }
  // A primeira pasta é lida sozinha; depois, 8 trabalhadores dividem as subpastas.
  await readOne(dir, true)
  while (pending.length > 0 && !signal?.aborted) {
    await Promise.all(Array.from({ length: 8 }, worker))
  }
  return stats
}

/** Um cache do catálogo que existe neste PC, com o caminho já resolvido. */
export interface FoundCache {
  label: string
  path: string
  safety: Safety
  whatIs: string
  ifDeleted: string
}

/** Mede os caches conhecidos que existem no PC. */
export async function scanCaches(caches: FoundCache[], signal?: AbortSignal): Promise<ScanItem[]> {
  const items = await Promise.all(
    caches.map(async (c): Promise<ScanItem> => {
      const s = await measureFolder(c.path, { signal })
      return {
        id: c.path,
        kind: 'cache',
        label: c.label,
        path: c.path,
        sizeBytes: s.sizeBytes,
        fileCount: s.fileCount,
        lastModified: s.newestMtime,
        guard: { root: c.path, newest: s.newestMtime, skipLeftovers: false },
        safety: c.safety,
        whatIs: c.whatIs,
        ifDeleted: c.ifDeleted
      }
    })
  )
  return items.filter((i) => i.sizeBytes > 0).sort((a, b) => b.sizeBytes - a.sizeBytes)
}

/**
 * Monta o item de uma pasta parada, com a explicação. A data foi medida sem
 * contar os restos de projeto (o guard diz isso à conferência antes de limpar).
 */
export function staleItem(dir: string, s: Omit<FolderStats, 'incomplete'>, now: number): ScanItem {
  const text = s.hasExe ? STALE_PROGRAM_TEXT : STALE_TEXT
  return {
    id: dir,
    kind: 'stale',
    label: basename(dir),
    path: dir,
    sizeBytes: s.sizeBytes,
    fileCount: s.fileCount,
    lastModified: s.newestMtime,
    safety: 'decide',
    whatIs: text.whatIs(describeAge(s.newestMtime, now)),
    ifDeleted: text.ifDeleted,
    guard: { root: dir, newest: s.newestMtime, skipLeftovers: true }
  }
}

/** A pasta de perfil ou a raiz de um disco: um .git nelas não faz de tudo um "projeto". */
function isHomeOrDriveRoot(dir: string, sys: SystemFolders): boolean {
  const n = normalizePath(dir)
  return dirname(dir) === dir || /^[a-z]:\\?$/.test(n) || n === normalizePath(sys.userProfile)
}

/**
 * Esta pasta é a raiz de um projeto, que é avaliado inteiro? Conta um .git
 * (pasta, ou arquivo de submódulo) e a raiz de um monorepo (pnpm-workspace.yaml,
 * lerna.json ou package.json com "workspaces"). `names` = nomes em minúsculas.
 */
export async function isProjectRoot(dir: string, names: Set<string>, sys: SystemFolders): Promise<boolean> {
  if (isHomeOrDriveRoot(dir, sys)) return false
  if (names.has('.git') || names.has('pnpm-workspace.yaml') || names.has('lerna.json')) return true
  if (!names.has('package.json')) return false
  try {
    const pkg: unknown = JSON.parse(await fsp.readFile(join(dir, 'package.json'), 'utf8'))
    return typeof pkg === 'object' && pkg !== null && 'workspaces' in pkg
  } catch {
    return false
  }
}

/** A pasta é a raiz de um projeto ou fica dentro de um? Olha ela e as de cima. */
export async function isInsideProject(folder: string, sys: SystemFolders): Promise<boolean> {
  for (let dir = folder; ; dir = dirname(dir)) {
    const names = await fsp.readdir(dir).then(
      (list) => new Set(list.map((n) => n.toLowerCase())),
      () => NO_NAMES
    )
    if (await isProjectRoot(dir, names, sys)) return true
    if (dirname(dir) === dir) return false
  }
}

/** A pasta, ou uma das de cima, é uma que a varredura completa pula ou protege por inteiro? */
export function isInSkippedArea(folder: string, sys: SystemFolders): boolean {
  const noGo = [sys.windows, ...sys.programFiles, ...sys.noTouch].filter(Boolean)
  if (noGo.some((x) => isInsidePath(folder, x))) return true
  // Caminhos do Windows: usa as regras de caminho do Windows também nos testes no Linux.
  const { basename: name, dirname: parent } = win32
  for (let dir = folder; parent(dir) !== dir; dir = parent(dir)) {
    if (shouldSkip(name(dir), name(parent(dir)))) return true
  }
  return false
}

/**
 * Antes de procurar pastas paradas: a pasta escolhida pode ser olhada?
 * Recusa áreas em que a varredura completa não entra (AppData, jogos, programas)
 * e pastas que fazem parte de um projeto (o projeto é avaliado inteiro).
 */
export async function assertSearchable(folder: string, sys: SystemFolders): Promise<void> {
  if (isInSkippedArea(folder, sys)) throw appError('skipped-area')
  if (await isInsideProject(folder, sys)) throw appError('inside-project')
}

export interface ScanStaleOptions {
  now?: number
  signal?: AbortSignal
  /** Caches do catálogo (caminhos normalizados): ficam fora, porque são esvaziados por dentro. */
  cachePaths?: Set<string>
}

/**
 * Olha as subpastas de `folder` e devolve as que não mudam há `months` meses.
 * Mede como a varredura completa: as datas dos restos de projeto
 * (node_modules...) não contam, não entra no que ela pula (makeBlocker) e não
 * sugere a pasta que contém algo pulado ou ilegível.
 * Quem chama confere antes a pasta com assertSearchable.
 */
export async function scanStale(
  folder: string,
  months: number,
  sys: SystemFolders,
  options: ScanStaleOptions = {}
): Promise<ScanItem[]> {
  const now = options.now ?? Date.now()
  const blocked = makeBlocker(sys, options.cachePaths ?? new Set())

  const entries = await fsp.readdir(folder, { withFileTypes: true })
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.isSymbolicLink())
    .map((e) => join(folder, e.name))
    .filter((p) => !isProtectedPath(p, sys) && !blocked(p, basename(p), basename(folder)))

  const items: ScanItem[] = []
  for (const dir of dirs) {
    const s = await measureFolder(dir, { signal: options.signal, undated: isLeftoverDir, stopAt: blocked })
    if (options.signal?.aborted) throw appError('cancelled')
    if (!s.incomplete && s.sizeBytes > 0 && isStale(s.newestMtime, now, months)) items.push(staleItem(dir, s, now))
  }
  return items.sort((a, b) => b.sizeBytes - a.sizeBytes)
}
