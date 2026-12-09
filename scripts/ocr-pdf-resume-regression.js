const assert = require('assert')
const { mkdtempSync, rmSync, writeFileSync } = require('fs')
const { join } = require('path')
const { build } = require('esbuild')
const { PDFDocument } = require('pdf-lib')

const tempRoot = mkdtempSync(join(__dirname, '.tmp-ocr-pdf-resume-'))
const bundlePath = join(tempRoot, 'ocr-pdf-resume-bundle.cjs')
const entryPath = join(tempRoot, 'ocr-pdf-resume-entry.js')
const databaseStubPath = join(tempRoot, 'database-stub.js')
const settingsSecurityStubPath = join(tempRoot, 'settings-security-stub.js')

writeFileSync(databaseStubPath, `
  const receipts = new Map()
  const usageReceipts = new Set()
  const settings = new Map([
    ['paddleocr_api_key', 'test-token'],
    ['paddleocr_token_pool', JSON.stringify({
      version: 1,
      primaryLabel: 'Account 1',
      primaryEnabled: true,
      entries: [{
        id: '11111111-1111-1111-1111-111111111111',
        label: 'Account 2',
        enabled: true,
      }],
    })],
    ['ocr_async_model', 'PaddleOCR-VL-1.5'],
    ['ocr_async_pdf_chunk_concurrency', '1'],
    ['ocr_upload_timeout_seconds', '10'],
  ])

  exports.queryOne = function queryOne(sql, params) {
    const text = String(sql || '')
    if (text.includes('FROM paddle_ocr_usage_receipts')) {
      return usageReceipts.has(JSON.stringify(params)) ? { counted: true } : undefined
    }
    const key = Array.isArray(params) && params.length > 0
      ? String(params[0])
      : Array.from(settings.keys()).find((item) => text.includes(item))
    if (key === 'ocr_async_pdf_chunk_concurrency' && process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY) {
      return { value: process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY }
    }
    return key && settings.has(key) ? { value: settings.get(key) } : null
  }
  exports.usageWrites = []
  exports.run = (sql, params) => {
    if (sql.startsWith('INSERT INTO paddle_ocr_usage_receipts ')) usageReceipts.add(JSON.stringify(params.slice(0, 2)))
    if (sql.startsWith('INSERT INTO paddle_ocr_daily_usage ')) exports.usageWrites.push(params)
    return { changes: 1 }
  }
  exports.transactionAsync = async (work) => work()
  exports.queryAll = (sql, params) => {
    if (!sql.includes('FROM paddle_ocr_pdf_jobs')) return []
    const [docId, inputKey, cutoff] = params
    return [...receipts.values()].filter((row) => row.docId === docId && row.inputKey === inputKey && row.acceptedAt >= cutoff)
  }
  exports.runAsync = async (sql, params) => {
    if (sql.startsWith('INSERT OR IGNORE INTO paddle_ocr_pdf_jobs ')) {
      const [docId, inputKey, token_key, job_id, chunk_json, acceptedAt] = params
      receipts.set(JSON.stringify(params.slice(0, 4)), { docId, inputKey, token_key, job_id, chunk_json, acceptedAt })
    } else if (sql.startsWith('DELETE FROM paddle_ocr_pdf_jobs ')) {
      receipts.delete(JSON.stringify(params))
    }
  }
  exports.resetUsageReceipts = () => usageReceipts.clear()
  exports.getDataDir = () => ${JSON.stringify(tempRoot)}
`)

writeFileSync(settingsSecurityStubPath, `
  exports.readProtectedSetting = (key) => key === 'paddleocr_api_key'
    ? 'test-token'
    : key === 'paddleocr_token:11111111-1111-1111-1111-111111111111' && process.env.GUJISMART_TEST_SINGLE_OCR_TOKEN !== '1'
    ? 'backup-token'
    : ''
  exports.getCredentialPublicState = () => ({ configured: true, version: 1, state: 'available', last4: 'oken' })
  exports.writeProtectedSetting = () => ({ configured: true, version: 1, state: 'available', last4: 'oken' })
  exports.revokeProtectedSetting = () => true
`)

writeFileSync(entryPath, `
  const ocr = require(${JSON.stringify(join(__dirname, '..', 'src', 'main', 'ocr.ts'))})
  const progress = require(${JSON.stringify(join(__dirname, '..', 'src', 'main', 'paddle-pdf-progress.ts'))})
  const { usageWrites, resetUsageReceipts } = require(${JSON.stringify(databaseStubPath)})
  module.exports = { ocr, usageWrites, progress, resetUsageReceipts }
`)

async function buildBundle() {
  await build({
    entryPoints: [entryPath],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: bundlePath,
    external: ['better-sqlite3', 'pdf-lib', '@napi-rs/canvas'],
    alias: {
      electron: join(__dirname, 'stubs', 'electron.js'),
    },
    plugins: [{
      name: 'stub-database',
      setup(build) {
        build.onResolve({ filter: /^\.\/database$/ }, (args) => {
          const importer = args.importer.replace(/\\/g, '/')
          if (['ocr.ts', 'paddle-ocr-token-pool.ts', 'paddle-ocr-pdf-jobs.ts'].some((name) => importer.endsWith('/src/main/' + name))) {
            return { path: databaseStubPath }
          }
          return null
        })
        build.onResolve({ filter: /^\.\/settings-security$/ }, (args) => {
          if (args.importer.replace(/\\/g, '/').endsWith('/src/main/paddle-ocr-token-pool.ts')) {
            return { path: settingsSecurityStubPath }
          }
          return null
        })
      },
    }],
    logLevel: 'silent',
  })
}

async function createTestPdf(filePath, pageCount = 5) {
  const pdf = await PDFDocument.create()
  for (let pageNum = 1; pageNum <= pageCount; pageNum += 1) {
    pdf.addPage([200 + pageNum, 300 + pageNum])
  }
  writeFileSync(filePath, Buffer.from(await pdf.save()))
}

async function readUploadedPdf(body) {
  assert.ok(body && typeof body.get === 'function', 'expected FormData upload body')
  const file = body.get('file')
  assert.ok(file && typeof file.arrayBuffer === 'function', 'expected uploaded PDF file')
  const pdf = await PDFDocument.load(Buffer.from(await file.arrayBuffer()))
  return {
    name: file.name,
    pageCount: pdf.getPageCount(),
    sizes: pdf.getPages().map((page) => ({
      width: page.getWidth(),
      height: page.getHeight(),
    })),
  }
}

function installMockAsyncFetch() {
  const uploads = []
  let jobIndex = 0

  global.fetch = async (input, init = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET').toUpperCase()

    if (method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      const upload = await readUploadedPdf(init.body)
      const jobId = `job-${jobIndex}`
      jobIndex += 1
      uploads.push({ jobId, ...upload })
      return new Response(JSON.stringify({ data: { jobId } }), { status: 200 })
    }

    if (method === 'GET' && url.includes('/api/v2/ocr/jobs/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown job id ${jobId}`)
      return new Response(JSON.stringify({
        data: {
          status: 'completed',
          completedPages: upload.pageCount,
          totalPages: upload.pageCount,
          jsonUrl: `mock://result/${jobId}`,
        },
      }), { status: 200 })
    }

    if (method === 'GET' && url.startsWith('mock://result/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown result job id ${jobId}`)
      return new Response(JSON.stringify({
        layoutParsingResults: Array.from({ length: upload.pageCount }, (_, index) => ({
          markdown: `page ${index + 1}`,
        })),
      }), { status: 200 })
    }

    throw new Error(`unexpected fetch: ${method} ${url}`)
  }

  return uploads
}

function installIncompleteChunkFetch() {
  const uploads = []
  let jobIndex = 0

  global.fetch = async (input, init = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET').toUpperCase()

    if (method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      const upload = await readUploadedPdf(init.body)
      const jobId = `incomplete-job-${jobIndex}`
      jobIndex += 1
      uploads.push({ jobId, ...upload })
      return new Response(JSON.stringify({ data: { jobId } }), { status: 200 })
    }

    if (method === 'GET' && url.includes('/api/v2/ocr/jobs/incomplete-job-')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown incomplete job id ${jobId}`)
      return new Response(JSON.stringify({
        data: {
          status: 'completed',
          completedPages: upload.pageCount,
          totalPages: upload.pageCount,
          jsonUrl: `mock://incomplete-result/${jobId}`,
        },
      }), { status: 200 })
    }

    if (method === 'GET' && url.startsWith('mock://incomplete-result/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown incomplete result job id ${jobId}`)
      const resultCount = jobId === 'incomplete-job-0'
        ? Math.max(0, upload.pageCount - 1)
        : upload.pageCount
      return new Response(JSON.stringify({
        layoutParsingResults: Array.from({ length: resultCount }, (_, index) => ({
          markdown: `recovered page ${index + 1}`,
        })),
      }), { status: 200 })
    }

    throw new Error(`unexpected incomplete fetch: ${method} ${url}`)
  }

  return uploads
}

function installPersistentMiddleChunkFailureFetch() {
  const uploads = []
  let jobIndex = 0

  global.fetch = async (input, init = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET').toUpperCase()

    if (method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      const upload = await readUploadedPdf(init.body)
      const jobId = `middle-failure-job-${jobIndex}`
      jobIndex += 1
      uploads.push({ jobId, ...upload })
      return new Response(JSON.stringify({ data: { jobId } }), { status: 200 })
    }

    if (method === 'GET' && url.includes('/api/v2/ocr/jobs/middle-failure-job-')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown middle failure job id ${jobId}`)
      return new Response(JSON.stringify({
        data: {
          status: 'completed',
          completedPages: upload.pageCount,
          totalPages: upload.pageCount,
          jsonUrl: `mock://middle-failure-result/${jobId}`,
        },
      }), { status: 200 })
    }

    if (method === 'GET' && url.startsWith('mock://middle-failure-result/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown middle failure result job id ${jobId}`)
      const isMiddleChunk = upload.sizes[0]?.width === 301
      const resultCount = isMiddleChunk ? Math.max(0, upload.pageCount - 1) : upload.pageCount
      return new Response(JSON.stringify({
        layoutParsingResults: Array.from({ length: resultCount }, (_, index) => ({
          markdown: `chunk page ${index + 1}`,
        })),
      }), { status: 200 })
    }

    throw new Error(`unexpected middle failure fetch: ${method} ${url}`)
  }

  return uploads
}

function installTokenFailoverFetch() {
  const uploads = []
  const submissionTokens = []
  let jobIndex = 0

  global.fetch = async (input, init = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET').toUpperCase()

    if (method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      const token = String(new Headers(init.headers).get('authorization') || '').replace(/^Bearer\s+/i, '')
      submissionTokens.push(token)
      const upload = await readUploadedPdf(init.body)
      if (token === 'test-token') {
        return Response.json({ error_code: 12001, error_msg: 'daily page quota exceeded' }, { status: 403 })
      }
      const jobId = `failover-job-${jobIndex}`
      jobIndex += 1
      uploads.push({ jobId, token, ...upload })
      return new Response(JSON.stringify({ data: { jobId } }), { status: 200 })
    }

    if (method === 'GET' && url.includes('/api/v2/ocr/jobs/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown failover job id ${jobId}`)
      return new Response(JSON.stringify({
        data: {
          status: 'completed',
          completedPages: upload.pageCount,
          totalPages: upload.pageCount,
          jsonUrl: `mock://failover-result/${jobId}`,
        },
      }), { status: 200 })
    }

    if (method === 'GET' && url.startsWith('mock://failover-result/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown failover result job id ${jobId}`)
      return new Response(JSON.stringify({
        layoutParsingResults: Array.from({ length: upload.pageCount }, (_, index) => ({
          markdown: `chunk page ${index + 1}`,
        })),
      }), { status: 200 })
    }

    throw new Error(`unexpected failover fetch: ${method} ${url}`)
  }

  return { uploads, submissionTokens }
}

function installRegressingProgressFetch() {
  const uploads = []
  let jobIndex = 0
  let pollCount = 0

  global.fetch = async (input, init = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET').toUpperCase()

    if (method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      const upload = await readUploadedPdf(init.body)
      const jobId = `job-${jobIndex}`
      jobIndex += 1
      uploads.push({ jobId, ...upload })
      return new Response(JSON.stringify({ data: { jobId } }), { status: 200 })
    }

    if (method === 'GET' && url.includes('/api/v2/ocr/jobs/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown job id ${jobId}`)
      pollCount += 1
      const completedPages = pollCount === 1 ? 4 : pollCount === 2 ? 2 : upload.pageCount
      return new Response(JSON.stringify({
        data: {
          status: pollCount >= 3 ? 'completed' : 'processing',
          completedPages,
          totalPages: upload.pageCount,
          jsonUrl: pollCount >= 3 ? `mock://result/${jobId}` : undefined,
        },
      }), { status: 200 })
    }

    if (method === 'GET' && url.startsWith('mock://result/')) {
      const jobId = url.slice(url.lastIndexOf('/') + 1)
      const upload = uploads.find((item) => item.jobId === jobId)
      assert.ok(upload, `unknown result job id ${jobId}`)
      return new Response(JSON.stringify({
        layoutParsingResults: Array.from({ length: upload.pageCount }, (_, index) => ({
          markdown: `page ${index + 1}`,
        })),
      }), { status: 200 })
    }

    throw new Error(`unexpected fetch: ${method} ${url}`)
  }
}

function installStalledProgressFetch() {
  let uploaded = 0

  global.fetch = async (input, init = {}) => {
    const url = String(input)
    const method = String(init.method || 'GET').toUpperCase()

    if (method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      await readUploadedPdf(init.body)
      uploaded += 1
      return new Response(JSON.stringify({ data: { jobId: 'job-stalled' } }), { status: 200 })
    }

    if (method === 'GET' && url.includes('/api/v2/ocr/jobs/job-stalled')) {
      assert.ok(uploaded, 'expected upload before polling')
      return new Response(JSON.stringify({
        data: {
          status: 'processing',
          completedPages: 0,
          totalPages: 1,
          progress: 0,
        },
      }), { status: 200 })
    }

    throw new Error(`unexpected fetch: ${method} ${url}`)
  }
  return { get uploads() { return uploaded } }
}

async function withFastPollTimers(fn) {
  const originalDateNow = Date.now
  const originalSetTimeout = global.setTimeout
  let fakeNow = originalDateNow()
  Date.now = () => fakeNow
  global.setTimeout = (callback, ms, ...args) => {
    if (ms === 5000) {
      fakeNow += 11 * 60 * 1000
      return originalSetTimeout(callback, 0, ...args)
    }
    return originalSetTimeout(callback, ms, ...args)
  }

  try {
    return await fn()
  } finally {
    Date.now = originalDateNow
    global.setTimeout = originalSetTimeout
  }
}

async function runResumeScenario(ocr, pdfPath, usageWrites) {
  const initialWriteCount = usageWrites.length
  const uploads = installMockAsyncFetch()
  const progressEvents = []

  const chunks = []
  const results = await ocr.recognizePdfAsync(pdfPath, (payload) => {
    progressEvents.push(payload)
  }, {
    model: 'PaddleOCR-VL-1.6',
    targetPageNums: [3, 5],
    onChunkComplete: (chunk) => {
      chunks.push({
        pageCount: chunk.pageCount,
        totalPages: chunk.totalPages,
        sourcePageIndexes: chunk.sourcePageIndexes,
        resultCount: chunk.results.length,
      })
    },
  })

  assert.strictEqual(results.length, 2)
  assert.deepStrictEqual(results.map((result) => result && result.markdown), ['page 3', 'page 5'])
  assert.deepStrictEqual(usageWrites.slice(initialWriteCount).map(([, , , pages]) => pages), [5],
    'usage must include every page returned by the server when it ignores the requested ranges')
  assert.strictEqual(uploads.length, 1)
  assert.strictEqual(uploads[0].pageCount, 5)
  assert.deepStrictEqual(uploads[0].sizes, [
    { width: 201, height: 301 },
    { width: 202, height: 302 },
    { width: 203, height: 303 },
    { width: 204, height: 304 },
    { width: 205, height: 305 },
  ])
  assert.deepStrictEqual(chunks, [{
    pageCount: 2,
    totalPages: 5,
    sourcePageIndexes: [2, 4],
    resultCount: 2,
  }])
  assert.ok(progressEvents.some((payload) => payload.chunkStartPage === 3 && payload.chunkEndPage === 5))
  assert.ok(progressEvents.some((payload) => payload.fullFileUpload === true && payload.uploadPageCount === 2))
  assert.ok(!progressEvents.some((payload) => payload.fallbackWholePdf === true))
}

async function runSubmissionSlotScenario(ocr, pdfPath, progress) {
  const previousConcurrency = process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY
  process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY = '2'
  installMockAsyncFetch()
  const mockFetch = global.fetch
  const submissionTokens = []
  let releaseFirstUpload
  let markParallelUpload
  const firstUpload = new Promise((resolve) => { releaseFirstUpload = resolve })
  const parallelUpload = new Promise((resolve) => { markParallelUpload = resolve })
  global.fetch = async (url, request = {}) => {
    if (request.method === 'POST') {
      submissionTokens.push(new Headers(request.headers).get('authorization'))
      if (submissionTokens.length === 1) await firstUpload
      else markParallelUpload()
    }
    return mockFetch(url, request)
  }
  const status = progress.createPaddlePdfProgress(2)
  let observedUploadWait
  const waiting = new Promise((resolve) => { observedUploadWait = resolve })
  const events = []
  const task = ocr.recognizePdfAsync(pdfPath, (event) => {
    events.push(event)
    status.update(event)
    if (event.chunkIndex === 2 && event.pdfStage === 'waiting_upload_slot') observedUploadWait()
  }, { targetPageNums: [1, 2], pageRangeChunkSize: 1, fallbackPageCount: 5 })
  let deadline
  try {
    await Promise.race([
      waiting,
      task.then(() => { throw new Error('PDF finished before observing the second upload wait') }),
      new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('Upload wait was not reported')), 3000) }),
    ])
    const message = status.describe(Date.now() + 15_000).message
    assert.ok(message.includes('等待上传通道'))
    assert.ok(/\d+ 秒/.test(message))
    await Promise.race([
      parallelUpload,
      task.then(() => { throw new Error('PDF finished before the second upload started') }),
      new Promise((_, reject) => { setTimeout(() => reject(new Error('Second Token upload did not overlap the first')), 4000).unref() }),
    ])
    assert.strictEqual(new Set(submissionTokens).size, 2, 'the two overlapping uploads must use different Tokens')
    releaseFirstUpload()
    assert.strictEqual((await task).length, 2)
    assert.ok(events.some(({ chunkIndex, pdfStage }) => chunkIndex === 2 && pdfStage === 'submitted'))
    assert.strictEqual(progress.getPaddlePdfProviderStage({ status: 'waiting' }), 'queued')
    assert.strictEqual(progress.getPaddlePdfProviderStage({ status: 'running', awaitingResultFile: true }), 'waiting_result')
  } finally {
    clearTimeout(deadline)
    releaseFirstUpload()
    await task.catch(() => {})
    if (previousConcurrency === undefined) delete process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY
    else process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY = previousConcurrency
  }
}

async function runQueueBusyFairnessScenario(ocr, pdfPath) {
  const previousConcurrency = process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY
  process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY = '1'
  process.env.GUJISMART_TEST_SINGLE_OCR_TOKEN = '1'
  const uploads = installMockAsyncFetch()
  const mockFetch = global.fetch
  const sendOrder = []
  let rejectFirstAttempt = true
  let reportRejection
  let reportSecondAcceptance
  let releaseSecondJob
  const rejected = new Promise((resolve) => { reportRejection = resolve })
  const secondAccepted = new Promise((resolve) => { reportSecondAcceptance = resolve })
  const secondJob = new Promise((resolve) => { releaseSecondJob = resolve })
  const controller = new AbortController()
  global.fetch = async (url, request = {}) => {
    if (request.method === 'POST') {
      const requestedPage = request.body.get('pageRanges')
      sendOrder.push(requestedPage)
      if (requestedPage === '1' && rejectFirstAttempt) {
        rejectFirstAttempt = false
        return Response.json({ error_code: 10010, error_msg: '任务提交队列已满' }, { status: 400 })
      }
    }
    if (String(url).endsWith('/api/v2/ocr/jobs/job-0')) await secondJob
    return mockFetch(url, request)
  }
  const options = { fallbackPageCount: 5, signal: controller.signal }
  const first = ocr.recognizePdfAsync(pdfPath, (event) => {
    if (event.pdfStage === 'retrying_upload' && event.retryAt) reportRejection(event)
  }, { ...options, targetPageNums: [1] })
  const tasks = [first]
  const deadlines = []
  function withDeadline(promise, label, ms) {
    return Promise.race([
      promise,
      new Promise((_, reject) => { deadlines.push(setTimeout(() => reject(new Error(label)), ms)) }),
    ])
  }
  try {
    const event = await withDeadline(rejected, 'Did not receive the provider rejection', 4000)
    assert.ok(event.errorMessage.includes('尚未受理'))
    assert.strictEqual(uploads.length, 0, 'A rejected submission must not create an accepted job')
    const secondEvents = []
    const second = ocr.recognizePdfAsync(pdfPath, (item) => {
      secondEvents.push(item)
      if (item.pdfStage === 'submitted') reportSecondAcceptance()
    }, { ...options, targetPageNums: [2] })
    tasks.push(second)
    await withDeadline(secondAccepted, 'The second document never acquired the released slot', 9000)
    assert.ok(secondEvents.some((item) => String(item.errorMessage).includes('暂缓提交')))
    assert.ok(!secondEvents.some((item) => String(item.errorMessage).includes('尚未受理')))
    assert.deepStrictEqual(sendOrder, ['1', '2'])
    await new Promise((resolve) => setTimeout(resolve, 850))
    assert.deepStrictEqual(sendOrder, ['1', '2'], 'An accepted job must keep the slot while its status is queried')
    releaseSecondJob()
    const [firstResults, secondResults] = await Promise.all(tasks)
    assert.deepStrictEqual(sendOrder, ['1', '2', '1'])
    assert.strictEqual(uploads.length, 2)
    assert.strictEqual(firstResults[0].markdown, 'page 1')
    assert.strictEqual(secondResults[0].markdown, 'page 2')
  } finally {
    deadlines.forEach(clearTimeout)
    controller.abort()
    releaseSecondJob()
    await Promise.allSettled(tasks)
    delete process.env.GUJISMART_TEST_SINGLE_OCR_TOKEN
    if (previousConcurrency === undefined) delete process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY
    else process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY = previousConcurrency
  }
}

async function runSelectedPagePdfScenario(ocr, pdfPath) {
  const uploads = installMockAsyncFetch()
  const chunks = []
  const results = await ocr.recognizePdfAsync(pdfPath, undefined, {
    targetPageNums: [1, 22, 23],
    fallbackPageCount: 30,
    preferSelectedPagePdf: true,
    onChunkComplete: (chunk) => { chunks.push(chunk) },
  })
  assert.strictEqual(uploads.length, 1)
  assert.deepStrictEqual(uploads[0].sizes.map((page) => page.width), [201, 222, 223])
  assert.deepStrictEqual(chunks[0].sourcePageIndexes, [0, 21, 22])
  assert.strictEqual(chunks[0].totalPages, 30)
  assert.strictEqual(results.length, 3)
}

async function runSubmissionReceiptAbortScenario(ocr, pdfPath) {
  const controller = new AbortController()
  let uploads = 0
  global.fetch = async (_url, options) => {
    uploads += 1
    return {
      json: () => new Promise((_, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true })
        setImmediate(() => controller.abort())
      }),
    }
  }
  await assert.rejects(
    ocr.recognizePdfAsync(pdfPath, undefined, { fallbackPageCount: 5, signal: controller.signal }),
    { name: 'AbortError' },
  )
  assert.strictEqual(uploads, 1)
}

async function runPersistedJobScenario(ocr, pdfPath, usageWrites, providerExpires = false) {
  const uploads = installMockAsyncFetch()
  const mockFetch = global.fetch
  let acceptedWith
  let checkedReceipt = false
  global.fetch = async (url, options = {}) => {
    if (options.method === 'POST') acceptedWith = new Headers(options.headers).get('authorization')
    if (String(url).endsWith('/api/v2/ocr/jobs/job-0')) {
      checkedReceipt = true
      assert.ok(acceptedWith)
      assert.strictEqual(new Headers(options.headers).get('authorization'), acceptedWith)
      if (providerExpires) return Response.json({ error_code: 11002, error_msg: '任务已过期' }, { status: 400 })
    }
    return mockFetch(url, options)
  }

  const controller = new AbortController()
  const saved = []
  const options = {
    fallbackPageCount: 5,
    receiptDocumentId: 'receipt-fixture',
    collectChunkResults: false,
    onChunkComplete: ({ sourcePageIndexes, results }) => { saved.push({ sourcePageIndexes, results }) },
  }
  await assert.rejects(ocr.recognizePdfAsync(pdfPath, (event) => {
    if (event.pdfStage === 'submitted') controller.abort()
  }, { ...options, signal: controller.signal, targetPageNums: [1, 2, 3] }), { name: 'AbortError' })
  assert.strictEqual(uploads.length, 1)
  assert.strictEqual(checkedReceipt, false)
  assert.strictEqual(saved.length, 0)

  const initialUsageWrites = usageWrites.length
  const resume = () => ocr.recognizePdfAsync(pdfPath, undefined, { ...options, targetPageNums: [2, 3] })
  if (providerExpires) {
    await assert.rejects(resume(), /原任务已失效或失败/)
    assert.ok(checkedReceipt)
    assert.strictEqual(uploads.length, 1)
    await resume()
    assert.strictEqual(uploads.length, 2, 'a subsequent repair may submit after the provider expires the old job')
  } else {
    await resume()
    assert.ok(checkedReceipt)
    assert.strictEqual(uploads.length, 1, 'recovery must not pay for a second upload')
  }
  assert.deepStrictEqual(saved.map((chunk) => chunk.sourcePageIndexes), [[1, 2]])
  assert.deepStrictEqual(saved[0].results.map((result) => result.markdown), ['page 2', 'page 3'])
  assert.strictEqual(usageWrites.length, initialUsageWrites + 1)
}

async function runBusyTokenSwitchScenario(ocr, pdfPath) {
  const uploads = installMockAsyncFetch()
  const mockFetch = global.fetch
  const submissions = []
  global.fetch = async (url, options = {}) => {
    if (options.method === 'POST') {
      submissions.push(new Headers(options.headers).get('authorization'))
      if (submissions.length === 1) {
        return Response.json({ error_code: 10010, error_msg: '任务提交队列已满' }, { status: 400 })
      }
    }
    return mockFetch(url, options)
  }
  const results = await ocr.recognizePdfAsync(pdfPath, undefined, { targetPageNums: [1] })
  assert.strictEqual(results[0].markdown, 'page 1')
  assert.strictEqual(uploads.length, 1)
  assert.strictEqual(submissions.length, 2)
  assert.strictEqual(new Set(submissions).size, 2, '10010 queue pressure on one Token must not block the other')
}

async function runAlignedPartialResultScenario(ocr, pdfPath, aligned) {
  const uploads = installMockAsyncFetch()
  const mockFetch = global.fetch
  global.fetch = async (url, options) => {
    if (!String(url).startsWith('mock://result/')) return mockFetch(url, options)
    const first = { markdown: 'page 1' }
    const last = { markdown: 'page 5' }
    return Response.json({ layoutParsingResults: aligned ? [first, null, last] : [first, last] })
  }
  const chunks = []
  await assert.rejects(ocr.recognizePdfAsync(pdfPath, undefined, {
    fallbackPageCount: 5,
    targetPageNums: [1, 3, 5],
    preferSelectedPagePdf: true,
    receiptDocumentId: 'partial-result-fixture',
    collectChunkResults: false,
    onChunkComplete: (chunk) => { chunks.push(chunk) },
  }), /需要补跑/)
  assert.strictEqual(uploads.length, 1, 'an incomplete result should hand off to targeted repair')
  if (aligned) {
    assert.deepStrictEqual(chunks.map((chunk) => chunk.sourcePageIndexes), [[0, 4]])
    assert.deepStrictEqual(chunks[0].results.map((result) => result.markdown), ['page 1', 'page 5'])
  } else {
    assert.strictEqual(chunks.length, 0, 'with positions missing, results cannot be safely assigned to pages')
  }
}

async function runRegressingProgressScenario(ocr, pdfPath) {
  installRegressingProgressFetch()
  const progressEvents = []

  await withFastPollTimers(async () => {
    const results = await ocr.recognizePdfAsync(pdfPath, (payload) => {
      progressEvents.push(payload)
    }, {
      model: 'PaddleOCR-VL-1.6',
      targetPageNums: [1, 2, 3, 4, 5],
    })
    assert.strictEqual(results.length, 5)
  })

  const completedPages = progressEvents
    .filter((payload) => Number.isFinite(Number(payload.completedPages)))
    .map((payload) => Number(payload.completedPages))
  for (let index = 1; index < completedPages.length; index += 1) {
    assert.ok(
      completedPages[index] >= completedPages[index - 1],
      `expected async PDF progress to be monotonic: ${completedPages.join(', ')}`,
    )
  }
}

async function runQpdfChunkingScenario(ocr, pdfPath) {
  const uploads = installMockAsyncFetch()
  const progressEvents = []
  const originalCopyPages = PDFDocument.prototype.copyPages
  PDFDocument.prototype.copyPages = async () => {
    throw new Error('pdf-lib copyPages should not be used when qpdf chunking succeeds')
  }

  try {
    const chunks = []
    const results = await ocr.recognizePdfAsync(pdfPath, (payload) => {
      progressEvents.push(payload)
    }, {
      model: 'PaddleOCR-VL-1.6',
      targetPageNums: [3, 5],
      onChunkComplete: (chunk) => {
        chunks.push({
          pageCount: chunk.pageCount,
          totalPages: chunk.totalPages,
          sourcePageIndexes: chunk.sourcePageIndexes,
          resultCount: chunk.results.length,
        })
      },
    })

    assert.strictEqual(results.length, 2)
    assert.deepStrictEqual(results.map((result) => result && result.markdown), ['page 1', 'page 2'])
    assert.strictEqual(uploads.length, 1)
    assert.strictEqual(uploads[0].pageCount, 2)
    assert.deepStrictEqual(uploads[0].sizes, [
      { width: 203, height: 303 },
      { width: 205, height: 305 },
    ])
    assert.deepStrictEqual(chunks, [{
      pageCount: 2,
      totalPages: 1001,
      sourcePageIndexes: [2, 4],
      resultCount: 2,
    }])
    assert.ok(progressEvents.some((payload) => payload.chunkStartPage === 3 && payload.chunkEndPage === 5))
    assert.ok(!progressEvents.some((payload) => payload.fallbackWholePdf === true))
  } finally {
    PDFDocument.prototype.copyPages = originalCopyPages
  }
}

async function runStalledProgressScenario(ocr, pdfPath) {
  const state = installStalledProgressFetch()

  await assert.rejects(
    () => withFastPollTimers(() => ocr.recognizePdfAsync(pdfPath, undefined, {
      model: 'PaddleOCR-VL-1.6',
      targetPageNums: [1],
    })),
    { name: 'PaddleOcrPendingJobError' },
  )
  assert.strictEqual(state.uploads, 1, 'an unresolved accepted job must not be submitted repeatedly')
}

async function runWholePdfFallbackScenario(ocr, pdfPath) {
  const uploads = installMockAsyncFetch()
  const progressEvents = []
  const originalCopyPages = PDFDocument.prototype.copyPages
  const originalQpdfChunking = process.env.GUJISMART_OCR_QPDF_CHUNKING
  process.env.GUJISMART_OCR_QPDF_CHUNKING = '0'
  PDFDocument.prototype.copyPages = async () => {
    throw new Error('Expected instance of PDFDict, but got instance of undefined')
  }

  try {
    await assert.rejects(() => ocr.recognizePdfAsync(pdfPath, (payload) => {
      progressEvents.push(payload)
    }, {
      model: 'PaddleOCR-VL-1.6',
      targetPageNums: [3, 5],
    }), /cannot be uploaded as one PaddleOCR job/)

    assert.strictEqual(uploads.length, 0)
    assert.ok(!progressEvents.some((payload) => payload.fallbackWholePdf === true))
  } finally {
    PDFDocument.prototype.copyPages = originalCopyPages
    if (originalQpdfChunking === undefined) {
      delete process.env.GUJISMART_OCR_QPDF_CHUNKING
    } else {
      process.env.GUJISMART_OCR_QPDF_CHUNKING = originalQpdfChunking
    }
  }
}

async function runWholePdfFallbackWhenLoadFailsScenario(ocr, pdfPath) {
  const uploads = installMockAsyncFetch()
  const progressEvents = []
  const originalLoad = PDFDocument.load
  const originalQpdfChunking = process.env.GUJISMART_OCR_QPDF_CHUNKING
  process.env.GUJISMART_OCR_QPDF_CHUNKING = '0'
  let shouldFailNextLoad = true
  PDFDocument.load = async (...args) => {
    if (shouldFailNextLoad) {
      shouldFailNextLoad = false
      throw new Error('Expected instance of PDFDict, but got instance of undefined')
    }
    return originalLoad.apply(PDFDocument, args)
  }

  try {
    const chunks = []
    const results = await ocr.recognizePdfAsync(pdfPath, (payload) => {
      progressEvents.push(payload)
    }, {
      model: 'PaddleOCR-VL-1.6',
      targetPageNums: [3, 5],
      onChunkComplete: (chunk) => {
        chunks.push({
          pageCount: chunk.pageCount,
          totalPages: chunk.totalPages,
          sourcePageIndexes: chunk.sourcePageIndexes,
          resultCount: chunk.results.length,
          resultMarkdowns: chunk.results.map((result) => result && result.markdown),
        })
      },
    })

    assert.strictEqual(results.length, 2)
    assert.deepStrictEqual(results.map((result) => result && result.markdown), ['page 3', 'page 5'])
    assert.strictEqual(uploads.length, 1)
    assert.strictEqual(uploads[0].pageCount, 5)
    assert.deepStrictEqual(chunks, [{
      pageCount: 2,
      totalPages: 5,
      sourcePageIndexes: [2, 4],
      resultCount: 2,
      resultMarkdowns: ['page 3', 'page 5'],
    }])
    assert.ok(progressEvents.some((payload) => payload.fallbackWholePdf === true && payload.uploadPageCount === 2))
  } finally {
    PDFDocument.load = originalLoad
    if (originalQpdfChunking === undefined) {
      delete process.env.GUJISMART_OCR_QPDF_CHUNKING
    } else {
      process.env.GUJISMART_OCR_QPDF_CHUNKING = originalQpdfChunking
    }
  }
}

async function runEmptyTargetScenario(ocr, pdfPath) {
  let fetchCount = 0
  global.fetch = async () => {
    fetchCount += 1
    throw new Error('empty target should not upload')
  }

  const chunks = []
  const results = await ocr.recognizePdfAsync(pdfPath, undefined, {
    model: 'PaddleOCR-VL-1.6',
    targetPageNums: [],
    onChunkComplete: (chunk) => chunks.push(chunk),
  })

  assert.strictEqual(fetchCount, 0)
  assert.strictEqual(results.length, 0)
  assert.strictEqual(chunks.length, 0)
}

async function runSlowTailReuseScenario(ocr, pdfPath, awaitingResultFile = false) {
  const originalDateNow = Date.now
  let elapsed = 0
  let uploads = 0
  let polls = 0
  const progress = []
  Date.now = () => originalDateNow() + elapsed
  global.fetch = async (input, init = {}) => {
    const url = String(input)
    if (init.method === 'POST' && url.includes('/api/v2/ocr/jobs')) {
      await readUploadedPdf(init.body)
      uploads += 1
      return new Response(JSON.stringify({ data: { jobId: 'slow-tail' } }))
    }
    if (url.includes('/api/v2/ocr/jobs/slow-tail')) {
      polls += 1
      elapsed += 4 * 60 * 1000
      return new Response(JSON.stringify({ data: {
        status: awaitingResultFile || polls >= 3 ? 'completed' : 'running',
        completedPages: awaitingResultFile || polls >= 3 ? 5 : 4,
        totalPages: 5,
        jsonUrl: polls >= 3 ? 'mock://slow-tail-result' : undefined,
      } }))
    }
    if (url === 'mock://slow-tail-result') {
      return new Response(JSON.stringify({ layoutParsingResults:
        Array.from({ length: 5 }, (_, index) => ({ markdown: `page ${index + 1}` })),
      }))
    }
    throw new Error(`unexpected slow-tail fetch: ${url}`)
  }
  try {
    const results = await ocr.recognizePdfAsync(pdfPath, payload => progress.push(payload.completedPages), {
      model: 'PaddleOCR-VL-1.6', maxWorkers: 1,
    })
    assert.strictEqual(results.length, 5)
    assert.strictEqual(uploads, 1, 'a slow running job must be queried again, not submitted twice')
    assert.ok(progress.every((value, index) => !index || value >= progress[index - 1]), 'query retries must not reset completed pages')
  } finally {
    Date.now = originalDateNow
  }
}

async function runIncompleteChunkRetryScenario(ocr, pdfPath) {
  const uploads = installIncompleteChunkFetch()
  const chunks = []
  const progressEvents = []
  const results = await ocr.recognizePdfAsync(pdfPath, (payload) => {
    progressEvents.push(payload)
  }, {
    model: 'PaddleOCR-VL-1.6',
    onChunkComplete: (chunk) => chunks.push(chunk),
  })

  assert.strictEqual(uploads.length, 2, 'an incomplete result should resubmit only the affected chunk')
  assert.strictEqual(chunks.length, 1, 'an incomplete attempt must not fire the completion callback')
  assert.strictEqual(results.length, 5)
  assert.ok(results.every(Boolean))
  assert.ok(progressEvents.some((payload) => String(payload.errorMessage || '').includes('结果不完整')))
}

async function runPersistentMiddleChunkFailureScenario(ocr, pdfPath) {
  const uploads = installPersistentMiddleChunkFailureFetch()
  const completedChunkStarts = []
  const previousConcurrency = process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY
  process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY = '2'

  try {
    await assert.rejects(
      () => ocr.recognizePdfAsync(pdfPath, undefined, {
        model: 'PaddleOCR-VL-1.6',
        fallbackPageCount: 205,
        onChunkComplete: (chunk) => {
          completedChunkStarts.push(chunk.sourcePageIndexes[0])
        },
      }),
      /async_pdf_incomplete_chunk/,
    )
  } finally {
    if (previousConcurrency === undefined) {
      delete process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY
    } else {
      process.env.GUJISMART_TEST_OCR_CHUNK_CONCURRENCY = previousConcurrency
    }
  }

  assert.strictEqual(
    uploads.filter((upload) => upload.sizes[0]?.width === 301).length,
    3,
    'the incomplete middle chunk should stop after three attempts',
  )
  assert.ok(
    uploads.some((upload) => upload.sizes[0]?.width === 401 && upload.pageCount === 5),
    'the final five pages must still upload after the middle chunk fails',
  )
  assert.deepStrictEqual(
    completedChunkStarts.sort((left, right) => left - right),
    [0, 200],
    'successful chunks before and after the failure must both reach the persistence callback',
  )
}

async function runTokenFailoverChunkResumeScenario(ocr, pdfPath, usageWrites) {
  const initialWriteCount = usageWrites.length
  const { uploads, submissionTokens } = installTokenFailoverFetch()
  const chunks = []
  const results = await ocr.recognizePdfAsync(pdfPath, undefined, {
    model: 'PaddleOCR-VL-1.6',
    fallbackPageCount: 205,
    onChunkComplete: (chunk) => {
      chunks.push({
        pageCount: chunk.pageCount,
        sourcePageIndexes: chunk.sourcePageIndexes,
      })
    },
  })

  assert.strictEqual(results.length, 205)
  assert.deepStrictEqual(uploads.map((upload) => upload.pageCount), [100, 100, 5])
  assert.deepStrictEqual(uploads.map((upload) => upload.token), ['backup-token', 'backup-token', 'backup-token'])
  assert.strictEqual(submissionTokens.filter((token) => token === 'test-token').length, 1)
  assert.strictEqual(submissionTokens.length, 4)
  assert.deepStrictEqual(chunks.map((chunk) => chunk.pageCount), [100, 100, 5])
  assert.deepStrictEqual(chunks.map((chunk) => chunk.sourcePageIndexes[0]), [0, 100, 200])
  const usage = usageWrites.slice(initialWriteCount)
  assert.deepStrictEqual(usage.map(([, , model, pages]) => [model, pages]), [
    ['PaddleOCR-VL-1.6', 100],
    ['PaddleOCR-VL-1.6', 100],
    ['PaddleOCR-VL-1.6', 5],
  ], 'only the accepted jobs should record usage after quota failover')
  assert.strictEqual(new Set(usage.map((entry) => entry[1])).size, 1, 'results must be attributed to the backup Token')
}

async function runPaddle18Scenario(ocr, pdfPath, usageWrites) {
  const initialWriteCount = usageWrites.length
  const endpoint = 'https://paddleocr.aistudio-app.com/api/v2/ocr/jobs'
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7n8AAAAASUVORK5CYII=', 'base64')
  const uploads = []
  const authByJob = new Map()
  let imagePolls = 0
  let imageDownloads = 0
  global.fetch = async (input, init = {}) => {
    const url = String(input)
    if (url === endpoint && init.method === 'POST') {
      const file = init.body.get('file')
      const pdf = file.type === 'application/pdf'
      const jobId = pdf ? 'pdf' : 'image'
      assert.ok(['Bearer test-token', 'Bearer backup-token'].includes(init.headers.Authorization))
      authByJob.set(jobId, init.headers.Authorization)
      assert.strictEqual(init.body.get('model'), 'PaddleOCR-VL-1.8', 'the saved retired model must use 1.8')
      const settings = JSON.parse(init.body.get('optionalPayload'))
      assert.strictEqual(settings.useLayoutDetection, true)
      assert.strictEqual(settings.useDocUnwarping, false)
      assert.strictEqual(settings.layoutMergeBboxesMode, 'large')
      assert.strictEqual(settings.returnLayoutPolygonPoints, undefined)
      if (pdf) {
        assert.ok(!settings.markdownIgnoreLabels.includes('footnote'), 'OCR text must retain source footnotes')
        assert.strictEqual((await readUploadedPdf(init.body)).pageCount, 1)
      } else {
        assert.strictEqual(file.name, 'page.png')
        assert.strictEqual(file.type, 'image/png')
        assert.deepStrictEqual(Buffer.from(await file.arrayBuffer()), png)
      }
      uploads.push(jobId)
      return Response.json({ code: 0, data: { jobId } })
    }
    if (url === `${endpoint}/image` || url === `${endpoint}/pdf`) {
      const jobId = url.split('/').at(-1)
      assert.strictEqual(init.headers.Authorization, authByJob.get(jobId))
      if (jobId === 'image' && imagePolls++ === 0) return Response.json({ code: 12002 }, { status: 429 })
      return Response.json({ code: 0, data: { state: 'done', resultUrl: { jsonUrl: `mock://result/${jobId}` } } })
    }
    if (url === 'mock://result/image' || url === 'mock://result/pdf') {
      assert.strictEqual(init.headers, undefined, 'the result download must not receive a provider token')
      if (url.endsWith('/image') && imageDownloads++ === 0) return new Response(null, { status: 503 })
      return new Response(`${JSON.stringify({ result: { layoutParsingResults: [{
        prunedResult: { width: 200, height: 300, parsing_res_list: [{
          block_label: 'table', block_order: 1, block_bbox: [[10, 20], [70, 20], [70, 60], [10, 60]],
          block_content: '<table><tr><td>&#x6587;</td><td>&#x110000;</td></tr></table>',
        }] },
        markdown: { text: 'Paddle 1.8 fixture' },
      }] } })}\n`, { headers: { 'Content-Type': 'application/jsonl' } })
    }
    throw new Error(`unexpected fetch: ${url}`)
  }

  const image = await ocr.recognizeTraditional(`data:image/png;base64,${png.toString('base64')}`)
  const [pdf] = await ocr.recognizePdfAsync(pdfPath, undefined, { ocrOptions: { profile: 'guji_print_vertical' } })
  assert.deepStrictEqual(uploads, ['image', 'pdf'], 'rate limits and temporarily unavailable result files must keep the accepted job')
  assert.deepStrictEqual(usageWrites.slice(initialWriteCount).map(([, , model, pages]) => [model, pages]), [
    ['PaddleOCR-VL-1.8', 1],
    ['PaddleOCR-VL-1.8', 1],
  ], 'one image and one PDF page must be counted once each despite recoverable errors')
  for (const result of [image, pdf]) {
    assert.strictEqual(result.page_width, 200)
    assert.strictEqual(result.page_height, 300)
    assert.deepStrictEqual(result.layout_result[0].location, { left: 10, top: 20, width: 60, height: 40 })
    assert.deepStrictEqual(result.layout_result[0].table_rows, [['文', '&#x110000;']])
  }
  console.log('PaddleOCR-VL-1.8 PDF and image API contract passed')
}

async function run() {
  const pdfPath = join(tempRoot, 'source.pdf')
  const largePdfPath = join(tempRoot, 'large-source.pdf')
  const failoverPdfPath = join(tempRoot, 'failover-source.pdf')
  const paddle18PdfPath = join(tempRoot, 'paddle-18-source.pdf')
  const mixedPdfPath = join(tempRoot, 'mixed-source.pdf')
  await createTestPdf(pdfPath)
  await createTestPdf(largePdfPath, 1001)
  await createTestPdf(failoverPdfPath, 205)
  await createTestPdf(paddle18PdfPath, 1)
  await createTestPdf(mixedPdfPath, 30)
  await buildBundle()
  const { ocr, usageWrites, progress, resetUsageReceipts } = require(bundlePath)
  await runSubmissionSlotScenario(ocr, pdfPath, progress)
  await runQueueBusyFairnessScenario(ocr, pdfPath)
  await runSelectedPagePdfScenario(ocr, mixedPdfPath)
  await runSubmissionReceiptAbortScenario(ocr, pdfPath)
  await runPaddle18Scenario(ocr, paddle18PdfPath, usageWrites)
  resetUsageReceipts()
  await runResumeScenario(ocr, pdfPath, usageWrites)
  resetUsageReceipts()
  await runPersistedJobScenario(ocr, pdfPath, usageWrites)
  resetUsageReceipts()
  await runPersistedJobScenario(ocr, pdfPath, usageWrites, true)
  await runAlignedPartialResultScenario(ocr, pdfPath, true)
  await runAlignedPartialResultScenario(ocr, pdfPath, false)
  await runBusyTokenSwitchScenario(ocr, pdfPath)
  await runRegressingProgressScenario(ocr, pdfPath)
  await runSlowTailReuseScenario(ocr, pdfPath)
  await runSlowTailReuseScenario(ocr, pdfPath, true)
  await runStalledProgressScenario(ocr, pdfPath)
  await runQpdfChunkingScenario(ocr, largePdfPath)
  await runWholePdfFallbackScenario(ocr, largePdfPath)
  await runWholePdfFallbackWhenLoadFailsScenario(ocr, pdfPath)
  await runPersistentMiddleChunkFailureScenario(ocr, failoverPdfPath)
  await runIncompleteChunkRetryScenario(ocr, pdfPath)
  await runTokenFailoverChunkResumeScenario(ocr, failoverPdfPath, usageWrites)
  await runEmptyTargetScenario(ocr, pdfPath)
  console.log('OCR PDF resume regression passed')
}

run()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => {
    rmSync(tempRoot, { recursive: true, force: true })
  })
