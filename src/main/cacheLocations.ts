// Transforma o catálogo (src/shared/catalog.ts) nos caches que existem neste PC:
// troca %LOCALAPPDATA% etc. pelos caminhos reais e expande o "*" (perfis).
import { existsSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { CACHE_CATALOG } from '../shared/catalog'
import type { FoundCache } from './scanner'

function expandVars(template: string, env: NodeJS.ProcessEnv): string | null {
  const vars: Record<string, string | undefined> = {
    '%LOCALAPPDATA%': env.LOCALAPPDATA,
    '%APPDATA%': env.APPDATA,
    '%TEMP%': env.TEMP,
    '%USERPROFILE%': env.USERPROFILE
  }
  for (const [name, value] of Object.entries(vars)) {
    if (template.startsWith(name)) return value ? value + template.slice(name.length) : null
  }
  return template
}

/** Resolve um caminho com "*" em todas as pastas que existem. Devolve [caminho, nome do "*"]. */
function expandStar(path: string): [string, string | null][] {
  const star = path.indexOf('*')
  if (star === -1) return existsSync(path) ? [[path, null]] : []
  const base = path.slice(0, star - 1)
  const rest = path.slice(star + 1)
  if (!existsSync(base)) return []
  let names: string[] = []
  try {
    names = readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  } catch {
    return []
  }
  return names.map((n): [string, string] => [join(base, n) + rest, n]).filter(([p]) => existsSync(p))
}

export function knownCaches(env: NodeJS.ProcessEnv = process.env): FoundCache[] {
  const found: FoundCache[] = []
  for (const entry of CACHE_CATALOG) {
    // O catálogo usa "\\" (Windows); fora dele (testes no Linux), vira "/".
    const path = expandVars(entry.path, env)?.replace(/\\/g, sep)
    if (!path) continue
    for (const [real, profile] of expandStar(path)) {
      const label = profile && profile !== 'Default' ? `${entry.label} (${profile})` : entry.label
      found.push({ label, path: real, safety: entry.safety, whatIs: entry.whatIs, ifDeleted: entry.ifDeleted })
    }
  }
  return found
}
