// Limpeza. Nada é apagado de vez: tudo vai para a Lixeira do Windows,
// então o usuário pode desfazer.
import type { CleanResult, ScanItem } from '../shared/types'

/**
 * As funções que mexem no disco chegam "de fora" (injeção de dependência).
 * No app real são o shell.trashItem do Electron e o readdir do Node;
 * nos testes, funções falsas. Assim dá para testar sem apagar nada.
 * Todas são obrigatórias: faltar uma trava não pode querer dizer "pode".
 */
export interface CleanDeps {
  trash: (path: string) => Promise<void>
  listChildren: (dir: string) => Promise<string[]>
  /** Tamanho de um arquivo ou pasta, medido logo antes de ir para a Lixeira. */
  sizeOf: (path: string) => Promise<number>
  /** Confere se o item continua como na varredura (ver changeGuard.ts). */
  unchanged: (item: ScanItem) => Promise<boolean>
}

function isMissing(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}

const refused = (item: ScanItem, wholeItem = true): CleanResult => ({ id: item.id, ok: false, trashed: 0, failed: 0, freedBytes: 0, refused: true, ...(wholeItem ? { wholeItem } : {}) })

/** Pasta parada, resto de projeto, download: vai inteiro para a Lixeira, ou nada vai. */
async function trashWhole(item: ScanItem, deps: CleanDeps): Promise<CleanResult> {
  try {
    await deps.trash(item.path)
    return { id: item.id, ok: true, trashed: 1, failed: 0, freedBytes: item.sizeBytes, wholeItem: true }
  } catch (err) {
    console.warn('Não foi para a Lixeira:', item.path, err)
    return { id: item.id, ok: false, trashed: 0, failed: 1, freedBytes: 0, wholeItem: true }
  }
}

/** Cache: esvazia por dentro e mantém a pasta (o programa espera que ela exista). */
async function emptyCache(item: ScanItem, deps: CleanDeps): Promise<CleanResult> {
  let children: string[]
  try {
    children = await deps.listChildren(item.path)
  } catch (err) {
    // Pasta que já não existe está limpa; sem permissão para ler, é falha.
    const ok = isMissing(err)
    if (!ok) console.warn('Não deu para ler o cache:', item.path, err)
    return { id: item.id, ok, trashed: 0, failed: ok ? 0 : 1, freedBytes: 0 }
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
    } catch (err) {
      failed++ // arquivo em uso ou sem permissão
      console.warn('Ficou no cache:', child, err)
    }
  }
  return { id: item.id, ok: failed === 0, trashed, failed, freedBytes }
}

export async function cleanItems(items: ScanItem[], deps: CleanDeps): Promise<CleanResult[]> {
  // 1) Confere tudo antes de mexer em qualquer coisa: mandar um item para a
  //    Lixeira muda a data da pasta de cima, e outro item do mesmo projeto
  //    seria recusado à toa.
  //    Os caches também: o lugar deles não pode ter mudado (junção trocada).
  const unchanged = new Map<string, boolean>()
  for (const item of items) unchanged.set(item.id, await deps.unchanged(item))

  // 2) Limpa. Cada tipo diz como é limpo; um tipo novo não compila até ser tratado aqui.
  const results: CleanResult[] = []
  for (const item of items) {
    switch (item.kind) {
      case 'cache':
        results.push(unchanged.get(item.id) ? await emptyCache(item, deps) : refused(item, false))
        break
      case 'stale':
      case 'leftover':
      case 'download':
        results.push(unchanged.get(item.id) ? await trashWhole(item, deps) : refused(item))
        break
      default: {
        const unknownKind: never = item.kind
        throw new Error(`Tipo de item sem regra de limpeza: ${String(unknownKind)}`)
      }
    }
  }
  return results
}
