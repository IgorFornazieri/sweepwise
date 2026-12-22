// Testa a varredura completa num "disco de mentira": uma pasta temporária
// com projetos parados, um ativo, uma pasta "Windows", um cache e downloads.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { realpath } from 'node:fs/promises'
import { join } from 'node:path'
import type { FullScanProgress, ScanItem } from '../shared/types'
import { fullScan } from './fullScan'
import { unchangedSinceScan } from './changeGuard'
import { file, removeRoot, tempRoot, testSys } from './testFs'

const NOW = Date.now()
let root: string
let items: ScanItem[]
const progress: FullScanProgress[] = []

function options() {
  return { roots: [root], months: 6, minBytes: 1000 }
}

function deps(signal = new AbortController().signal) {
  return {
    sys: testSys({ windows: join(root, 'Windows'), userProfile: join(root, 'perfil') }),
    caches: [
      { label: 'Cache X', path: join(root, 'cache-x'), safety: 'safe' as const, whatIs: 'Um cache.', ifDeleted: 'Nada.' }
    ],
    downloadsDir: join(root, 'Downloads'),
    signal,
    onProgress: (p: FullScanProgress) => progress.push(p),
    now: NOW,
    thresholds: { cache: 100, leftover: 1000, download: 1000 }
  }
}

beforeAll(async () => {
  root = await tempRoot('sweepwise-full-')
  // Projeto parado com node_modules: o resto aparece, e a pasta também
  await file(join(root, 'Projetos', 'parado', 'index.js'), { bytes: 500, daysAgo: 400 })
  await file(join(root, 'Projetos', 'parado', 'package.json'), { daysAgo: 400 })
  await file(join(root, 'Projetos', 'parado', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
  // Projeto ativo: nem ele nem o node_modules dele aparecem
  await file(join(root, 'Projetos', 'ativo', 'package.json'), { daysAgo: 400 })
  await file(join(root, 'Projetos', 'ativo', 'node_modules', 'lib', 'a.js'), { bytes: 3000, daysAgo: 400 })
  await file(join(root, 'Projetos', 'ativo', 'index.js'), { bytes: 500, daysAgo: 1 })
  // Pasta grande parada com subpastas: aparece só ela, não as de dentro
  await file(join(root, 'Fotos2019', 'jan', 'a.jpg'), { bytes: 2000, daysAgo: 500 })
  await file(join(root, 'Fotos2019', 'fev', 'b.jpg'), { bytes: 2000, daysAgo: 500 })
  // Pasta pequena parada: abaixo do mínimo, não aparece
  await file(join(root, 'notinhas', 'a.txt'), { daysAgo: 500 })
  // "Windows": nunca entra
  await file(join(root, 'Windows', 'velho', 'x.dll'), { bytes: 5000, daysAgo: 900 })
  // Cache conhecido
  await file(join(root, 'cache-x', 'c.bin'), { bytes: 400 })
  // Downloads: instalador velho aparece; novo, pequeno e não-instalador não
  await file(join(root, 'Downloads', 'setup-velho.exe'), { bytes: 2000, daysAgo: 300 })
  await file(join(root, 'Downloads', 'setup-novo.exe'), { bytes: 2000, daysAgo: 2 })
  await file(join(root, 'Downloads', 'mini.exe'), { daysAgo: 300 })
  await file(join(root, 'Downloads', 'foto.jpg'), { bytes: 2000, daysAgo: 300 })

  items = await fullScan(options(), deps())
})

afterAll(() => removeRoot(root))

const paths = () => items.map((i) => i.path)

describe('fullScan', () => {
  it('acha o cache conhecido com a explicação do catálogo', () => {
    const cache = items.find((i) => i.kind === 'cache')
    expect(cache?.path).toBe(join(root, 'cache-x'))
    expect(cache?.ifDeleted).toBe('Nada.')
  })

  it('sugere node_modules só de projeto parado, com o selo Atenção (#43)', () => {
    const leftovers = items.filter((i) => i.kind === 'leftover')
    expect(leftovers.map((i) => i.path)).toEqual([join(root, 'Projetos', 'parado', 'node_modules')])
    expect(leftovers[0].label).toBe('node_modules de parado')
    expect(leftovers[0].safety).toBe('caution')
  })

  it('agrupa pastas paradas no nível mais alto possível', () => {
    expect(paths()).toContain(join(root, 'Fotos2019'))
    expect(paths()).not.toContain(join(root, 'Fotos2019', 'jan'))
    expect(paths()).not.toContain(join(root, 'Projetos'))
    expect(paths()).not.toContain(join(root, 'Projetos', 'ativo'))
  })

  it('ignora pastas pequenas, o Windows e a raiz', () => {
    expect(paths().some((p) => p.includes('notinhas'))).toBe(false)
    expect(paths().some((p) => p.includes('Windows'))).toBe(false)
    expect(paths()).not.toContain(root)
  })

  it('sugere só instaladores antigos e grandes da pasta Downloads', () => {
    const downloads = items.filter((i) => i.kind === 'download').map((i) => i.label)
    expect(downloads).toEqual(['setup-velho.exe'])
  })

  it('avisa o andamento enquanto roda', () => {
    expect(progress.length).toBeGreaterThan(0)
    expect(progress.some((p) => p.phase === 'disk')).toBe(true)
  })

  it('tudo que ela sugere passa na conferência logo depois (as duas medições batem)', async () => {
    const rules = { sys: deps().sys, cachePaths: new Set<string>() }
    for (const item of items) {
      const withReal = { ...item, guard: { ...item.guard!, real: await realpath(item.path) } }
      expect(await unchangedSinceScan(withReal, rules), item.path).toBe(true)
    }
  })

  it('para quando é cancelada', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(fullScan(options(), deps(controller.signal))).rejects.toThrow('cancelled')
  })
})
