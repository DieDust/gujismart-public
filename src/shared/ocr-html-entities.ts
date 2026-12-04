function decodeCodePoint(entity: string, digits: string, radix: number): string {
  const value = Number.parseInt(digits, radix)
  if (!Number.isInteger(value) || value === 0 || value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) {
    return entity
  }
  return String.fromCodePoint(value)
}

export function decodeOcrHtmlEntities(value: string): string {
  return String(value || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (entity, digits) => decodeCodePoint(entity, digits, 16))
    .replace(/&#(\d+);/g, (entity, digits) => decodeCodePoint(entity, digits, 10))
}
