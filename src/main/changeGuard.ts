// Conferência feita logo antes de limpar: o item ainda está como na varredura?
// Entre a busca e o clique em "Mover para a Lixeira" podem passar horas.
import { basename, dirname, join } from 'node:path'
import { fsp } from './fs'
import type { ScanItem } from '../shared/types'
import { normalizePath } from '../shared/rules'
import { fileActivity, isLeftoverDir, measureFolder } from './scanner'

/** Folga para diferenças de arredondamento das datas do sistema de arquivos. */
const TOLERANCE_MS = 2000

/**
 * Devolve false (e a limpeza é recusada) se:
 * - o caminho virou um atalho/junção para outro lugar;
 * - apareceu um arquivo mais novo que o visto na varredura, na própria pasta
 *   ou, no caso de node_modules, no projeto dela;
 * - o caminho não existe ou não pôde ser lido.
 * Itens sem `guard` (os caches, que são esvaziados por dentro) passam direto.
 */
export async function unchangedSinceScan(item: ScanItem): Promise<boolean> {
  const guard = item.guard
  if (!guard) return true
  try {
    const info = await fsp.lstat(item.path)
    if (info.isSymbolicLink()) return false
    // Compara com a pasta de cima resolvida: assim nomes curtos do Windows
    // (C:\\PROGRA~1) não contam como mudança, só o próprio item virar atalho.
    const real = await fsp.realpath(item.path)
    const expected = join(await fsp.realpath(dirname(item.path)), basename(item.path))
    if (normalizePath(real) !== normalizePath(expected)) return false

    if (info.isFile()) return fileActivity(info) <= guard.newest + TOLERANCE_MS

    const skip = guard.skipLeftovers ? isLeftoverDir : undefined
    const root = await measureFolder(guard.root, { skipDir: skip })
    if (root.newestMtime > guard.newest + TOLERANCE_MS) return false

    // Resto de projeto: o próprio node_modules também não pode ter mudado.
    if (normalizePath(guard.root) !== normalizePath(item.path)) {
      const own = await measureFolder(item.path)
      if (own.newestMtime > item.lastModified + TOLERANCE_MS) return false
    }
    return true
  } catch {
    return false
  }
}
