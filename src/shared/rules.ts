// Regras puras: só recebem dados e devolvem resposta, sem tocar no disco.
// Por isso são fáceis de testar (ver rules.test.ts).

const MS_PER_DAY = 86_400_000

/** Limite de tempo: tudo mais antigo que isso conta como "parado". */
export function staleCutoff(now: number, months: number): number {
  return now - months * 30 * MS_PER_DAY
}

export function isStale(lastModified: number, now: number, months: number): boolean {
  return lastModified < staleCutoff(now, months)
}

/** 1536 -> "1,5 KB" (formato brasileiro). */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: digits })} ${units[unit]}`
}

/** "há 8 meses", "há 2 anos", "hoje". */
export function describeAge(lastModified: number, now: number): string {
  const days = Math.floor((now - lastModified) / MS_PER_DAY)
  if (days < 1) return 'hoje'
  if (days < 30) return days === 1 ? 'há 1 dia' : `há ${days} dias`
  const months = Math.floor(days / 30)
  if (months < 12) return months === 1 ? 'há 1 mês' : `há ${months} meses`
  const years = Math.floor(months / 12)
  return years === 1 ? 'há 1 ano' : `há ${years} anos`
}

/** Padroniza um caminho do Windows para comparar: minúsculo, com "\" e sem "\" no fim. */
export function normalizePath(p: string): string {
  let n = p.replace(/\//g, '\\').toLowerCase()
  while (n.length > 3 && n.endsWith('\\')) n = n.slice(0, -1)
  return n
}

function isInside(child: string, parent: string): boolean {
  return child === parent || child.startsWith(parent + '\\')
}

/** O caminho `child` é igual a `parent` ou fica dentro dele? */
export function isInsidePath(child: string, parent: string): boolean {
  return isInside(normalizePath(child), normalizePath(parent))
}

/**
 * Remove os itens que já estão dentro de outro item da lista.
 * Ex.: se "D:\Projetos\velho" e "D:\Projetos\velho\node_modules" estão
 * marcados, só o primeiro conta (ele já leva o segundo junto). Assim o total
 * não soma o mesmo espaço duas vezes.
 */
export function withoutNested<T extends { path: string }>(items: T[]): T[] {
  const byLength = [...items].sort((a, b) => a.path.length - b.path.length)
  const kept: T[] = []
  for (const item of byLength) {
    if (!kept.some((k) => isInsidePath(item.path, k.path))) kept.push(item)
  }
  return kept
}

export interface SystemFolders {
  windows: string
  programFiles: string[]
  userProfile: string
}

/**
 * Pastas que o app NUNCA pode mandar para a Lixeira, mesmo que alguém peça:
 * raiz de um disco, o Windows, os Arquivos de Programas e as pastas
 * principais do usuário (o perfil, Documentos, Área de Trabalho, Downloads).
 */
export function isProtectedPath(path: string, sys: SystemFolders): boolean {
  const p = normalizePath(path)
  if (/^[a-z]:\\?$/.test(p)) return true
  // C:\Users e a pasta de perfil de cada usuário (C:\Users\Fulano)
  if (/^[a-z]:\\users(\\[^\\]+)?$/.test(p)) return true
  if (isInside(p, normalizePath(sys.windows))) return true
  if (sys.programFiles.some((pf) => isInside(p, normalizePath(pf)))) return true
  const home = normalizePath(sys.userProfile)
  const mainUserFolders = ['', '\\documents', '\\desktop', '\\downloads', '\\appdata', '\\appdata\\local', '\\appdata\\roaming']
  return mainUserFolders.some((f) => p === home + f)
}

export function totalSize(items: { sizeBytes: number }[]): number {
  return items.reduce((sum, item) => sum + item.sizeBytes, 0)
}
