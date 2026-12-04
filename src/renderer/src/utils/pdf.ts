// PDF 处理工具
// 在渲染进程中使用 pdfjs-dist 将 PDF 转为图片

import * as pdfjsLib from 'pdfjs-dist'
import type { DocumentInitParameters, PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/display/api'
import { applyCjkTextRenderFallback } from '../../../shared/pdf-text-render-fallback'

// 设置 worker 的路径
// Vite 环境下可以使用 ?url 来获取资源路径
// 这里假设通过网络路径加载或者使用 electron-vite 的特定配置
// 临时将 worker 设为 null，或者直接引入 pdfjs-dist/build/pdf.worker.mjs
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.mjs',
  import.meta.url
).toString()

const PDFJS_ASSET_BASE_PATH = 'pdfjs'

function getRendererAssetUrl(path: string): string {
  return new URL(path.replace(/^\/+/, ''), window.location.href).toString()
}

export interface PdfExtractResult {
  title: string
  pageCount: number
  images: string[] // base64 格式
}

export interface PdfPageImage {
  pageNum: number
  pageCount: number
  dataUrl: string
}

export interface PdfInfo {
  title: string
  pageCount: number
}

export interface PdfConvertOptions {
  scale?: number
  collectImages?: boolean
  onPage?: (page: PdfPageImage) => void | Promise<void>
}

interface CachedPdfDocument {
  promise: Promise<PDFDocumentProxy>
  lastUsed: number
  pendingPageImages: Map<string, Promise<PdfPageImage>>
}

type PdfLoadSource = Pick<DocumentInitParameters, 'data' | 'url'>

interface PdfMetadataInfo {
  Title?: unknown
}

const pdfDocumentCache = new Map<string, CachedPdfDocument>()
const MAX_CACHED_PDF_DOCUMENTS = 2

function normalizePdfFilePath(filePath: unknown): string {
  if (typeof filePath !== 'string') {
    throw new Error('PDF 文件路径无效，请重新导入该文献。')
  }

  const normalized = filePath.trim()
  if (!normalized) {
    throw new Error('PDF 文件路径为空，请重新导入该文献。')
  }

  return normalized
}

async function readPdfFileBuffer(filePath: unknown): Promise<ArrayBuffer> {
  return window.api.readFileBuffer(normalizePdfFilePath(filePath))
}

function buildPdfLoadParams(source: PdfLoadSource): DocumentInitParameters {
  return {
    ...source,
    cMapUrl: getRendererAssetUrl(`${PDFJS_ASSET_BASE_PATH}/cmaps/`),
    cMapPacked: true,
    standardFontDataUrl: getRendererAssetUrl(`${PDFJS_ASSET_BASE_PATH}/standard_fonts/`),
    useWorkerFetch: false,
    useSystemFonts: true,
    isEvalSupported: false,
  }
}

function toLocalResourceUrl(filePath: unknown): string {
  const normalized = normalizePdfFilePath(filePath).replace(/\\/g, '/')
  return `local-resource://file/${encodeURIComponent(normalized)}`
}

function normalizePdfCacheKey(filePath: unknown): string {
  return normalizePdfFilePath(filePath)
}

function isLocalResourceResponseError(error: unknown): boolean {
  const status = typeof error === 'object' && error !== null && 'status' in error
    ? Number((error as { status?: unknown }).status)
    : Number.NaN
  const message = error instanceof Error ? error.message : String(error || '')
  return status === 0 || /Unexpected server response \(0\)/i.test(message)
}

async function loadPdfDocumentFromSource(source: PdfLoadSource, timeoutMessage: string): Promise<PDFDocumentProxy> {
  const loadingTask = pdfjsLib.getDocument(buildPdfLoadParams(source))
  try {
    return await withTimeout(loadingTask.promise, 30000, timeoutMessage)
  } catch (error) {
    void loadingTask.destroy().catch(() => undefined)
    throw error
  }
}

async function loadPdfDocumentFromFile(filePath: unknown, timeoutMessage: string): Promise<PDFDocumentProxy> {
  const normalizedPath = normalizePdfFilePath(filePath)
  try {
    return await loadPdfDocumentFromSource({ url: toLocalResourceUrl(normalizedPath) }, timeoutMessage)
  } catch (error) {
    if (!isLocalResourceResponseError(error)) throw error
    console.warn('本地 PDF 协议返回状态异常，已回退到文件缓冲加载', error)
    return loadPdfDocumentFromSource({ data: await readPdfFileBuffer(normalizedPath) }, timeoutMessage)
  }
}

function getCachedPdfDocument(filePath: unknown): CachedPdfDocument {
  const cacheKey = normalizePdfCacheKey(filePath)
  const cached = pdfDocumentCache.get(cacheKey)
  if (cached) {
    cached.lastUsed = Date.now()
    return cached
  }

  const promise = loadPdfDocumentFromFile(cacheKey, 'PDF 页面加载超时，请确认文件未损坏后重试。')
  const entry: CachedPdfDocument = { promise, lastUsed: Date.now(), pendingPageImages: new Map() }
  pdfDocumentCache.set(cacheKey, entry)
  void promise.catch(() => {
    const current = pdfDocumentCache.get(cacheKey)
    if (current?.promise === promise) pdfDocumentCache.delete(cacheKey)
  })

  if (pdfDocumentCache.size > MAX_CACHED_PDF_DOCUMENTS) {
    const staleEntries = [...pdfDocumentCache.entries()]
      .filter(([key]) => key !== cacheKey)
      .sort((left, right) => left[1].lastUsed - right[1].lastUsed)

    for (const [key, entry] of staleEntries.slice(0, pdfDocumentCache.size - MAX_CACHED_PDF_DOCUMENTS)) {
      pdfDocumentCache.delete(key)
      void entry.promise.then((pdf) => pdf?.destroy?.()).catch(() => undefined)
    }
  }

  return entry
}

export function releaseCachedPdfDocument(filePath: unknown): void {
  try {
    const cacheKey = normalizePdfCacheKey(filePath)
    const entry = pdfDocumentCache.get(cacheKey)
    if (!entry) return
    pdfDocumentCache.delete(cacheKey)
    void entry.promise.then((pdf) => pdf?.destroy?.()).catch(() => undefined)
  } catch {
    // Ignore invalid paths during cleanup.
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: number | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(message)), timeoutMs)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) window.clearTimeout(timer)
  })
}

function getPdfMetadataTitle(metadata: Awaited<ReturnType<PDFDocumentProxy['getMetadata']>>): string | null {
  const info = metadata.info as PdfMetadataInfo | null
  const title = info?.Title
  return typeof title === 'string' && title.trim() ? title : null
}

/**
 * 将 PDF 文件转换为 Base64 图片数组
 * @param fileBuffer PDF 文件的 ArrayBuffer
 * @param scale 渲染缩放比例，影响清晰度
 */
export async function convertPdfToImages(fileBuffer: ArrayBuffer, scaleOrOptions: number | PdfConvertOptions = 2.0): Promise<PdfExtractResult> {
  return convertPdfSourceToImages({ data: fileBuffer }, scaleOrOptions)
}

export async function convertPdfFileToImages(filePath: unknown, scaleOrOptions: number | PdfConvertOptions = 2.0): Promise<PdfExtractResult> {
  return convertPdfDocumentToImages(
    await loadPdfDocumentFromFile(filePath, 'PDF 页面加载超时，请确认文件未损坏后重试。'),
    scaleOrOptions
  )
}

export async function getPdfFileInfo(filePath: unknown): Promise<PdfInfo> {
  const normalizedPath = normalizePdfFilePath(filePath)
  const info = await window.api.getPdfInfo(normalizedPath)
  return {
    title: info.title || '未命名文档',
    pageCount: info.pageCount,
  }
}

export async function renderPdfFilePageToImage(filePath: unknown, pageNum: number, scale = 2.0): Promise<PdfPageImage> {
  const entry = getCachedPdfDocument(filePath)
  const key = `${pageNum}:${scale}`
  const pending = entry.pendingPageImages.get(key)
  if (pending) return pending

  const rendering = (async () => {
    const pdf = await entry.promise
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > pdf.numPages) {
      throw new Error(`PDF 原件共 ${pdf.numPages} 页，无法生成第 ${pageNum} 页的预览。`)
    }
    const page = await pdf.getPage(pageNum)
    const dataUrl = await renderPdfPageImage(page, scale)
    return { pageNum, pageCount: pdf.numPages, dataUrl }
  })()
  entry.pendingPageImages.set(key, rendering)
  try {
    return await rendering
  } finally {
    entry.pendingPageImages.delete(key)
  }
}

async function renderPdfPageImage(page: PDFPageProxy, scale: number): Promise<string> {
  const canvas = document.createElement('canvas')
  try {
    const viewport = page.getViewport({ scale })
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建 Canvas 2D Context')
    canvas.height = viewport.height
    canvas.width = viewport.width
    const renderTask = page.render({ canvasContext: ctx, viewport })
    try {
      await withTimeout(renderTask.promise, 30000, 'PDF 页面渲染超时，稍后可再次重试。')
    } catch (error) {
      renderTask.cancel()
      throw error
    }
    await applyCjkTextRenderFallback(page, viewport, ctx, canvas.width, canvas.height).catch((error) => {
      console.warn('PDF CJK text render fallback failed', error)
    })
    return canvas.toDataURL('image/jpeg', 0.8)
  } finally {
    canvas.width = 1
    canvas.height = 1
    page.cleanup()
  }
}

async function convertPdfSourceToImages(source: PdfLoadSource, scaleOrOptions: number | PdfConvertOptions = 2.0): Promise<PdfExtractResult> {
  return convertPdfDocumentToImages(
    await loadPdfDocumentFromSource(source, 'PDF 页面加载超时，请确认文件未损坏后重试。'),
    scaleOrOptions
  )
}

async function convertPdfDocumentToImages(pdf: PDFDocumentProxy, scaleOrOptions: number | PdfConvertOptions = 2.0): Promise<PdfExtractResult> {
  const options: PdfConvertOptions = typeof scaleOrOptions === 'number'
    ? { scale: scaleOrOptions, collectImages: true }
    : { collectImages: true, ...scaleOrOptions }
  const scale = options.scale ?? 2.0
  
  const pageCount = pdf.numPages
  const images: string[] = []

  // 获取 PDF 元数据（标题等）
  let title = '未命名文档'
  try {
    const metadata = await pdf.getMetadata()
    title = getPdfMetadataTitle(metadata) ?? title
  } catch (e) {
    console.warn('获取 PDF 元数据失败', e)
  }

  try {
    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdf.getPage(pageNum)
      const dataUrl = await renderPdfPageImage(page, scale)
      if (options.collectImages !== false) images.push(dataUrl)
      await options.onPage?.({ pageNum, pageCount, dataUrl })
    }
  } finally {
    await pdf.destroy().catch(() => undefined)
  }

  return {
    title,
    pageCount,
    images
  }
}
