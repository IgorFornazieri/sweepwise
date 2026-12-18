// Pastas de cache conhecidas no Windows. Cache = cópia temporária que o
// programa recria sozinho quando precisa, por isso é seguro limpar.
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export function knownCaches(env: NodeJS.ProcessEnv = process.env): { label: string; path: string }[] {
  const local = env.LOCALAPPDATA ?? ''
  const home = env.USERPROFILE ?? ''
  const roaming = env.APPDATA ?? ''
  const candidates = [
    { label: 'Arquivos temporários do Windows', path: env.TEMP ?? join(local, 'Temp') },
    { label: 'Cache do npm', path: join(local, 'npm-cache') },
    { label: 'Cache do Yarn', path: join(local, 'Yarn', 'Cache') },
    { label: 'Cache do pip (Python)', path: join(local, 'pip', 'cache') },
    { label: 'Cache do Gradle', path: join(home, '.gradle', 'caches') },
    { label: 'Cache do Google Chrome', path: join(local, 'Google', 'Chrome', 'User Data', 'Default', 'Cache') },
    { label: 'Cache do Microsoft Edge', path: join(local, 'Microsoft', 'Edge', 'User Data', 'Default', 'Cache') },
    { label: 'Cache do VS Code', path: join(roaming, 'Code', 'Cache') }
  ]
  return candidates.filter((c) => local && existsSync(c.path))
}
