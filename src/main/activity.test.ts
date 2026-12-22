// As buscas com a regra de "uso" do app ligada por inteiro: a data de criação
// também conta (src/test-setup.ts desliga isso nos outros testes, porque os
// arquivos de exemplo acabaram de ser criados). Aqui o "agora" das buscas fica
// no futuro, e uma cópia antiga feita "hoje" tem de continuar parecendo nova.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { utimes } from 'node:fs/promises'
import { join } from 'node:path'
import { activityOptions, scanStale } from './scanner'
import { fullScan } from './fullScan'
import { DAY, file, removeRoot, tempRoot, testSys } from './testFs'

const FUTURE = Date.now() + 100 * DAY
let root: string

beforeAll(async () => {
  activityOptions.useCreationTime = true
  root = await tempRoot('sweepwise-uso-')
  // Copiada "hoje" (criação = agora) de um backup com arquivos de 3 anos atrás.
  await file(join(root, 'copia', 'a.bin'), { bytes: 3000 })
  const old = new Date(Date.now() - 1000 * DAY)
  await utimes(join(root, 'copia', 'a.bin'), old, old)
  await utimes(join(root, 'copia'), old, old)
  await file(join(root, 'Downloads', 'setup.exe'), { bytes: 3000 })
  await utimes(join(root, 'Downloads', 'setup.exe'), old, old)
})

afterAll(async () => {
  activityOptions.useCreationTime = false
  await removeRoot(root)
})

describe('com a data de criação contando (como no app)', () => {
  it('Pastas paradas: uma cópia de 100 dias atrás não está parada há 6 meses', async () => {
    expect(await scanStale(root, 6, testSys(), { now: FUTURE })).toEqual([])
  })

  it('varredura completa: nem a pasta copiada nem o instalador copiado aparecem', async () => {
    const items = await fullScan(
      { roots: [root], months: 6, minBytes: 1000 },
      {
        sys: testSys(),
        caches: [],
        downloadsDir: join(root, 'Downloads'),
        signal: new AbortController().signal,
        onProgress: () => {},
        now: FUTURE,
        thresholds: { cache: 100, leftover: 1000, download: 1000 }
      }
    )
    expect(items).toEqual([])
  })

  it('sem a data de criação, os dois apareceriam (o teste distingue as regras)', async () => {
    activityOptions.useCreationTime = false
    try {
      expect((await scanStale(root, 6, testSys(), { now: FUTURE })).map((i) => i.label)).toContain('copia')
    } finally {
      activityOptions.useCreationTime = true
    }
  })
})
