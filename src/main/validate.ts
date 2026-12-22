// Tudo que chega da tela pelo IPC é "unknown" até ser conferido aqui.
// A tela pode ter um defeito; o processo principal não confia nela.
import type { FullScanOptions } from '../shared/types'
import { isMonthOption, type MonthOption } from '../shared/rules'
import { appError } from '../shared/errors'

export function parseMonths(value: unknown): MonthOption {
  if (!isMonthOption(value)) throw appError('invalid-months')
  return value
}

/** "c:\" e "C:\" viram "C:\"; qualquer outra coisa é descartada. */
export function parseDriveRoot(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z]:\\$/i.test(value) ? value.toUpperCase() : null
}

export function parseFullScanOptions(value: unknown): FullScanOptions {
  if (typeof value !== 'object' || value === null) throw appError('invalid-options')
  const v = value as Record<string, unknown>
  const months = parseMonths(v.months)
  if (typeof v.minBytes !== 'number' || !Number.isFinite(v.minBytes) || v.minBytes < 0) throw appError('invalid-options')
  const raw = Array.isArray(v.roots) ? v.roots : []
  const roots = [...new Set(raw.map(parseDriveRoot).filter((r): r is string => r !== null))]
  if (roots.length === 0) throw appError('invalid-options')
  return { roots, months, minBytes: v.minBytes }
}

/** Os ids pedidos para limpar: só textos, sem repetir. */
export function parseIds(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === 'string'))] : []
}
