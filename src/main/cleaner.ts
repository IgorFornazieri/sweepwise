// Limpeza. Nada é apagado de vez: tudo vai para a Lixeira do Windows,
// então o usuário pode desfazer.
import type { CleanResult, ScanItem } from '../shared/types'

/**
 * As funções que mexem no disco chegam "de fora" (injeção de dependência).
 * No app real são o shell.trashItem do Electron e o readdir do Node;
 * nos testes, funções falsas. Assim dá para testar sem apagar nada.
 */
export interface CleanDeps {
  trash: (path: string) => Promise<void>
  listChildren: (dir: string) => Promise<string[]>
}

export async function cleanItems(items: ScanItem[], deps: CleanDeps): Promise<CleanResult[]> {
  const results: CleanResult[] = []
  for (const item of items) {
    // Cache: esvazia por dentro e mantém a pasta (o programa espera que ela exista).
    // Pasta parada: vai inteira para a Lixeira.
    const targets = item.kind === 'cache' ? await deps.listChildren(item.path).catch(() => []) : [item.path]
    let trashed = 0
    let failed = 0
    for (const target of targets) {
      try {
        await deps.trash(target)
        trashed++
      } catch {
        failed++ // arquivo em uso ou sem permissão
      }
    }
    const share = targets.length === 0 ? 0 : trashed / targets.length
    results.push({
      id: item.id,
      ok: failed === 0,
      trashed,
      failed,
      freedBytes: Math.round(item.sizeBytes * share)
    })
  }
  return results
}
