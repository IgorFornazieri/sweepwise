// Regras puras: só recebem dados e devolvem resposta, sem tocar no disco.
// Por isso são fáceis de testar (ver rules.test.ts).
import type { CleanResult, ScanItem } from './types'

/** Os prazos que a tela oferece. O processo principal recusa qualquer outro. */
export const MONTH_OPTIONS = [3, 6, 12, 24] as const

export type MonthOption = (typeof MONTH_OPTIONS)[number]

export function isMonthOption(value: unknown): value is MonthOption {
  return (MONTH_OPTIONS as readonly unknown[]).includes(value)
}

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
  if (child === parent) return true
  // A raiz de um disco ("c:\\") já termina com a barra.
  return child.startsWith(parent.endsWith('\\') ? parent : parent + '\\')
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
  /**
   * Pastas pessoais no lugar real, mesmo se foram movidas para outro disco ou
   * para o OneDrive (Documentos, Imagens, Vídeos, Músicas...).
   */
  userFolders: string[]
  /** OneDrive e pastas de programas instalados (lidas do registro do Windows), com e sem junções. */
  noTouch: string[]
}

/**
 * Pastas que o app NUNCA pode mandar para a Lixeira, mesmo que alguém peça:
 * - a raiz de um disco, C:\Users e o perfil de cada usuário;
 * - qualquer coisa dentro do Windows, dos Arquivos de Programas, do OneDrive
 *   ou de um programa instalado, e as pastas que contêm um desses;
 * - as pastas principais do usuário (perfil, Documentos, Área de Trabalho,
 *   Downloads, Imagens, Vídeos, Músicas, AppData) e as pastas que contêm uma delas.
 *   O que fica DENTRO delas pode aparecer (ex.: uma subpasta parada de Documentos);
 * - as pastas de configuração no perfil (.ssh, .aws, .gnupg...).
 */
const DEVICE_NAMES = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i

/**
 * Nomes que o Windows não trata ao pé da letra: um espaço ou ponto no fim é
 * cortado ("Projeto " vira "Projeto", outra pasta) e CON, NUL, AUX... são
 * dispositivos. O Node lê essas pastas, mas a Lixeira do Windows pode acertar
 * outra coisa: o app nunca mexe nelas.
 */
export function isUnsafeName(name: string): boolean {
  if (name === '.' || name === '..') return false
  return /[ .]$/.test(name) || DEVICE_NAMES.test(name)
}

/** Algum nome do caminho (depois do disco) é um nome que o Windows corta ou trata como dispositivo. */
export function hasUnsafeName(path: string): boolean {
  return path.split(/[\\/]+/).slice(1).some((part) => part !== '' && isUnsafeName(part))
}

export function isProtectedPath(path: string, sys: SystemFolders): boolean {
  if (hasUnsafeName(path)) return true
  const p = normalizePath(path)
  if (/^[a-z]:\\?$/.test(p)) return true
  // C:\Users e a pasta de perfil de cada usuário (C:\Users\Fulano)
  if (/^[a-z]:\\users(\\[^\\]+)?$/.test(p)) return true

  const noTouch = [sys.windows, ...sys.programFiles, ...sys.noTouch].filter(Boolean).map(normalizePath)
  if (noTouch.some((x) => isInside(p, x) || isInside(x, p))) return true

  const home = normalizePath(sys.userProfile)
  const defaults = home
    ? ['', '\\documents', '\\desktop', '\\downloads', '\\pictures', '\\videos', '\\music', '\\appdata', '\\appdata\\local', '\\appdata\\roaming', '\\saved games', '\\contacts', '\\favorites', '\\links', '\\searches'].map((f) => home + f)
    : []
  const keep = [...defaults, ...sys.userFolders.filter(Boolean).map(normalizePath)]
  if (keep.some((k) => isInside(k, p))) return true
  // Pastas de configuração no perfil (.ssh, .aws, .gnupg...): chaves e senhas de programas.
  return home !== '' && p.startsWith(home + '\\.') && !p.slice(home.length + 1).includes('\\')
}

/**
 * Atualiza uma lista depois de uma limpeza:
 * - some o que foi limpo por completo e o que estava dentro dele;
 * - o que foi limpo pela metade fica, com o tamanho que sobrou;
 * - uma pasta que contém algo limpo perde o tamanho liberado
 *   (ex.: limpar p\\node_modules desconta da pasta p).
 */
export function afterClean(list: ScanItem[], cleaned: ScanItem[], results: CleanResult[]): ScanItem[] {
  return list.flatMap((item) => {
    let size = item.sizeBytes
    for (const c of cleaned) {
      const r = results.find((x) => x.id === c.id)
      if (!r) continue
      if (item.id === c.id) {
        if (r.ok) return []
        size -= r.freedBytes
      } else if (isInsidePath(item.path, c.path)) {
        if (r.ok) return []
      } else if (isInsidePath(c.path, item.path)) {
        size -= r.freedBytes
      }
    }
    return [size === item.sizeBytes ? item : { ...item, sizeBytes: Math.max(0, size) }]
  })
}

export function totalSize(items: { sizeBytes: number }[]): number {
  return items.reduce((sum, item) => sum + item.sizeBytes, 0)
}
