// knownCaches decide quais pastas são esvaziadas (#15): testa com um perfil de mentira.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { knownCaches } from './cacheLocations'

let home: string
beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'sweepwise-perfil-'))
  await mkdir(join(home, 'Local', 'npm-cache'), { recursive: true })
  await mkdir(join(home, 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Cache'), { recursive: true })
  await mkdir(join(home, 'Local', 'Google', 'Chrome', 'User Data', 'Profile 1', 'Cache'), { recursive: true })
})
afterAll(() => rm(home, { recursive: true, force: true }))

describe('knownCaches', () => {
  it('troca as variáveis pelo caminho real, expande os perfis e só lista o que existe', () => {
    const found = knownCaches({ LOCALAPPDATA: join(home, 'Local'), APPDATA: join(home, 'Roaming'), TEMP: join(home, 'nao-existe'), USERPROFILE: home })
    const paths = found.map((c) => c.path)
    expect(paths).toContain(join(home, 'Local', 'npm-cache'))
    expect(paths).toContain(join(home, 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Cache'))
    expect(found.some((c) => c.label.includes('(Profile 1)'))).toBe(true)
    expect(paths.every((p) => p.startsWith(home))).toBe(true)
  })

  it('pula entradas cuja variável não existe', () => {
    expect(knownCaches({})).toEqual([])
  })
})
