export const DEFAULT_PADDLE_OCR_MODEL = 'PaddleOCR-VL-1.8'
export const BUILT_IN_PADDLE_OCR_MODELS = [DEFAULT_PADDLE_OCR_MODEL, 'PaddleOCR-VL-1.6', 'PP-StructureV3'] as const

export function getSupportedPaddleOcrModel(model: string | null | undefined): string | undefined {
  const value = model?.trim() || ''
  const vlVersion = /^PaddleOCR-VL-(\d+(?:\.\d+)+)$/i.exec(value)
  if (vlVersion) {
    const [major, minor] = vlVersion[1].split('.').map(Number)
    if (major > 1 || (major === 1 && minor >= 6)) return `PaddleOCR-VL-${vlVersion[1]}`
  }
  const structureVersion = /^PP-StructureV(\d+(?:\.\d+)*)$/i.exec(value)
  if (structureVersion) return `PP-StructureV${structureVersion[1]}`
  return undefined
}

export function resolvePaddleOcrModel(model: string | null | undefined): string {
  return getSupportedPaddleOcrModel(model) || DEFAULT_PADDLE_OCR_MODEL
}
