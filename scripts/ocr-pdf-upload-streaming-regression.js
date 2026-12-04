const fs = require('fs')
const path = require('path')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function sliceBetween(source, startMarker, endMarker, label) {
  const start = source.indexOf(startMarker)
  assert(start >= 0, `${label} start marker not found`)
  const end = source.indexOf(endMarker, start + startMarker.length)
  assert(end > start, `${label} end marker not found`)
  return source.slice(start, end)
}

function readSource(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n')
}

const root = path.join(__dirname, '..')
const ocrSource = readSource(path.join(root, 'src', 'main', 'ocr.ts'))
const ocrIpcSource = readSource(path.join(root, 'src', 'main', 'ipc', 'ocr.ts'))
const documentViewSource = readSource(path.join(root, 'src', 'renderer', 'src', 'views', 'DocumentView.tsx'))
const librarySource = readSource(path.join(root, 'src', 'renderer', 'src', 'views', 'LibraryView.tsx'))
const batchProcessorSource = readSource(path.join(root, 'src', 'main', 'batch-processor.ts'))
const uploadBlobHelper = sliceBetween(
  ocrSource,
  'async function createPdfUploadBlob',
  'async function submitAsyncPdfJob',
  'PDF upload Blob helper',
)
const submitAsyncPdfJobBody = sliceBetween(
  ocrSource,
  'async function submitAsyncPdfJob',
  'async function submitAsyncOcrJob',
  'async PDF submit',
)
const submitAsyncOcrJobBody = sliceBetween(
  ocrSource,
  'async function submitAsyncOcrJob',
  'async function queryAsyncOcrJob',
  'async OCR submit',
)
const queryAsyncOcrJobBody = sliceBetween(
  ocrSource,
  'async function queryAsyncOcrJob',
  'async function waitForAsyncOcrResult',
  'async PDF status query',
)
const waitForAsyncOcrResultBody = sliceBetween(
  ocrSource,
  'async function waitForAsyncOcrResult',
  'function collectAsyncPagePayloads',
  'async PDF status polling',
)
const createPdfChunkPlanBody = sliceBetween(
  ocrSource,
  'async function createPdfChunkPlan',
  'async function createPdfChunkFromPlan',
  'PDF chunk plan',
)
const createPdfChunkFromPlanBody = sliceBetween(
  ocrSource,
  'async function createPdfChunkFromPlan',
  'function createWholePdfFallbackChunk',
  'PDF chunk creation',
)
const recognizePdfAsyncBody = sliceBetween(
  ocrSource,
  'export async function recognizePdfAsync',
  'export async function recognizeTraditional',
  'async PDF OCR recognition',
)
const asyncPdfOptionalPayloadBody = sliceBetween(
  ocrSource,
  'function getAsyncPdfOptionalPayload',
  'function getAsyncAuthHeaders',
  'async PDF optional payload helper',
)
const prepareImageForOcrUploadBody = sliceBetween(
  ocrSource,
  'export async function prepareImageForOcrUpload',
  'function smoothSeries',
  'OCR image upload preparation',
)
const fetchAsyncOcrJsonLinesBody = sliceBetween(
  ocrSource,
  'async function fetchAsyncOcrJsonLines',
  'function getChunkCompletedPages',
  'async PDF result parsing',
)
const normalizeAsyncPdfChunkResultsBody = sliceBetween(
  ocrSource,
  'async function normalizeAsyncPdfChunkResults',
  'export async function recognizePdfAsync',
  'async PDF result normalization',
)
const shouldUseAsyncPdfOcrBody = sliceBetween(
  ocrSource,
  'export function shouldUseAsyncPdfOcr',
  'interface PdfChunk',
  'async PDF path eligibility',
)
const batchOcrHandlerBody = sliceBetween(
  ocrIpcSource,
  "ipcMain.handle('documents:batchOcr'",
  "ipcMain.handle('pages:rerunOcr'",
  'batch OCR IPC handler',
)
const processDocumentOcrBody = sliceBetween(
  ocrIpcSource,
  'async function processDocumentOcr',
  'export function registerOcrIpc',
  'processDocumentOcr',
)
const postProcessPdfOcrResultsBatchedBody = sliceBetween(
  ocrIpcSource,
  'async function postProcessPdfOcrResultsBatched',
  'async function recognizeSinglePage',
  'async PDF result post-processing helper',
)
const batchPostProcessPdfResultsBatchedBody = sliceBetween(
  batchProcessorSource,
  'private async postProcessPdfResultsBatched',
  'setMainWindow',
  'batch async PDF result post-processing helper',
)

assert(
  ocrSource.includes('openAsBlob'),
  'OCR PDF upload should import fs.openAsBlob for low-memory file uploads',
)
assert(
  shouldUseAsyncPdfOcrBody.includes('statSync(filePath).isFile()')
    && shouldUseAsyncPdfOcrBody.includes('catch {')
    && !shouldUseAsyncPdfOcrBody.includes('if (!existsSync(filePath)) return false'),
  'Async PDF OCR must reject directories and other non-file paths before any read attempt.',
)
assert(
  ocrIpcSource.includes("(error as NodeJS.ErrnoException)?.code === 'EISDIR'")
    && ocrIpcSource.includes('OCR 资源路径指向文件夹，无法读取')
    && batchOcrHandlerBody.includes('Batch worker failed without stopping remaining documents')
    && batchOcrHandlerBody.includes("updateDocumentStatus(docId, 'error', 'error', errorMessage)"),
  'A directory path should produce a readable per-document OCR error without rejecting the remaining batch.',
)
assert(
  uploadBlobHelper.includes('openAsBlob(filePath, { type: \'application/pdf\' })'),
  'OCR PDF upload should create the upload Blob directly from the file path',
)
assert(
  uploadBlobHelper.includes('await readFile(filePath)'),
  'OCR PDF upload may keep a readFile fallback for small files on runtimes without fs.openAsBlob',
)
assert(
  uploadBlobHelper.includes('const stats = await stat(filePath)')
    && uploadBlobHelper.includes('if (stats.size > ASYNC_PDF_MAX_FILE_SIZE)')
    && uploadBlobHelper.includes('不支持低内存 PDF 文件上传'),
  'OCR PDF upload readFile fallback should reject large PDFs instead of loading them fully into memory',
)
assert(
  !submitAsyncPdfJobBody.includes('await readFile(filePath)'),
  'submitAsyncPdfJob should not eagerly read the whole PDF into memory before uploading',
)
assert(
  submitAsyncPdfJobBody.includes('const fileBlob = await createPdfUploadBlob(filePath)'),
  'submitAsyncPdfJob should use the upload Blob helper',
)
assert(
  ocrSource.includes('function getSafeOcrUploadFilename')
    && submitAsyncPdfJobBody.includes('submitAsyncOcrJob(fileBlob, getSafeOcrUploadFilename(filePath), model')
    && submitAsyncOcrJobBody.includes("formData.append('file', file, filename)"),
  'submitAsyncPdfJob should upload PDFs with an ASCII-safe filename so PaddleOCR jobs do not stall on CJK filenames.',
)
assert(
  ocrSource.includes('function getAsyncPdfOptionalPayload')
    && asyncPdfOptionalPayloadBody.includes('useDocOrientationClassify: false')
    && asyncPdfOptionalPayloadBody.includes('useDocUnwarping: false')
    && asyncPdfOptionalPayloadBody.includes('useLayoutDetection: true')
    && asyncPdfOptionalPayloadBody.includes('useChartRecognition: false')
    && asyncPdfOptionalPayloadBody.includes('layoutMergeBboxesMode:')
    && asyncPdfOptionalPayloadBody.includes('markdownIgnoreLabels:')
    && asyncPdfOptionalPayloadBody.includes('returnLayoutPolygonPoints: true')
    && !asyncPdfOptionalPayloadBody.includes('use_doc_preprocessor')
    && !asyncPdfOptionalPayloadBody.includes('use_doc_unwarping')
    && !asyncPdfOptionalPayloadBody.includes('merge_layout_blocks')
    && submitAsyncOcrJobBody.includes("formData.append('optionalPayload', JSON.stringify(submitOptions.optionalPayload))")
    && recognizePdfAsyncBody.includes('const optionalPayload = getAsyncPdfOptionalPayload(options?.ocrOptions, model)')
    && recognizePdfAsyncBody.includes('{ pageRanges: chunk.pageRanges, optionalPayload }'),
  'Async PDF OCR should send official camelCase PaddleOCR web settings that avoid ignored options and document-preprocessor coordinate drift.',
)
assert(
  ocrIpcSource.includes('function getAsyncPdfPostProcessOptions')
    && ocrIpcSource.includes("secondPass: 'none'")
    && postProcessPdfOcrResultsBatchedBody.includes('const postProcessOptions = getAsyncPdfPostProcessOptions(ocrOptions)')
    && postProcessPdfOcrResultsBatchedBody.includes('postProcessRecognizedPageResult(rawResult, item.page.image_path, postProcessOptions')
    && batchProcessorSource.includes('function getAsyncPdfPostProcessOptions')
    && batchPostProcessPdfResultsBatchedBody.includes('const postProcessOptions = getAsyncPdfPostProcessOptions(ocrOptions)')
    && batchPostProcessPdfResultsBatchedBody.includes('postProcessRecognizedPageResult(rawResult, item.page.image_path, postProcessOptions'),
  'Async PDF OCR should not run local guji column segmentation over already structured PaddleOCR PDF results.',
)
assert(
  postProcessPdfOcrResultsBatchedBody.includes('preserveServiceCoordinates: true')
    && batchPostProcessPdfResultsBatchedBody.includes('preserveServiceCoordinates: true')
    && postProcessPdfOcrResultsBatchedBody.includes('serviceCoordinateFallbackSize: getPageImageSize(item.page.image_path)')
    && batchPostProcessPdfResultsBatchedBody.includes('serviceCoordinateFallbackSize: getPageImageSize(item.page.image_path)')
    && !postProcessPdfOcrResultsBatchedBody.includes('const imageCoordinateMismatchIssue = getLikelyAsyncPdfImageCoordinateMismatchIssue(result, item.page.image_path)')
    && !postProcessPdfOcrResultsBatchedBody.includes('tightenTextCoordinatesToLocalInk: true')
    && !batchPostProcessPdfResultsBatchedBody.includes('tightenTextCoordinatesToLocalInk: true'),
  'Async PDF post-processing should preserve service provenance, use any existing local page-image size as fallback, and must not rerun page-image OCR for coordinate repair.',
)
assert(
  !postProcessPdfOcrResultsBatchedBody.includes('ensurePageImageForOcrFallback(item.page')
    && !postProcessPdfOcrResultsBatchedBody.includes('if (!hasReadablePageImage(item.page))')
    && postProcessPdfOcrResultsBatchedBody.includes('postProcessRecognizedPageResult(rawResult, item.page.image_path, postProcessOptions')
    && postProcessPdfOcrResultsBatchedBody.includes('preserveServiceCoordinates: true'),
  'Foreground async PDF OCR save must not materialize missing local page images before saving service-coordinate results.',
)
assert(
  submitAsyncOcrJobBody.includes("formData.append('pageRanges', submitOptions.pageRanges)")
    && createPdfChunkFromPlanBody.includes('const pageRanges = isFullPageSelection ? undefined : toQpdfPageRange(sourcePageIndexes)')
    && createPdfChunkFromPlanBody.includes('targetPageIndexes.slice(targetCursor, targetCursor + Math.max(0, pagesPerChunk))')
    && createPdfChunkFromPlanBody.includes('pageRanges,')
    && recognizePdfAsyncBody.includes('pageRanges: chunk.pageRanges'),
  'Async PDF OCR should use official pageRanges for resume and web-compatible original-PDF page-range chunks.',
)
assert(
  ocrSource.includes('requireFullFileUpload?: boolean')
    && ocrSource.includes('pageRangeChunkSize?: number')
    && ocrSource.includes('function normalizeAsyncPdfPageRangeChunkSize')
    && ocrSource.includes('if (plan.requireFullFileUpload) return false')
    && createPdfChunkPlanBody.includes('requireFullFileUpload = false')
    && createPdfChunkPlanBody.includes('pageRangeChunkSize = 0')
    && createPdfChunkPlanBody.includes('normalizeAsyncPdfPageRangeChunkSize(pageRangeChunkSize, targetPageIndexes.length)')
    && createPdfChunkPlanBody.includes('if (requireFullFileUpload)')
    && createPdfChunkFromPlanBody.includes('const targetPageIndexes = plan.requireFullFileUpload ? allPageIndexes : plan.targetPageIndexes')
    && recognizePdfAsyncBody.includes('Boolean(options?.requireFullFileUpload)')
    && recognizePdfAsyncBody.includes('options?.pageRangeChunkSize'),
  'Async PDF OCR should support original-PDF pageRanges chunks without falling back to single-page or qpdf-copied PDFs.',
)
assert(
  ocrSource.includes('const DEFAULT_ASYNC_PDF_CHUNK_CONCURRENCY = 2')
    && ocrSource.includes('const MAX_ASYNC_PDF_CHUNK_CONCURRENCY = 8')
    && ocrSource.includes("getNumericSetting('ocr_async_pdf_chunk_concurrency'")
    && ocrSource.includes('const asyncSubmitLimit = createAdaptiveLimiter(() => 1)')
    && ocrSource.includes('waitForAsyncPdfSubmitPacing')
    && ocrSource.includes('const asyncPdfJobLimit = createAdaptiveLimiter')
    && ocrSource.includes('Date.now() < asyncPdfReliabilityModeUntil ? 1 : getAsyncPdfChunkConcurrency()'),
  'Async PDF OCR should keep configured per-document concurrency while bounding all live provider jobs with an adaptive global gate.',
)
assert(
  ocrSource.includes('const ASYNC_OCR_QUEUE_BUSY_RETRY_ATTEMPTS = 60')
    && ocrSource.includes('function isAsyncOcrQueueBusyError')
    && ocrSource.includes('提交队列已满')
    && submitAsyncOcrJobBody.includes('const queueBusy = isAsyncOcrQueueBusyError(failure)')
    && submitAsyncOcrJobBody.includes('maxAttempts = Math.max(maxAttempts, ASYNC_OCR_QUEUE_BUSY_RETRY_ATTEMPTS)')
    && submitAsyncOcrJobBody.includes('? Math.min(60000, 5000 * 2 ** Math.min(4, attempt - 1))')
    && ocrSource.includes('if (isAsyncOcrQueueBusyError(failure)) return false'),
  'Async PDF OCR should wait and retry when PaddleOCR reports a full submission queue instead of marking documents failed.',
)
assert(
  !ocrIpcSource.includes('SMALL_PDF_IMAGE_OCR_PAGE_LIMIT')
    && !ocrIpcSource.includes('workPageCount <= SMALL_PDF_IMAGE_OCR_PAGE_LIMIT')
    && ocrIpcSource.includes('if (!shouldUseAsyncPdfOcr(pdfPath, Math.max(pageCount, pages.length, pagesForOcr.length))) return false')
    && ocrIpcSource.indexOf('if (!shouldUseAsyncPdfOcr(pdfPath, Math.max(pageCount, pages.length, pagesForOcr.length))) return false') < ocrIpcSource.indexOf('if (pages.length === 0) return true'),
  'Usable normal PDFs should prefer async PDF OCR before considering local page-image fallback.',
)
assert(
  ocrIpcSource.includes('function getAsyncPdfOcrRouteRisk')
    && !ocrIpcSource.includes("routePreference === 'page_image_vertical'")
    && ocrIpcSource.includes('function clearDocumentOcrRoutePreference')
    && ocrIpcSource.includes("ocrOptions.profile === 'guji_print_vertical'")
    && ocrIpcSource.includes('hasExistingVerticalPageOcrSignals(pages)')
    && ocrIpcSource.includes('hasOldBookRouteHints(doc)')
    && ocrIpcSource.includes('OCR_ASYNC_PDF_GUJI_PAGE_RANGE_CHUNK_SIZE = 25')
    && ocrIpcSource.includes('OCR_ASYNC_PDF_GUJI_LARGE_PAGE_RANGE_CHUNK_SIZE = 80')
    && ocrIpcSource.includes('function getGujiAsyncPdfPageRangeChunkSize')
    && ocrIpcSource.includes('const pageRangeChunkSize = getGujiAsyncPdfPageRangeChunkSize(routePageCount)')
    && ocrIpcSource.includes('pageRangeChunkSize,')
    && processDocumentOcrBody.includes('asyncPdfRouteRisk = canUsePdfAsync')
    && processDocumentOcrBody.includes('const asyncPdfOcrOptions = asyncPdfRouteRisk?.ocrOptions || ocrOptions')
    && processDocumentOcrBody.includes('ocrOptions: asyncPdfOcrOptions')
    && processDocumentOcrBody.includes('requireFullFileUpload: Boolean(asyncPdfRouteRisk?.requireFullFileUpload)')
    && processDocumentOcrBody.includes('pageRangeChunkSize: asyncPdfRouteRisk?.pageRangeChunkSize')
    && !processDocumentOcrBody.includes('if (asyncPdfRouteRisk && pagesForOcr.length > 0) {\n      markDocumentPreferPageImageOcr(docId, asyncPdfRouteRisk.reason)\n      canUsePdfAsync = false')
    && ocrIpcSource.includes('async function recognizeRiskyPageImageOcrPages')
    && ocrIpcSource.includes('const pageOptions = getRiskyPageImagePageOptions(page, primaryOptions)')
    && ocrIpcSource.includes('const primaryResult = await recognizeSinglePageWithResolvedOptions(page, pageOptions, options.signal)')
    && ocrIpcSource.includes('const retryOptions = hardIssue || underSegmented'),
  'Risky facsimile or vertical-book PDFs should use adaptive Feijiang-compatible original-PDF pageRange chunks without stale page-image route preferences.',
)
assert(
  processDocumentOcrBody.includes('asyncResults = await recognizePdfAsync(pdfPath, (payload) =>')
    && processDocumentOcrBody.includes('ocrOptions,')
    && librarySource.includes('const runOcrInConfiguredBatches = async')
    && ocrSource.includes('optionalPayload'),
  'Document OCR should pass resolved OCR profile options into async PDF OCR jobs for normal PDFs that still use the async route.',
)
assert(
  documentViewSource.includes("const forceFullRerun = doc.ocr_status === 'completed'")
    && documentViewSource.includes("if (targetEngine === 'vision_model') {")
    && documentViewSource.includes('await ensureOcrPageImages(doc, {')
    && !documentViewSource.includes("targetEngine === 'paddle' || targetEngine === 'vision_model'")
    && documentViewSource.includes('forceFullRerun,'),
  'Document detail Paddle OCR should not pre-render full-document page images; page images are only required for local/vision/hybrid OCR.',
)
assert(
  librarySource.includes('const runOcrInConfiguredBatches = async')
    && librarySource.includes("const requiresPageImagesBeforeOcr = engine === 'local_paddle' || engine === 'vision_model' || engine === 'hybrid'")
    && librarySource.includes('let ocrBatch = uniqueDocIds')
    && librarySource.includes('if (requiresPageImagesBeforeOcr) {')
    && (librarySource.includes('const ready = await ensurePdfPageImagesForOcr(docId, messageKey, {')
      || librarySource.includes('const ready = await ensurePdfPageImagesForOcr(docId, OCR_ACTIVITY_MESSAGE_KEY, {'))
    && librarySource.includes("console.warn('[Library] OCR 前补齐 PDF 页图失败', docId, error)")
    && librarySource.includes('successCount = await window.api.batchOcr(ocrBatch, {')
    && librarySource.includes('concurrency: documentConcurrency')
    && !librarySource.includes('const batches = chunkArray(uniqueDocIds, ocrBatchSize)'),
  'Library Paddle OCR should enqueue the whole selection once and process with configured concurrency; page images only for local/vision/hybrid.',
)
assert(
  batchProcessorSource.includes('ocrOptions,')
    && batchProcessorSource.includes('const BATCH_GUJI_ASYNC_PDF_PAGE_RANGE_CHUNK_SIZE = 25')
    && batchProcessorSource.includes('const requireFullFileUpload = false')
    && batchProcessorSource.includes('pageRangeChunkSize,')
    && batchProcessorSource.includes('requireFullFileUpload,'),
  'Background batch OCR should apply the same original-PDF pageRanges chunking for guji vertical async OCR.',
)
assert(
  ocrSource.includes('const PDF_LIB_CHUNK_PLAN_MAX_FILE_SIZE = ASYNC_PDF_MAX_FILE_SIZE')
    && ocrSource.includes('function shouldAvoidPdfLibChunkPlanFallback'),
  'PDF chunk planning should have an explicit size guard for pdf-lib fallback',
)
assert(
  createPdfChunkPlanBody.includes('const fallbackTotalPages = getFallbackPdfPageCount(targetPageNums, fallbackPageCount)')
    && createPdfChunkPlanBody.includes('const hasKnownFallbackPageCount =')
    && createPdfChunkPlanBody.includes('&& hasKnownFallbackPageCount')
    && createPdfChunkPlanBody.includes('forceChunking = false')
    && ocrSource.includes('const ASYNC_PDF_MAX_PAGES_PER_JOB = 100')
    && createPdfChunkPlanBody.includes('fallbackTotalPages <= ASYNC_PDF_MAX_PAGES_PER_JOB')
    && createPdfChunkPlanBody.includes('totalPages <= ASYNC_PDF_MAX_PAGES_PER_JOB')
    && createPdfChunkPlanBody.includes('estimatedPagesPerChunk = Math.min(estimatedPagesPerChunk, ASYNC_PDF_MAX_PAGES_PER_JOB)')
    && ocrSource.includes('cannot be uploaded as one PaddleOCR job after chunking failed')
    && createPdfChunkPlanBody.indexOf('const fallbackTotalPages = getFallbackPdfPageCount(targetPageNums, fallbackPageCount)') < createPdfChunkPlanBody.indexOf('let totalPages = isQpdfPdfChunkingEnabled()'),
  'PDFs must use the official 100-page job boundary, verify unknown total page counts, and never fall back to an oversized whole-file job.',
)
const riskyPageImageHardIssueBody = sliceBetween(
  ocrIpcSource,
  'function getRiskyPageImageHardIssue',
  'function getRiskyPageImageNonTableHardIssue',
  'page-image OCR quality guard',
)
assert(
  recognizePdfAsyncBody.includes("status: 'uploading'")
    && recognizePdfAsyncBody.includes("state: 'uploading'")
    && recognizePdfAsyncBody.indexOf("status: 'uploading'") < recognizePdfAsyncBody.indexOf('await submitAsyncPdfJob('),
  'Async PDF OCR should emit an uploading phase before the fetch upload blocks on the network.',
)
assert(
  ocrIpcSource.includes('const asyncProgressMessage = isUploading && isFullFileUpload')
    && ocrIpcSource.includes('const uploadModeMessage = isFullFileUpload')
    && ocrIpcSource.includes('准备上传 PDF')
    && ocrIpcSource.includes('PDF 已提交，等待处理')
    && ocrIpcSource.includes('OCR 处理中')
    && !ocrIpcSource.includes('不是本地逐页上传')
    && !ocrIpcSource.includes('当前文档并发')
    && !ocrIpcSource.includes('服务端处理中')
    && !ocrIpcSource.includes('正在上传整本 PDF 到飞桨')
    && !ocrIpcSource.includes('逐页图片 OCR')
    && !ocrIpcSource.includes('上传设置')
    && !ocrIpcSource.includes('getOcrImageUploadSettingsText')
    && ocrIpcSource.includes('String(payload.fallbackReason || \'正在重新提交 PDF\')')
    && ocrIpcSource.includes('const waitingResultFileMessage = awaitingResultFile')
    && ocrIpcSource.includes('正在等待结果文件生成')
    && ocrIpcSource.includes('message: fallbackRetryMessage || statusQueryRetryMessage || waitingResultFileMessage || uploadModeMessage || asyncProgressMessage || (isWaitingForServerQueue'),
  'OCR IPC progress should use concise user-facing upload/server messages instead of debug explanations.',
)
assert(
  ocrSource.includes('function shouldRetryWholePdfUploadWithChunking')
    && recognizePdfAsyncBody.includes('let retriedWholePdfUploadWithChunks = false')
    && recognizePdfAsyncBody.includes('shouldRetryWholePdfUploadWithChunking(error, plan)')
    && recognizePdfAsyncBody.includes('createPageRangeRetryPlanFromWholePdf(plan)')
    && recognizePdfAsyncBody.includes('true,\n          Boolean(options?.requireFullFileUpload),\n          options?.pageRangeChunkSize,'),
  'Async PDF OCR should retry with chunking only after a whole-PDF upload is rejected or the server-side whole-PDF job stalls.',
)
assert(
  librarySource.includes("if (info.phase === 'saving') return info.message || '正在保存 OCR 结果'")
    && librarySource.includes('if (info.message) return info.message')
    && librarySource.indexOf('if (info.message) return info.message') < librarySource.indexOf("return `OCR 识别中：${info.completedPages}/${info.totalPages} 页`"),
  'Library OCR progress text should prefer explicit upload/server messages over the generic 0/N page label.',
)
assert(
  ocrSource.includes('const ASYNC_PDF_HEAVY_TARGET_CHUNK_SIZE = 32 * 1024 * 1024')
    && ocrSource.includes('function getPdfTargetChunkSize')
    && createPdfChunkPlanBody.includes('const targetChunkSize = getPdfTargetChunkSize(stats.size, totalPages)')
    && createPdfChunkPlanBody.includes('(totalPages * targetChunkSize)'),
  'Heavy PDFs should use a smaller target chunk size to reduce qpdf chunking and upload stall risk.',
)
assert(
  ocrSource.includes('const QPDF_HEAVY_CHUNK_TIMEOUT_MS = 240 * 1000')
    && ocrSource.includes("function getQpdfChunkTimeoutMs(plan: Pick<PdfChunkPlan, 'sourceSize' | 'totalPages'>)")
    && createPdfChunkFromPlanBody.includes('createQpdfPageSelectionChunk(plan.sourcePath, chunkPath, sourcePageIndexes, getQpdfChunkTimeoutMs(plan), signal)'),
  'Heavy PDFs should allow a longer qpdf chunk timeout without changing the normal timeout.',
)
assert(
  createPdfChunkPlanBody.includes('const largePdfWithoutQpdf = !qpdfEnabled && shouldAvoidPdfLibChunkPlanFallback(stats.size)'),
  'PDF chunk planning should detect large PDFs when qpdf page counting is unavailable',
)
assert(
  createPdfChunkPlanBody.includes('if (!qpdfEnabled && !largePdfWithoutQpdf)')
    && createPdfChunkPlanBody.includes('if (largePdfWithoutQpdf)'),
  'Large PDFs without qpdf should not be loaded through pdf-lib before falling back',
)
assert(
  ocrSource.includes('function shouldAvoidPdfLibChunkCopyFallback'),
  'PDF chunk creation should have an explicit size guard for pdf-lib copy fallback',
)
assert(
  createPdfChunkFromPlanBody.includes('if (shouldAvoidPdfLibChunkCopyFallback(plan))')
    && createPdfChunkFromPlanBody.includes('skipped pdf-lib full-file load'),
  'Large PDFs should not fall back to pdf-lib chunk copying when qpdf chunking fails',
)
assert(
  prepareImageForOcrUploadBody.includes('const originalBytes = (await stat(filePath)).size'),
  'OCR image upload preparation should compare compressed bytes with file size instead of eagerly reading the original image',
)
assert(
  !prepareImageForOcrUploadBody.includes('const originalBuffer = await readFile(filePath)'),
  'OCR image upload preparation should not eagerly read the original image before attempting compression',
)
assert(
  prepareImageForOcrUploadBody.includes('compressed.length > 0 && (didResize || compressed.length < originalBytes)'),
  'OCR image upload preparation should keep the smaller upload payload decision',
)
assert(
  prepareImageForOcrUploadBody.includes('buffer: await readFile(filePath)'),
  'OCR image upload preparation should still fall back to the original image when compression is not smaller',
)
assert(
  prepareImageForOcrUploadBody.includes('width: resizedSize.width')
    && prepareImageForOcrUploadBody.includes('originalWidth: size.width')
    && prepareImageForOcrUploadBody.includes('resized: didResize'),
  'OCR image upload preparation should return uploaded-image dimensions so OCR coordinates can be rescaled to the page image.',
)
assert(
  ocrSource.includes('function scaleOcrResultToOriginalImage')
    && ocrSource.includes('ocr_coordinate_rescaled_to_source: true'),
  'OCR post-processing should rescale coordinates from resized upload images back to the source page image.',
)
assert(
  ocrSource.includes('tightenTextCoordinatesToLocalInk?: boolean')
    && ocrSource.includes('preserveServiceCoordinates?: boolean')
    && ocrSource.includes('alignServiceCoordinatesToLocalImage?: boolean')
    && ocrSource.includes('function alignServiceCoordinatesToLocalImage')
    && ocrSource.includes("service_coordinate_size_source: 'local_page_image'")
    && ocrSource.includes('service_coordinates_aligned_to_local_image')
    && ocrSource.includes('!preserveServiceCoordinates && runtimeOptions.tightenTextCoordinatesToLocalInk')
    && postProcessPdfOcrResultsBatchedBody.includes('preserveServiceCoordinates: true')
    && batchPostProcessPdfResultsBatchedBody.includes('preserveServiceCoordinates: true')
    && postProcessPdfOcrResultsBatchedBody.includes('serviceCoordinateFallbackSize: getPageImageSize(item.page.image_path)')
    && batchPostProcessPdfResultsBatchedBody.includes('serviceCoordinateFallbackSize: getPageImageSize(item.page.image_path)')
    && !postProcessPdfOcrResultsBatchedBody.includes('tightenTextCoordinatesToLocalInk: true')
    && !batchPostProcessPdfResultsBatchedBody.includes('tightenTextCoordinatesToLocalInk: true'),
  'Async PDF OCR should align preserved service coordinates onto the local page-image basis without enabling the page-image OCR tightening flag.',
)
assert(
  ocrSource.includes('const uploadImage = await prepareImageForOcrUpload(page.image_path)')
    && ocrSource.includes('postProcessRecognizedPageResult(initialResult, page.image_path, resolvedOptions, {')
    && ocrSource.includes('uploadImage,'),
  'Batch page-image OCR should pass upload image metadata into OCR post-processing.',
)
assert(
  ocrIpcSource.includes('const uploadImage = await prepareImageForOcrUpload(recognitionImagePath)')
    && ocrIpcSource.includes('postProcessRecognizedPageResult(initialResult, recognitionImagePath, resolvedOptions, { signal, uploadImage })')
    && ocrIpcSource.includes('mapClockwiseOcrResultToSourcePage(processed, sourceSize.width, sourceSize.height)'),
  'Single-page rerun OCR should preserve upload coordinate metadata and map manually rotated OCR coordinates back to the source page.',
)
assert(
  !riskyPageImageHardIssueBody.includes('getLikelyAsyncPdfTableMisclassification'),
  'Actual page-image OCR must not reject genuine tables using an async-PDF table-misclassification heuristic.',
)
assert(
  ocrIpcSource.includes('const HEAVY_PDF_DOC_SIZE_BYTES = 200 * 1024 * 1024')
    && ocrIpcSource.includes('const HEAVY_PDF_DOC_PAGE_COUNT = 1000')
    && ocrSource.includes("'ocr_heavy_pdf_document_concurrency'")
    && ocrIpcSource.includes('function isHeavyPdfOcrDocument'),
  'OCR IPC should identify very large PDF documents before scheduling batch OCR work',
)
assert(
  ocrIpcSource.includes('const heavyPdfDocIds = new Set<string>()')
    && ocrIpcSource.includes('heavyPdfOcrDocumentWindow.run(getOcrHeavyPdfDocumentConcurrency(), runInTotalWindow)')
    && ocrIpcSource.includes('globalOcrDocumentWindow.runForDocument(')
    && ocrIpcSource.includes('documentConcurrency,')
    && ocrIpcSource.includes('runBoundedDocumentWorkers')
    && ocrIpcSource.includes('isHeavyPdfOcrDocument')
    && !ocrIpcSource.includes('if (Number(doc.page_count || 0) >= 180) heavyPdfDocIds.add(docId)'),
  'Heavy PDFs should use a configurable sub-window without shrinking the total OCR document window.',
)
assert(
  recognizePdfAsyncBody.includes('let chunkCompleteQueue = Promise.resolve()')
    && recognizePdfAsyncBody.includes('const runChunkCompleteCallbackSerially = async')
    && recognizePdfAsyncBody.includes('chunkCompleteQueue = next.then(() => undefined, () => undefined)'),
  'Async PDF chunk completion callbacks should be serialized to avoid concurrent database writes',
)
assert(
  recognizePdfAsyncBody.includes('const plannedPageCount = Math.min(')
    && recognizePdfAsyncBody.indexOf("status: 'preparing'") < recognizePdfAsyncBody.indexOf('chunk = await createPdfChunkFromPlan(plan, nextTargetCursor, chunkIndex, signal)'),
  'Async PDF OCR should emit chunk preparation progress before qpdf starts creating the temporary chunk.',
)
assert(
  ocrSource.includes('collectChunkResults?: boolean')
    && recognizePdfAsyncBody.includes('const collectChunkResults = options?.collectChunkResults !== false')
    && recognizePdfAsyncBody.includes('if (collectChunkResults) {')
    && recognizePdfAsyncBody.includes('chunkResults[chunkIndex] = normalizedChunkResults')
    && recognizePdfAsyncBody.includes('return collectChunkResults ? chunkResults.flat() : []'),
  'Async PDF recognition should allow streaming callers to skip retaining every chunk result after onChunkComplete saves it',
)
assert(
  recognizePdfAsyncBody.includes('await runChunkCompleteCallbackSerially({')
    && !recognizePdfAsyncBody.includes('await options?.onChunkComplete?.({'),
  'Async PDF chunk processing should use the serialized completion callback wrapper',
)
assert(
  recognizePdfAsyncBody.includes('const workerCount = getAsyncPdfWorkerCount(plan, options?.maxWorkers)')
    && recognizePdfAsyncBody.includes('Promise.all(Array.from({ length: workerCount }, () => worker()))')
    && recognizePdfAsyncBody.includes('chunkFailures.push(error)')
    && recognizePdfAsyncBody.includes('if (chunkFailures.length > 0) throw chunkFailures[0]')
    && !recognizePdfAsyncBody.includes('if (workerFailure !== null) return'),
  'Async PDF upload workers should keep processing later chunks after one fails, then wait for all workers before starting recovery.',
)
assert(
  ocrSource.includes('const MAX_ASYNC_OCR_RESULT_ATTEMPTS = 3')
    && ocrSource.includes("const ASYNC_PDF_INCOMPLETE_CHUNK_PREFIX = '[async_pdf_incomplete_chunk]'")
    && ocrSource.includes('const ASYNC_PDF_RELIABILITY_MODE_COOLDOWN_MS = 10 * 60 * 1000')
    && ocrSource.includes('function activateAsyncPdfReliabilityMode')
    && ocrSource.includes('function isRecoverableAsyncJobError')
    && recognizePdfAsyncBody.includes('normalizedChunkResults = await asyncPdfJobLimit(async () => {')
    && recognizePdfAsyncBody.includes('const switchedToReliabilityMode = activateAsyncPdfReliabilityMode()')
    && recognizePdfAsyncBody.includes('已临时切换稳健模式并串行重试当前分片')
    && recognizePdfAsyncBody.includes('当前分片与服务端暂时失联')
    && recognizePdfAsyncBody.includes('continue')
    && recognizePdfAsyncBody.includes('missingResultOffsets')
    && recognizePdfAsyncBody.includes('resultAttempt >= MAX_ASYNC_OCR_RESULT_ATTEMPTS')
    && recognizePdfAsyncBody.indexOf('missingResultOffsets.length === 0')
      < recognizePdfAsyncBody.indexOf('await runChunkCompleteCallbackSerially({'),
  'Incomplete async PDF chunks should switch the shared provider gate to serial reliability mode before resubmission and before completion callbacks can persist missing pages.',
)
assert(
  ocrSource.includes('ASYNC_POLL_MIN_INTERVAL_MS')
    && ocrSource.includes('ASYNC_POLL_BASE_INTERVAL_MS')
    && ocrSource.includes('ASYNC_POLL_MAX_INTERVAL_MS')
    && ocrSource.includes('function getAsyncPollDelayMs')
    && ocrSource.includes('let pollCount = 0')
    && ocrSource.includes('pollCount += 1')
    && ocrSource.includes('await sleep(getAsyncPollDelayMs({'),
  'Async PDF status polling should adaptively poll faster near submission/completion instead of always waiting a fixed interval.',
)
assert(
  ocrSource.includes('const ASYNC_STATUS_QUERY_TIMEOUT_MS = 30 * 1000')
    && queryAsyncOcrJobBody.includes('ASYNC_STATUS_QUERY_TIMEOUT_MS')
    && !queryAsyncOcrJobBody.includes('getOcrUploadTimeoutMs()'),
  'Async PDF status queries should use a short dedicated timeout instead of the long upload timeout.',
)
assert(
  waitForAsyncOcrResultBody.includes('try {')
    && waitForAsyncOcrResultBody.includes('statusPayload = await queryAsyncOcrJob(jobId, lease, signal)')
    && waitForAsyncOcrResultBody.includes('retryingStatusQuery: true')
    && waitForAsyncOcrResultBody.includes('statusQueryError: failure.message')
    && ocrSource.includes('const ASYNC_STATUS_QUERY_STALLED_TIMEOUT_MS = 90 * 1000')
    && waitForAsyncOcrResultBody.includes('waitingMs > ASYNC_STATUS_QUERY_STALLED_TIMEOUT_MS')
    && waitForAsyncOcrResultBody.includes('await sleep(getAsyncPollDelayMs({'),
  'Async PDF polling should retry transient status-query failures, then automatically resubmit only the affected chunk after a bounded outage.',
)
assert(
  ocrSource.includes("const ASYNC_JOB_STALLED_PREFIX = '[async_job_stalled]'")
    && ocrSource.includes('const ASYNC_JOB_STALLED_AFTER_PROGRESS_TIMEOUT_MS = 3 * 60 * 1000')
    && ocrSource.includes('const ASYNC_PDF_STALLED_PAGE_RANGE_CHUNK_SIZE = 10')
    && waitForAsyncOcrResultBody.includes('completedPages > 0 ? ASYNC_JOB_STALLED_AFTER_PROGRESS_TIMEOUT_MS : ASYNC_JOB_STALLED_TIMEOUT_MS')
    && waitForAsyncOcrResultBody.includes('ASYNC_JOB_STALLED_PREFIX')
    && ocrSource.includes('function isAsyncJobStalledError')
    && ocrSource.includes('function createPageRangeRetryPlanFromWholePdf')
    && recognizePdfAsyncBody.includes('const stalledWholePdfJob = isAsyncJobStalledError(error)')
    && recognizePdfAsyncBody.includes('createPageRangeRetryPlanFromWholePdf(plan)')
    && recognizePdfAsyncBody.includes('整本 PDF 处理进度停住，正在改用原 PDF 分段提交'),
  'Async PDF OCR should recover from whole-PDF jobs stuck at a partial page count by retrying original-PDF pageRanges chunks.',
)
assert(
  ocrIpcSource.includes('function formatDurationMs')
    && ocrIpcSource.includes('const statusQueryRetryMessage = payload.retryingStatusQuery')
    && ocrIpcSource.includes('正在重新查询处理进度')
    && ocrIpcSource.includes("phase: payload.retryingStatusQuery || isAwaitingAsyncResult")
    && ocrIpcSource.includes('message: fallbackRetryMessage || statusQueryRetryMessage || waitingResultFileMessage || uploadModeMessage || asyncProgressMessage || (isWaitingForServerQueue'),
  'OCR IPC progress should surface status-query retries with elapsed time instead of leaving documents at a silent 0% wait.',
)
assert(
  ocrSource.includes('ASYNC_RESULT_PARSE_YIELD_LINE_INTERVAL')
    && fetchAsyncOcrJsonLinesBody.includes('await yieldToEventLoop()')
    && fetchAsyncOcrJsonLinesBody.includes('throwIfAborted(signal)')
    && fetchAsyncOcrJsonLinesBody.includes('response.body?.getReader()')
    && fetchAsyncOcrJsonLinesBody.includes('new TextDecoder()')
    && ocrSource.includes('function readAsyncResultChunkWithTimeout')
    && fetchAsyncOcrJsonLinesBody.includes('await readAsyncResultChunkWithTimeout(reader, signal)')
    && fetchAsyncOcrJsonLinesBody.includes('buffer.search(/\\r?\\n/)')
    && fetchAsyncOcrJsonLinesBody.includes('collectAsyncOcrJsonLine(line, pagePayloads')
    && fetchAsyncOcrJsonLinesBody.includes('parseAsyncOcrResultPayloadText(await response.text())')
    && fetchAsyncOcrJsonLinesBody.includes('parseAsyncOcrResultPayloadText(fallbackContent)'),
  'Async PDF JSONL result parsing should stream response.body incrementally, remain cancelable, and preserve whole-JSON fallback',
)
assert(
  !fetchAsyncOcrJsonLinesBody.includes('const content = await response.text()')
    && !fetchAsyncOcrJsonLinesBody.includes('const lines = content.split'),
  'Async PDF result parsing should not eagerly read and split the whole result file in the streaming path',
)
assert(
  ocrSource.includes('ASYNC_RESULT_NORMALIZE_CHUNK_SIZE')
    && normalizeAsyncPdfChunkResultsBody.includes('for (let index = 0; index < pagePayloads.length; index += ASYNC_RESULT_NORMALIZE_CHUNK_SIZE)')
    && normalizeAsyncPdfChunkResultsBody.includes('normalizePageResult(payload)')
    && normalizeAsyncPdfChunkResultsBody.includes('await yieldToEventLoop()')
    && normalizeAsyncPdfChunkResultsBody.includes('throwIfAborted(signal)'),
  'Async PDF result normalization should process large result sets in cancelable event-loop friendly chunks',
)
assert(
  !normalizeAsyncPdfChunkResultsBody.includes('pagePayloads.map((payload) => normalizePageResult(payload))'),
  'Async PDF result normalization should not synchronously map every returned page payload at once',
)
assert(
  recognizePdfAsyncBody.includes('return normalizeAsyncPdfChunkResults(pagePayloads, chunk, signal)'),
  'Async PDF chunk processing should await cancelable chunked result normalization',
)

console.log('OCR PDF upload streaming regression passed.')
