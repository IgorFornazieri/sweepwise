// Conferência feita logo antes de limpar: o item ainda está como na varredura?
// Entre a busca e o clique em "Mover para a Lixeira" podem passar horas.
import { fsp } from './fs'
import type { ScanItem } from '../shared/types'
import { isProtectedPath, normalizePath, type SystemFolders } from '../shared/rules'
import { fileActivity, isLeftoverDir, measureFolder } from './scanner'
import { makeBlocker } from './skipRules'

/** Folga para diferenças de arredondamento das datas do sistema de arquivos. */
const TOLERANCE_MS = 2000

/** As mesmas regras que a busca usou. */
export interface GuardRules {
  sys: SystemFolders
  cachePaths: Set<string>
}

/**
 * Devolve false (e a limpeza é recusada) se:
 * - o item não tem `guard` com o caminho real guardado na busca;
 * - o caminho agora leva a outro lugar (ele ou uma pasta de cima virou
 *   atalho/junção), ou o lugar real é protegido;
 * - apareceu, saiu ou mudou algo depois da busca (data mais nova que a vista),
 *   na própria pasta ou, no caso de node_modules, no projeto dela;
 * - alguma parte não pôde ser lida, ou agora tem algo em que a busca não entra.
 * Os caches nem passam por aqui: são esvaziados por dentro (cleaner.ts).
 */
export async function unchangedSinceScan(item: ScanItem, rules: GuardRules): Promise<boolean> {
  const guard = item.guard
  if (!guard?.real) return false
  try {
    const info = await fsp.lstat(item.path)
    if (info.isSymbolicLink()) return false
    const real = await fsp.realpath(item.path)
    if (normalizePath(real) !== normalizePath(guard.real)) return false
    if (isProtectedPath(real, rules.sys)) return false

    if (info.isFile()) return fileActivity(info) <= guard.newest + TOLERANCE_MS

    const stopAt = makeBlocker(rules.sys, rules.cachePaths)
    const undated = guard.skipLeftovers ? isLeftoverDir : undefined
    const root = await measureFolder(guard.root, { undated, stopAt })
    if (root.incomplete || root.newestMtime > guard.newest + TOLERANCE_MS) return false

    // Resto de projeto: o próprio node_modules também não pode ter mudado.
    // Ele é medido inteiro, como na busca.
    if (normalizePath(guard.root) !== normalizePath(item.path)) {
      const own = await measureFolder(item.path)
      if (own.incomplete || own.newestMtime > item.lastModified + TOLERANCE_MS) return false
    }
    return true
  } catch {
    return false
  }
}
