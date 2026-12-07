import OpenCC from 'opencc-js'

const toSimplified = OpenCC.Converter({ from: 'tw', to: 'cn' })
const normalizedCodeUnits = new Map<number, string>()

export function normalizeWhitespace(value: string): string {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

export function normalizeChineseSearchText(value: string): string {
  const compact = normalizeWhitespace(value)
  return compact ? toSimplified(compact) : ''
}

// Match the existing UTF-16 offset contract. Index building and hit projection
// repeatedly see the same code units, especially across a large scanned book.
export function normalizeSearchCodeUnit(codeUnit: number): string {
  const cached = normalizedCodeUnits.get(codeUnit)
  if (cached !== undefined) return cached
  const normalized = normalizeChineseSearchText(String.fromCharCode(codeUnit))
  normalizedCodeUnits.set(codeUnit, normalized)
  return normalized
}
