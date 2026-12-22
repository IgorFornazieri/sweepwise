// Testa a medição e a busca de pastas paradas de verdade, numa pasta temporária.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { link, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { normalizePath } from '../shared/rules'
import { fsp } from './fs'
import { diskBytes, fileActivity, leftoverType, measureFolder, scanStale } from './scanner'
import { file, folder, removeRoot, tempRoot, testSys } from './testFs'

const NOW = Date.now()
const sys = testSys()
let root: string

// beforeAll roda uma vez antes dos testes: monta a pasta de exemplo.
beforeAll(async () => {
  root = await tempRoot('sweepwise-teste-')
  // projeto-velho: nada mudou há 400 dias
  await file(join(root, 'projeto-velho', 'a.txt'), { bytes: 300, daysAgo: 400 })
  await file(join(root, 'projeto-velho', 'src', 'b.txt'), { bytes: 200, daysAgo: 400 })
  // projeto-ativo: um arquivo antigo, mas outro mexido ontem
  await file(join(root, 'projeto-ativo', 'velho.txt'), { bytes: 100, daysAgo: 400 })
  await file(join(root, 'projeto-ativo', 'novo.txt'), { bytes: 100, daysAgo: 1 })
  // reorganizada: fotos antigas numa pasta montada ontem (#25)
  await file(join(root, 'reorganizada', 'Viagem', 'foto.jpg'), { bytes: 100, daysAgo: 900 })
  await folder(join(root, 'reorganizada', 'Viagem'), { daysAgo: 1 })
})

afterAll(() => removeRoot(root))

/** Faz o readdir falhar só para `target`, como uma pasta sem permissão. */
function denyRead(target: string) {
  const real = fsp.readdir.bind(fsp) as (...args: unknown[]) => Promise<unknown>
  return vi.spyOn(fsp, 'readdir').mockImplementation(((path: unknown, ...rest: unknown[]) => {
    if (path === target) return Promise.reject(Object.assign(new Error('sem permissão'), { code: 'EACCES' }))
    return real(path, ...rest)
  }) as typeof fsp.readdir)
}

describe('measureFolder', () => {
  it('soma o tamanho e conta os arquivos, inclusive em subpastas', async () => {
    const s = await measureFolder(join(root, 'projeto-velho'))
    expect(s.sizeBytes).toBe(500)
    expect(s.fileCount).toBe(2)
    expect(s.incomplete).toBe(false)
  })

  it('conta a data das pastas: uma pasta montada ontem com fotos antigas não está parada (#25)', async () => {
    const s = await measureFolder(join(root, 'reorganizada'))
    expect(s.newestMtime).toBeGreaterThan(NOW - 2 * 86_400_000)
  })

  it('marca como incompleta a pasta que não consegue ler, inclusive a própria (#20)', async () => {
    const target = join(root, 'projeto-velho', 'src')
    const spy = denyRead(target)
    try {
      expect((await measureFolder(join(root, 'projeto-velho'))).incomplete).toBe(true)
      expect((await measureFolder(target)).incomplete).toBe(true)
    } finally {
      spy.mockRestore()
    }
  })
})

describe('scanStale', () => {
  it('acha só a pasta em que nada mudou no período', async () => {
    const items = await scanStale(root, 6, sys, { now: NOW })
    expect(items.map((i) => i.label)).toEqual(['projeto-velho'])
    expect(items[0].sizeBytes).toBe(500)
  })

  it('não sugere uma pasta que não conseguiu ler inteira (#20)', async () => {
    const spy = denyRead(join(root, 'projeto-velho', 'src'))
    try {
      expect(await scanStale(root, 6, sys, { now: NOW })).toEqual([])
    } finally {
      spy.mockRestore()
    }
  })

  it('deixa de fora os caches do catálogo (#11)', async () => {
    const cachePaths = new Set([normalizePath(join(root, 'projeto-velho'))])
    const items = await scanStale(root, 6, sys, { now: NOW, cachePaths })
    expect(items).toEqual([])
  })

  it('para quando é cancelada (#16)', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(scanStale(root, 6, sys, { now: NOW, signal: controller.signal })).rejects.toThrow('cancelled')
  })
})

describe('leftoverType', () => {
  it('node_modules só conta com package.json ao lado', () => {
    expect(leftoverType('node_modules', new Set(['package.json']))).toBe('node_modules')
    expect(leftoverType('node_modules', new Set(['plugin.xml']))).toBeNull()
  })
})

describe('fileActivity', () => {
  it('usa a data de criação quando ela é mais nova (programa recém-instalado)', () => {
    expect(fileActivity({ mtimeMs: 100, birthtimeMs: 5000 }, true)).toBe(5000)
    expect(fileActivity({ mtimeMs: 9000, birthtimeMs: 5000 }, true)).toBe(9000)
  })
})

describe('diskBytes: o espaço que volta ao disco', () => {
  it('arquivo comum: o tamanho dele', () => {
    expect(diskBytes({ size: 10_000, blocks: 24, nlink: 1 })).toBe(10_000)
  })
  it('arquivo só na nuvem (0 blocos no disco): 0', () => {
    expect(diskBytes({ size: 5_000_000, blocks: 0, nlink: 1 })).toBe(0)
  })
  it('arquivo comprimido ou esparso: o que ocupa', () => {
    expect(diskBytes({ size: 1_000_000, blocks: 400, nlink: 1 })).toBe(204_800)
  })
  it('arquivo pequeno dentro da tabela do NTFS (0 blocos): o tamanho', () => {
    expect(diskBytes({ size: 300, blocks: 0, nlink: 1 })).toBe(300)
  })
  it('arquivo com outro nome em outro lugar (hard link, pnpm): 0', () => {
    expect(diskBytes({ size: 10_000, blocks: 24, nlink: 2 })).toBe(0)
  })

  it('measureFolder não conta arquivos com hard link para fora', async () => {
    const r = await tempRoot('sweepwise-hl-')
    try {
      await mkdir(join(r, 'loja'))
      await mkdir(join(r, 'node_modules'))
      await writeFile(join(r, 'loja', 'lib.js'), Buffer.alloc(20_000, 1))
      await link(join(r, 'loja', 'lib.js'), join(r, 'node_modules', 'lib.js'))
      await writeFile(join(r, 'node_modules', 'proprio.js'), Buffer.alloc(8_000, 1))
      const s = await measureFolder(join(r, 'node_modules'))
      expect(s.fileCount).toBe(2)
      expect(s.sizeBytes).toBe(8_000)
    } finally {
      await removeRoot(r)
    }
  })
})
