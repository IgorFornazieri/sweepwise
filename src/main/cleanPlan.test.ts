// As travas de segurança da limpeza (#15). Se alguém tirar um desses
// filtros por engano, estes testes quebram.
import { describe, expect, it } from 'vitest'
import type { ScanItem } from '../shared/types'
import { normalizePath } from '../shared/rules'
import { cleanableItems } from './cleanPlan'

const sys = {
  windows: 'C:\\Windows',
  programFiles: ['C:\\Program Files'],
  userProfile: 'C:\\Users\\ana',
  userFolders: [],
  noTouch: ['C:\\Users\\ana\\AppData\\Local\\Programa', 'D:\\Jogos\\JogoInstalado']
}

function item(kind: ScanItem['kind'], path: string): ScanItem {
  return { id: path, kind, label: path, path, sizeBytes: 1, fileCount: 1, lastModified: 0, safety: 'decide', whatIs: '', ifDeleted: '' }
}

function allowedOf(...items: ScanItem[]) {
  return new Map(items.map((i) => [i.id, i]))
}

const noCaches = new Set<string>()

describe('cleanableItems', () => {
  it('ignora ids que não vieram de uma varredura', () => {
    const allowed = allowedOf(item('stale', 'D:\\velho'))
    expect(cleanableItems(['D:\\velho', 'C:\\qualquer'], allowed, sys, noCaches).map((i) => i.path)).toEqual(['D:\\velho'])
  })

  it('recusa caminhos protegidos, mesmo que estejam na lista', () => {
    const allowed = allowedOf(
      item('stale', 'C:\\Users\\ana\\Documents'),
      item('stale', 'C:\\Windows\\Temp'),
      item('stale', 'D:\\Jogos'), // contém um programa instalado
      item('stale', 'D:\\'),
      item('stale', 'D:\\velho')
    )
    const ids = [...allowed.keys()]
    expect(cleanableItems(ids, allowed, sys, noCaches).map((i) => i.path)).toEqual(['D:\\velho'])
  })

  it('manda só a pasta quando algo dentro dela também foi marcado', () => {
    const allowed = allowedOf(item('leftover', 'D:\\p\\node_modules'), item('stale', 'D:\\p'))
    expect(cleanableItems(['D:\\p\\node_modules', 'D:\\p'], allowed, sys, noCaches).map((i) => i.path)).toEqual(['D:\\p'])
  })

  it('uma pasta do catálogo de caches é esvaziada por dentro, mesmo vinda de Pastas paradas (#11)', () => {
    const path = 'C:\\Users\\ana\\AppData\\Local\\CrashDumps'
    const allowed = allowedOf(item('stale', path))
    const [result] = cleanableItems([path], allowed, sys, new Set([normalizePath(path)]))
    expect(result.kind).toBe('cache')
  })

  it('um cache dentro da pasta de um programa instalado pode ser esvaziado', () => {
    const path = 'C:\\Users\\ana\\AppData\\Local\\Programa\\Cache'
    const allowed = allowedOf(item('cache', path))
    expect(cleanableItems([path], allowed, sys, new Set([normalizePath(path)]))).toHaveLength(1)
  })
})
