// A conferência antes de limpar, numa pasta temporária de verdade.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ScanItem } from '../shared/types'
import { isLeftoverDir, measureFolder, staleItem } from './scanner'
import { unchangedSinceScan, type GuardRules } from './changeGuard'
import { file, removeRoot, tempRoot, testSys } from './testFs'

let root: string
beforeEach(async () => {
  root = await tempRoot('sweepwise-guard-')
})
afterEach(() => removeRoot(root))

const rules = (over: Partial<GuardRules> = {}): GuardRules => ({ sys: testSys(), cachePaths: new Set(), ...over })

/** Como a busca faz: mede, monta o item e guarda o caminho real (session.ts). */
async function scanned(dir: string): Promise<ScanItem> {
  const item = staleItem(dir, await measureFolder(dir, { undated: isLeftoverDir }), Date.now())
  return { ...item, guard: { ...item.guard!, real: await realpath(dir) } }
}

describe('unchangedSinceScan', () => {
  it('libera uma pasta que continua igual', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan(item, rules())).toBe(true)
  })

  it('recusa se apareceu um arquivo novo depois da varredura', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await writeFile(join(root, 'velho', 'novo.txt'), 'importante')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se um arquivo antigo foi movido para dentro depois da varredura (#17)', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    await file(join(root, 'outra', 'contrato.pdf'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await rename(join(root, 'outra', 'contrato.pdf'), join(root, 'velho', 'contrato.pdf'))
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se uma pasta de cima virou junção para outro lugar (#18)', async () => {
    await file(join(root, 'isca', 'Fotos', 'a.jpg'), { daysAgo: 400 })
    await file(join(root, 'Nuvem', 'Fotos', 'b.jpg'), { daysAgo: 400 })
    const item = await scanned(join(root, 'isca', 'Fotos'))
    await rename(join(root, 'isca'), join(root, 'isca-antiga'))
    await symlink(join(root, 'Nuvem'), join(root, 'isca'), 'junction')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se o lugar real agora é protegido', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan(item, rules({ sys: testSys({ noTouch: [join(root, 'velho')] }) }))).toBe(false)
  })

  it('recusa se apareceu dentro algo em que a busca não entra', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await mkdir(join(root, 'velho', 'steamapps'))
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa se a pasta não existe mais', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    await rm(join(root, 'velho'), { recursive: true })
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('node_modules: recusa se o projeto voltou a ser usado', async () => {
    await file(join(root, 'p', 'package.json'), { daysAgo: 400 })
    await file(join(root, 'p', 'node_modules', 'lib', 'a.js'), { daysAgo: 400 })
    const project = await measureFolder(join(root, 'p'), { undated: isLeftoverDir })
    const nm = await measureFolder(join(root, 'p', 'node_modules'))
    const path = join(root, 'p', 'node_modules')
    const item: ScanItem = {
      ...staleItem(path, nm, Date.now()),
      kind: 'leftover',
      guard: { root: join(root, 'p'), newest: project.newestMtime, skipLeftovers: true, real: await realpath(path) }
    }
    expect(await unchangedSinceScan(item, rules())).toBe(true)
    await writeFile(join(root, 'p', 'index.js'), 'novo')
    expect(await unchangedSinceScan(item, rules())).toBe(false)
  })

  it('recusa um item sem o caminho real guardado na busca (#47)', async () => {
    await file(join(root, 'velho', 'a.txt'), { daysAgo: 400 })
    const item = await scanned(join(root, 'velho'))
    expect(await unchangedSinceScan({ ...item, guard: { ...item.guard!, real: undefined } }, rules())).toBe(false)
    expect(await unchangedSinceScan({ ...item, guard: undefined }, rules())).toBe(false)
  })
})
