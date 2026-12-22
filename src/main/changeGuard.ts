// Conferência feita logo antes de limpar: o item ainda está como na varredura?
// Entre a busca e o clique em "Mover para a Lixeira" podem passar horas.
import { fsp } from './fs'
import type { ScanItem } from '../shared/types'
import { isProtectedPath, normalizePath, type SystemFolders } from '../shared/rules'
import { diskBytes, fileActivity, isLeftoverDir, measureFolder, type FolderStats } from './scanner'
import { makeBlocker } from './skipRules'

/** Folga para diferenças de arredondamento das datas do sistema de arquivos. */
const TOLERANCE_MS = 2000

/** O mesmo número de arquivos e o mesmo tamanho que a busca viu. */
const sameContents = (now: FolderStats, item: ScanItem) => now.fileCount === item.fileCount && now.sizeBytes === item.sizeBytes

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
 * - apareceu, saiu ou mudou algo depois da busca: o item precisa ter
 *   exatamente o mesmo número de arquivos e o mesmo tamanho, e nada mais novo
 *   que a data vista (na própria pasta ou, no caso de node_modules, no projeto
 *   dela). Contar e somar pega também o que entrou com as datas antigas
 *   preservadas (robocopy, restauração de backup);
 * - alguma parte não pôde ser lida, ou agora tem algo em que a busca não entra.
 * Os caches são esvaziados por dentro e mudam sozinhos: para eles só vale o
 * lugar (o mesmo caminho real da busca, e não protegido).
 */
export async function unchangedSinceScan(item: ScanItem, rules: GuardRules): Promise<boolean> {
  const guard = item.guard
  if (!guard?.real) return false
  try {
    const real = await fsp.realpath(item.path)
    if (normalizePath(real) !== normalizePath(guard.real)) return false
    // Caches do catálogo podem morar dentro da pasta de um programa (cleanPlan.ts).
    if (item.kind === 'cache') return !isProtectedPath(real, { ...rules.sys, noTouch: [] })

    const info = await fsp.lstat(item.path)
    if (info.isSymbolicLink()) return false
    if (isProtectedPath(real, rules.sys)) return false

    if (info.isFile()) return fileActivity(info) <= guard.newest + TOLERANCE_MS && diskBytes(info) === item.sizeBytes

    const stopAt = makeBlocker(rules.sys, rules.cachePaths)
    const undated = guard.skipLeftovers ? isLeftoverDir : undefined
    const root = await measureFolder(guard.root, { undated, stopAt })
    if (root.incomplete || root.newestMtime > guard.newest + TOLERANCE_MS) return false
    const sameRoot = normalizePath(guard.root) === normalizePath(item.path)
    if (sameRoot && !sameContents(root, item)) return false

    // Resto de projeto: o próprio node_modules também não pode ter mudado.
    // Ele é medido inteiro, como na busca.
    if (!sameRoot) {
      const own = await measureFolder(item.path)
      if (own.incomplete || own.newestMtime > item.lastModified + TOLERANCE_MS || !sameContents(own, item)) return false
    }
    return true
  } catch (err) {
    // Cache que já não existe: nada a esvaziar (o cleaner conta como limpo).
    return item.kind === 'cache' && (err as NodeJS.ErrnoException | null)?.code === 'ENOENT'
  }
}
