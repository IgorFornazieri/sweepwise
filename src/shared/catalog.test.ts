import { describe, expect, it } from 'vitest'
import { CACHE_CATALOG } from './catalog'

describe('catálogo de caches', () => {
  it('cada entrada tem id único, caminho com variável e as duas explicações', () => {
    const ids = new Set<string>()
    for (const c of CACHE_CATALOG) {
      expect(ids.has(c.id)).toBe(false)
      ids.add(c.id)
      expect(c.path).toMatch(/^%(LOCALAPPDATA|APPDATA|TEMP|USERPROFILE)%/)
      expect(c.whatIs.length).toBeGreaterThan(10)
      expect(c.ifDeleted.length).toBeGreaterThan(10)
    }
  })

  it('caches de shader avisam que o jogo recompila', () => {
    const shaders = CACHE_CATALOG.filter((c) => c.label.includes('shaders'))
    expect(shaders.length).toBeGreaterThan(3)
    for (const s of shaders) {
      expect(s.safety).toBe('caution')
      expect(s.ifDeleted).toMatch(/compilam de novo/)
    }
  })
})
