// Varredura do disco (roda no processo principal, que tem Node.js).
import { fsp } from './fs'
import { basename, join } from 'node:path'
import type { Safety, ScanItem } from '../shared/types'
import { describeAge, isProtectedPath, isStale, type SystemFolders } from '../shared/rules'
import { STALE_TEXT } from '../shared/catalog'

export interface FolderStats {
  sizeBytes: number
  fileCount: number
  newestMtime: number
}

/**
 * Soma o tamanho de tudo dentro de uma pasta e acha a data do arquivo mais novo.
 * - Não segue atalhos/junções (evita contar duas vezes ou entrar em loop).
 * - Ignora o que não consegue ler (sem permissão, arquivo em uso).
 */
export async function measureFolder(dir: string, signal?: AbortSignal): Promise<FolderStats> {
  const stats: FolderStats = { sizeBytes: 0, fileCount: 0, newestMtime: 0 }
  const pending: string[] = []

  /** Lê uma pasta: soma os arquivos e põe as subpastas na fila. */
  async function readOne(current: string): Promise<void> {
    let names: string[]
    try {
      names = await fsp.readdir(current)
    } catch {
      return
    }
    for (const name of names) {
      const full = join(current, name)
      try {
        const info = await fsp.lstat(full)
        if (info.isSymbolicLink()) continue
        stats.newestMtime = Math.max(stats.newestMtime, info.mtimeMs)
        if (info.isDirectory()) {
          pending.push(full)
        } else {
          stats.sizeBytes += info.size
          stats.fileCount++
        }
      } catch {
        // sem permissão ou apagado no meio do caminho: ignora
      }
    }
  }

  // Cada "trabalhador" pega pastas da fila até ela esvaziar.
  // Vários trabalhadores ao mesmo tempo = mais rápido. Se a varredura for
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
      const s = await measureFolder(c.path, signal)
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

/** Monta o item de uma pasta parada, com a explicação. */
export function staleItem(dir: string, s: FolderStats, now: number): ScanItem {
  return {
    id: dir,
    kind: 'stale',
    label: basename(dir),
    path: dir,
    sizeBytes: s.sizeBytes,
    fileCount: s.fileCount,
    lastModified: s.newestMtime,
    safety: 'decide',
    whatIs: STALE_TEXT.whatIs(describeAge(s.newestMtime, now)),
    ifDeleted: STALE_TEXT.ifDeleted
  }
}

/** Olha as subpastas de `folder` e devolve as que não mudam há `months` meses. */
export async function scanStale(
  folder: string,
  months: number,
  sys: SystemFolders,
  now = Date.now()
): Promise<ScanItem[]> {
  const entries = await fsp.readdir(folder, { withFileTypes: true })
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.isSymbolicLink())
    .map((e) => join(folder, e.name))
    .filter((p) => !isProtectedPath(p, sys))

  const items: ScanItem[] = []
  for (const dir of dirs) {
    const s = await measureFolder(dir)
    const own = await fsp.lstat(dir).catch(() => null)
    const lastModified = Math.max(s.newestMtime, own?.mtimeMs ?? 0)
    if (s.sizeBytes > 0 && isStale(lastModified, now, months)) {
      items.push(staleItem(dir, { ...s, newestMtime: lastModified }, now))
    }
  }
  return items.sort((a, b) => b.sizeBytes - a.sizeBytes)
}
