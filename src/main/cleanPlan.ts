// As travas de segurança da limpeza, como funções puras (testadas em cleanPlan.test.ts).
// A sessão (session.ts) junta estas funções com o disco de verdade.
import type { ScanItem } from '../shared/types'
import { isProtectedPath, normalizePath, withoutNested, type SystemFolders } from '../shared/rules'

/**
 * Decide o que pode ser limpo a partir dos ids que a tela mandou:
 * 1. só o que apareceu numa varredura (`allowed`); um id desconhecido fica de
 *    fora e a sessão o devolve como recusado (`refused`);
 * 2. nunca uma pasta protegida (ver isProtectedPath);
 * 3. uma pasta do catálogo de caches é sempre esvaziada por dentro, mesmo
 *    que também tenha aparecido como pasta parada;
 * 4. se uma pasta e algo dentro dela foram marcados, vai só a pasta.
 */
export function cleanableItems(
  ids: string[],
  allowed: Map<string, ScanItem>,
  sys: SystemFolders,
  cachePaths: Set<string>
): ScanItem[] {
  const items: ScanItem[] = []
  for (const id of new Set(ids)) {
    const found = allowed.get(id)
    if (!found) continue
    const isCache = found.kind === 'cache' || cachePaths.has(normalizePath(found.path))
    const item: ScanItem = isCache && found.kind !== 'cache' ? { ...found, kind: 'cache', guard: undefined } : found
    // Os caches do catálogo podem ficar dentro da pasta de um programa
    // (ex.: AppData\Local\Programa\Cache): para eles não vale essa trava.
    const check = isCache ? { ...sys, noTouch: [] } : sys
    if (!isProtectedPath(item.path, check)) items.push(item)
  }
  return withoutNested(items)
}
