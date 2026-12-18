// Varredura do disco (roda no processo principal, que tem Node.js).
import { lstat, readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type { ScanItem } from '../shared/types'
import { isProtectedPath, isStale, type SystemFolders } from '../shared/rules'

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
export async function measureFolder(dir: string): Promise<FolderStats> {
  const stats: FolderStats = { sizeBytes: 0, fileCount: 0, newestMtime: 0 }
  const pending: string[] = [dir]

  // Cada "trabalhador" pega uma pasta da fila, lê o que tem dentro e põe as
  // subpastas de volta na fila. Vários trabalhadores ao mesmo tempo = mais rápido.
  async function worker(): Promise<void> {
    while (pending.length > 0) {
      const current = pending.pop()!
      let names: string[]
      try {
        names = await readdir(current)
      } catch {
        continue
      }
      for (const name of names) {
        const full = join(current, name)
        try {
          const info = await lstat(full)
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
  }

  // Um trabalhador abre a primeira pasta; depois, 8 dividem as subpastas.
  await worker()
  while (pending.length > 0) {
    await Promise.all(Array.from({ length: 8 }, worker))
  }
  return stats
}

/** Mede uma lista de caches conhecidos que existem no PC. */
export async function scanCaches(caches: { label: string; path: string }[]): Promise<ScanItem[]> {
  const items = await Promise.all(
    caches.map(async ({ label, path }): Promise<ScanItem> => {
      const s = await measureFolder(path)
      return {
        id: path,
        kind: 'cache',
        label,
        path,
        sizeBytes: s.sizeBytes,
        fileCount: s.fileCount,
        lastModified: s.newestMtime
      }
    })
  )
  return items.filter((i) => i.sizeBytes > 0).sort((a, b) => b.sizeBytes - a.sizeBytes)
}

/** Olha as subpastas de `folder` e devolve as que não mudam há `months` meses. */
export async function scanStale(
  folder: string,
  months: number,
  sys: SystemFolders,
  now = Date.now()
): Promise<ScanItem[]> {
  const entries = await readdir(folder, { withFileTypes: true })
  const dirs = entries
    .filter((e) => e.isDirectory() && !e.isSymbolicLink())
    .map((e) => join(folder, e.name))
    .filter((p) => !isProtectedPath(p, sys))

  const items: ScanItem[] = []
  for (const dir of dirs) {
    const s = await measureFolder(dir)
    const own = await lstat(dir).catch(() => null)
    const lastModified = Math.max(s.newestMtime, own?.mtimeMs ?? 0)
    if (s.sizeBytes > 0 && isStale(lastModified, now, months)) {
      items.push({
        id: dir,
        kind: 'stale',
        label: basename(dir),
        path: dir,
        sizeBytes: s.sizeBytes,
        fileCount: s.fileCount,
        lastModified
      })
    }
  }
  return items.sort((a, b) => b.sizeBytes - a.sizeBytes)
}
