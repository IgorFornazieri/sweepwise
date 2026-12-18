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
  /** Tamanho de um arquivo ou pasta, medido logo antes de ir para a Lixeira. */
  sizeOf: (path: string) => Promise<number>
  /** Confere se o item continua como na varredura (ver changeGuard.ts). */
  unchanged?: (item: ScanItem) => Promise<boolean>
}

function isMissing(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}

export async function cleanItems(items: ScanItem[], deps: CleanDeps): Promise<CleanResult[]> {
  const results: CleanResult[] = []
  for (const item of items) {
    // Pasta parada, resto de projeto, download: se algo mudou depois da
    // varredura, não mexe e pede para procurar de novo.
    if (item.kind !== 'cache' && deps.unchanged && !(await deps.unchanged(item))) {
      results.push({ id: item.id, ok: false, trashed: 0, failed: 0, freedBytes: 0, refused: true })
      continue
    }

    if (item.kind !== 'cache') {
      // Vai inteira para a Lixeira: ou vai tudo, ou nada.
      try {
        await deps.trash(item.path)
        results.push({ id: item.id, ok: true, trashed: 1, failed: 0, freedBytes: item.sizeBytes })
      } catch {
        results.push({ id: item.id, ok: false, trashed: 0, failed: 1, freedBytes: 0 })
      }
      continue
    }

    // Cache: esvazia por dentro e mantém a pasta (o programa espera que ela exista).
    let children: string[]
    try {
      children = await deps.listChildren(item.path)
    } catch (err) {
      // Pasta que já não existe está limpa; sem permissão para ler, é falha.
      const ok = isMissing(err)
      results.push({ id: item.id, ok, trashed: 0, failed: ok ? 0 : 1, freedBytes: 0 })
      continue
    }
    let trashed = 0
    let failed = 0
    let freedBytes = 0
    for (const child of children) {
      const size = await deps.sizeOf(child).catch(() => 0)
      try {
        await deps.trash(child)
        trashed++
        freedBytes += size // só conta o que foi mesmo para a Lixeira
      } catch {
        failed++ // arquivo em uso ou sem permissão
      }
    }
    results.push({ id: item.id, ok: failed === 0, trashed, failed, freedBytes })
  }
  return results
}
