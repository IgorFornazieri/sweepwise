// Varredura do disco (roda no processo principal, que tem Node.js).
import { fsp } from './fs'
import { basename, dirname, join, parse, win32 } from 'node:path'
import type { Safety, ScanItem } from '../shared/types'
import { describeAge, isInsidePath, isProtectedPath, isStale, normalizePath, type SystemFolders } from '../shared/rules'
import { STALE_PROGRAM_TEXT, STALE_TEXT, type LeftoverType } from '../shared/catalog'
import { shouldSkip } from './skipRules'

export interface FolderStats {
  sizeBytes: number
  fileCount: number
  newestMtime: number
  /**
   * Alguma subpasta foi pulada por `stopAt` ou não pôde ser lida. Uma pasta
   * incompleta não vira sugestão: levaria junto o que não foi olhado.
   */
  incomplete?: boolean
  /** Tem algum .exe lá dentro (pode ser um programa portátil). */
  hasExe?: boolean
}

export interface MeasureOptions {
  signal?: AbortSignal
  /** Deixa de fora subpastas (ex.: node_modules), sem medir nem datar. */
  skipDir?: (name: string, siblings: Set<string>) => boolean
  /** Não entra nesta subpasta e marca o resultado como incompleto (ex.: steamapps). */
  stopAt?: (fullPath: string, name: string, parentName: string) => boolean
}

/** A busca foi cancelada pelo usuário. A tela reconhece pela mensagem "cancelled". */
export class CancelledError extends Error {
  constructor() {
    super('cancelled')
  }
}

/**
 * A data que conta como "uso" de um arquivo: a mais nova entre a última
 * modificação e a criação. Instaladores e cópias preservam a data de
 * modificação, então um programa instalado ontem pode ter arquivos "de 1985".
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
 */
export const activityOptions = { useCreationTime: true }

/**
 * É um "resto" de projeto, que a ferramenta recria sozinha?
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

/** Para pular as pastas de restos ao medir (`skipDir` do measureFolder). */
export const isLeftoverDir = (name: string, siblings: Set<string>): boolean => leftoverType(name, siblings) !== null

/**
 * Soma o tamanho de tudo dentro de uma pasta e acha a data do arquivo mais novo.
 * - Não segue atalhos/junções (evita contar duas vezes ou entrar em loop).
 * - Ignora o que não consegue ler (sem permissão, arquivo em uso).
 * - Ver MeasureOptions para pular subpastas.
 */
export async function measureFolder(dir: string, options: MeasureOptions = {}): Promise<FolderStats> {
  const { signal, skipDir, stopAt } = options
  const stats: FolderStats = { sizeBytes: 0, fileCount: 0, newestMtime: 0 }
  const pending: string[] = []

  /** Lê uma pasta: soma os arquivos e põe as subpastas na fila. */
  async function readOne(current: string): Promise<void> {
    let names: string[]
    try {
      names = await fsp.readdir(current)
    } catch {
      if (current !== dir) stats.incomplete = true
      return
    }
    const siblings = skipDir ? new Set(names.map((n) => n.toLowerCase())) : new Set<string>()
    for (const name of names) {
      const full = join(current, name)
      try {
        const info = await fsp.lstat(full)
        if (info.isSymbolicLink()) continue
        if (info.isDirectory()) {
          if (stopAt?.(full, name, basename(current))) stats.incomplete = true
          else if (!skipDir?.(name, siblings)) pending.push(full)
        } else {
          stats.sizeBytes += info.size
          stats.fileCount++
          if (name.toLowerCase().endsWith('.exe')) stats.hasExe = true
          stats.newestMtime = Math.max(stats.newestMtime, fileActivity(info))
        }
      } catch {
        // sem permissão ou apagado no meio do caminho: ignora
      }
    }
  }

  // Cada "trabalhador" pega pastas da fila até ela esvaziar.
  // Vários trabalhadores ao mesmo tempo = mais rápido. Se a busca for
  // cancelada (signal), eles param na próxima pasta.
  async function worker(): Promise<void> {
    while (pending.length > 0 && !signal?.aborted) await readOne(pending.pop()!)
  }

  // A primeira pasta é lida sozinha; depois, 8 trabalhadores dividem as subpastas.
  await readOne(dir)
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
        safety: c.safety,
        whatIs: c.whatIs,
        ifDeleted: c.ifDeleted
      }
    })
  )
  return items.filter((i) => i.sizeBytes > 0).sort((a, b) => b.sizeBytes - a.sizeBytes)
}

/**
 * Monta o item de uma pasta parada, com a explicação.
 * `skipLeftovers` diz como a data foi medida, para a conferência antes de limpar.
 */
export function staleItem(dir: string, s: FolderStats, now: number, skipLeftovers = false): ScanItem {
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
    guard: { root: dir, newest: s.newestMtime, skipLeftovers }
  }
}

export interface ScanStaleOptions {
  now?: number
  signal?: AbortSignal
  /** Caches do catálogo (caminhos normalizados): ficam fora, porque são esvaziados por dentro. */
  cachePaths?: Set<string>
}

/** A pasta escolhida é um projeto git ou fica dentro de um? */
export class InsideProjectError extends Error {
  constructor() {
    super('inside-project')
  }
}

async function exists(path: string): Promise<boolean> {
  return fsp.lstat(path).then(
    () => true,
    () => false
  )
}

/** Procura um .git na própria pasta e nas de cima, até a raiz do disco. */
export async function isInsideProject(folder: string): Promise<boolean> {
  const root = parse(folder).root
  for (let dir = folder; ; dir = dirname(dir)) {
    if (await exists(join(dir, '.git'))) return true
    if (dir === root || dirname(dir) === dir) return false
  }
}

/** A pasta escolhida fica numa área em que as buscas não entram (AppData, jogos, programas...). */
export class SkippedAreaError extends Error {
  constructor() {
    super('skipped-area')
  }
}

/** A pasta, ou uma das de cima, é uma que a varredura completa pula ou protege por inteiro? */
export function isInSkippedArea(folder: string, sys: SystemFolders): boolean {
  const noGo = [sys.windows, ...sys.programFiles, ...(sys.noTouch ?? [])].filter(Boolean)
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
 * e pastas que fazem parte de um projeto git (o projeto é avaliado inteiro).
 * Fica separada da busca para o processo principal chamar e para os testes.
 */
export async function assertSearchable(folder: string, sys: SystemFolders): Promise<void> {
  if (isInSkippedArea(folder, sys)) throw new SkippedAreaError()
  if (await isInsideProject(folder)) throw new InsideProjectError()
}

/**
 * Olha as subpastas de `folder` e devolve as que não mudam há `months` meses.
 * Segue as mesmas regras da varredura completa:
 * - não entra no que ela pula (steamapps, AppData, caches, programas instalados...)
 *   e não sugere a pasta que contém algo pulado ou ilegível;
 * Quem chama confere antes a pasta com assertSearchable.
 */
export async function scanStale(
  folder: string,
  months: number,
  sys: SystemFolders,
  options: ScanStaleOptions = {}
): Promise<ScanItem[]> {
  const now = options.now ?? Date.now()
  const noTouch = new Set((sys.noTouch ?? []).map(normalizePath))
  const blocked = (full: string, name: string, parentName: string) => {
    const key = normalizePath(full)
    return shouldSkip(name, parentName) || options.cachePaths?.has(key) === true || noTouch.has(key)
  }

  const entries = await fsp.readdir(folder, { withFileTypes: true })
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.isSymbolicLink())
    .map((e) => join(folder, e.name))
    .filter((p) => !isProtectedPath(p, sys) && !blocked(p, basename(p), basename(folder)))

  const items: ScanItem[] = []
  for (const dir of dirs) {
    const s = await measureFolder(dir, { signal: options.signal, stopAt: blocked })
    if (options.signal?.aborted) throw new CancelledError()
    if (!s.incomplete && s.sizeBytes > 0 && isStale(s.newestMtime, now, months)) items.push(staleItem(dir, s, now))
  }
  return items.sort((a, b) => b.sizeBytes - a.sizeBytes)
}
