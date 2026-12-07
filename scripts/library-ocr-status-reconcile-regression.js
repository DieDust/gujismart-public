const { _electron: electron } = require('playwright')
const assertStrict = require('node:assert/strict')
const { createServer } = require('node:http')
const { createCanvas } = require('@napi-rs/canvas')
const { DatabaseSync } = require('node:sqlite')
const { PDFDocument, StandardFonts } = require('pdf-lib')
const fs = require('fs')
const os = require('os')
const path = require('path')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

let capabilityInputSequence = 0

async function importFilesWithCapabilities(win, filePaths) {
  const inputId = `ocr-status-capability-input-${++capabilityInputSequence}`
  await win.evaluate((id) => {
    const input = document.createElement('input')
    input.id = id
    input.type = 'file'
    input.multiple = true
    input.style.display = 'none'
    document.body.appendChild(input)
  }, inputId)
  try {
    await win.locator(`#${inputId}`).setInputFiles(filePaths)
    return await win.evaluate(async (id) => {
      const input = document.getElementById(id)
      const selection = await window.api.grantDroppedImportSources(Array.from(input?.files || []))
      if (!selection.ok) throw new Error(selection.error.message)
      const results = []
      let cursor = null
      try {
        while (true) {
          const page = await window.api.readImportSelectionBatch(selection.value.selectionId, cursor, 200)
          if (!page.ok) throw new Error(page.error.message)
          if (page.value.items.length > 0) {
            results.push(...await window.api.importDocuments(page.value.items.map((item) => item.grantId)))
          }
          if (page.value.done) break
          cursor = page.value.nextCursor
        }
      } finally {
        await window.api.releaseImportSelection(selection.value.selectionId)
      }
      return results
    }, inputId)
  } finally {
    await win.evaluate((id) => document.getElementById(id)?.remove(), inputId)
  }
}

async function verifyTimeoutResume(app, win, fixtureDir) {
  const totalPages = 1170
  const savedPages = 1156
  const capturedPages = []
  let signalRequest
  const firstRequest = new Promise((resolve) => { signalRequest = resolve })
  const server = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const prompt = JSON.stringify(payload.messages)
    const pageNum = Number(prompt.match(/原始第 (\d+) 页/)?.[1] || 0)
    if (pageNum) {
      capturedPages.push(pageNum)
      signalRequest()
      await new Promise((resolve) => setTimeout(resolve, 120))
    }
    const text = `OCR result for page ${pageNum || 1}`
    const content = JSON.stringify({ text, layout_blocks: [{ words: text, label: 'text' }], toc_candidates: [] })
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const imagePath = path.join(fixtureDir, 'ocr-timeout-resume.png')
    const fixturePath = path.join(fixtureDir, 'ocr-timeout-resume.json')
    const canvas = createCanvas(180, 100)
    const context = canvas.getContext('2d')
    context.fillStyle = 'white'
    context.fillRect(0, 0, 180, 100)
    context.fillStyle = 'black'
    context.fillText('Resume OCR fixture', 12, 32)
    fs.writeFileSync(imagePath, canvas.toBuffer('image/png'))
    fs.writeFileSync(fixturePath, JSON.stringify({
      title: 'OCR timeout resume long document',
      doc_type: 'book',
      pages: Array.from({ length: totalPages }, (_, index) => ({
        page_num: index + 1,
        image_path: index >= savedPages ? imagePath : undefined,
        proofed_text: index === 0 ? 'Preserve the saved correction.' : undefined,
        proof_status: index === 0 ? 'completed' : 'pending',
        ocr_result: { text: `Initial OCR page ${index + 1}` },
      })),
    }), 'utf8')

    const [fixture] = await importFilesWithCapabilities(win, [fixturePath])
    assert(fixture?.success, 'Timeout fixture failed to import')
    const docId = fixture.id
    const profileId = 'timeout-resume-fixture'
    await win.evaluate(async ({ docId, savedPages, totalPages, profileId, baseUrl }) => {
      const pages = await window.api.getDocumentPagesRange(docId, savedPages + 1, totalPages)
      for (const page of pages) {
        await window.api.updatePage(page.id, { ocr_text: '', ocr_result: null, ocr_status: 'pending' })
      }
      const profile = { id: profileId, name: 'Timeout fixture', provider: 'Custom', baseUrl, model: 'vision-fixture', apiKey: 'local-fixture-key' }
      await window.api.testVisionOcrProviderConnection(profile)
      await window.api.upsertVisionOcrProviderProfile(profile)
      await window.api.switchVisionOcrProviderProfile(profileId)
      await window.api.setSetting('ocr_document_timeout_minutes', '60')
      window.ocrTimeoutFixtureEvents = []
      window.api.onOcrStatusChanged((event) => {
        if (event.docId === docId) window.ocrTimeoutFixtureEvents.push(event)
      })
    }, { docId, savedPages, totalPages, profileId, baseUrl: `http://127.0.0.1:${server.address().port}/v1` })

    await app.evaluate(() => {
      const originalSetTimeout = globalThis.setTimeout
      globalThis.setTimeout = function (callback, delay, ...args) {
        const handle = originalSetTimeout(callback, delay, ...args)
        if (delay === 100 * 60_000 && !globalThis.fireOcrFixtureTimeout) {
          globalThis.fireOcrFixtureTimeout = () => {
            clearTimeout(handle)
            callback(...args)
          }
          globalThis.setTimeout = originalSetTimeout
        }
        return handle
      }
    })
    const batch = (id) => win.evaluate((docId) => window.api.batchOcr([docId], { engine: 'vision_model', concurrency: 1 }), id)
    const firstBatch = batch(docId)
    const requested = await Promise.race([firstRequest.then(() => true), firstBatch.then(() => false)])
    assert(requested, 'The OCR task ended before it reached the fixture server')
    await app.evaluate(() => globalThis.fireOcrFixtureTimeout())
    assertStrict.equal(await firstBatch, 0)
    const timedOutEvents = await win.evaluate(() => window.ocrTimeoutFixtureEvents.splice(0))
    assert(timedOutEvents.some((event) => event.status === 'error' && event.completedPages === savedPages && event.totalPages === totalPages),
      'Timeout must report saved pages from the database')
    assert(timedOutEvents.at(-1)?.completedPages === savedPages, 'A later terminal event must retain the saved page count')

    // The first provider calls can finish after the application's timeout.
    await new Promise((resolve) => setTimeout(resolve, 250))
    capturedPages.length = 0
    assertStrict.equal(await batch(docId), 1)
    const resumedEvents = await win.evaluate(() => window.ocrTimeoutFixtureEvents)
    const queuedEvents = resumedEvents.filter((event) => event.status === 'queued')
    assert(queuedEvents.length > 0 && queuedEvents.every((event) => event.completedPages === savedPages && event.totalPages === totalPages),
      'Queueing the resumed document must show the previously saved progress')
    const pendingNumbers = Array.from({ length: totalPages - savedPages }, (_, index) => savedPages + index + 1)
    assertStrict.deepEqual([...new Set(capturedPages)].sort((a, b) => a - b), pendingNumbers)
    const firstPage = await win.evaluate((id) => window.api.getDocumentPagesRange(id, 1, 1), docId)
    assertStrict.equal(firstPage[0]?.proofed_text, 'Preserve the saved correction.')
    console.log(`OCR timeout resume passed: ${savedPages}/${totalPages} pages preserved, only the last ${pendingNumbers.length} pages requested.`)
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
}

async function verifyZeroPagePdfRecovery(win, fixtureDir, dataDir) {
  const source = path.join(fixtureDir, 'zero-page-pdf-recovery.pdf')
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (let pageNumber = 1; pageNumber <= 2; pageNumber += 1) {
    const page = pdf.addPage([612, 792])
    const lines = [
      `Import recovery fixture with distinct PDF page number ${pageNumber}.`,
      'This file contains searchable text and valid page coordinates.',
      'Retry should recover this text after it reads the restored PDF.',
    ]
    lines.forEach((line, index) => page.drawText(line, { x: 54, y: 720 - index * 28, size: 12, font }))
  }
  fs.writeFileSync(source, await pdf.save())
  const [imported] = await importFilesWithCapabilities(win, [source])
  assert(imported?.success && imported.id, 'Could not import the PDF fixture')
  const docId = imported.id
  const detail = await win.evaluate((id) => window.api.getDocumentLight(id), docId)
  assertStrict.equal(detail?.page_count, 2)
  const managedFolder = path.join(dataDir, 'storage', docId)
  assertStrict.equal(path.dirname(path.resolve(detail.file_path)), managedFolder)
  fs.unlinkSync(detail.file_path)

  const sqlite = new DatabaseSync(path.join(dataDir, 'db', 'gujismart.db'))
  try {
    sqlite.exec('PRAGMA busy_timeout = 3000; BEGIN IMMEDIATE')
    sqlite.prepare('DELETE FROM pages WHERE doc_id = ?').run(docId)
    sqlite.prepare(`UPDATE documents
      SET page_count = 0, ocr_status = 'error', import_status = 'error',
          metadata = json_remove(metadata, '$.pdf_page_count', '$.page_count')
      WHERE id = ?`).run(docId)
    sqlite.exec('COMMIT')
  } finally {
    sqlite.close()
  }

  const retry = () => win.evaluate((id) => window.api.batchOcr([id], { engine: 'paddle', concurrency: 1 }), docId)
  assertStrict.equal(await retry(), 0)
  const missing = await win.evaluate(async (id) => {
    const page = await window.api.listDocumentsPage({ search: 'zero-page-pdf-recovery', searchFields: ['title'], limit: 10 })
    return page.items.find((item) => item.id === id)
  }, docId)
  assertStrict.equal(missing?.pdf_asset_state, 'text_only')
  assertStrict.match(missing?.error_message || '', /\u539f PDF \u7f3a\u5931/)

  const [restored] = await importFilesWithCapabilities(win, [source])
  assertStrict.equal(restored?.sourceType, 'restored-pdf')
  assertStrict.equal(restored?.id, docId, 're-import must repair the existing document')
  assertStrict.equal(await retry(), 1)
  const repaired = await win.evaluate((id) => window.api.getDocumentLight(id), docId)
  assertStrict.equal(repaired?.page_count, 2)
  assertStrict.equal(repaired?.ocr_status, 'completed')
  assertStrict.equal(repaired?.pages?.length, 2)
  console.log('Zero-page PDF recovery passed: missing source reported, restored PDF reused the original record, and retry read both pages.')
}

async function run() {
  const userDataDir = path.join(os.tmpdir(), 'gujismart-ocr-status-user-' + Date.now())
  const profileDir = path.join(os.tmpdir(), 'gujismart-ocr-status-profile-' + Date.now())
  const dataDir = path.join(os.tmpdir(), 'gujismart-ocr-status-db-' + Date.now())
  const samplePath = path.join(userDataDir, 'library-ocr-status-reconcile.json')
  const reviewSamplePath = path.join(userDataDir, 'library-ocr-review-reconcile.json')
  const title = 'library ocr status reconcile regression'
  const reviewTitle = 'library ocr review reconcile regression'

  fs.mkdirSync(userDataDir, { recursive: true })
  fs.writeFileSync(samplePath, JSON.stringify({
    title,
    doc_type: 'pdf',
    pages: Array.from({ length: 3 }, (_item, index) => {
      const pageNum = index + 1
      const text = `ocr status reconcile page ${pageNum}`
      return {
        page_num: pageNum,
        ocr_text: text,
        proofed_text: text,
        ocr_status: 'completed',
        ocr_result: {
          text,
          words_result: [{ words: text }],
          layout_result: [{
            label: 'text',
            words: text,
            location: { left: 40, top: 40, width: 520, height: 80 },
          }],
        },
      }
    }),
  }), 'utf8')
  fs.writeFileSync(reviewSamplePath, JSON.stringify({
    title: reviewTitle,
    doc_type: 'pdf',
    pages: Array.from({ length: 3 }, (_item, index) => {
      const pageNum = index + 1
      const text = `ocr review reconcile page ${pageNum}`
      return {
        page_num: pageNum,
        ocr_text: text,
        proofed_text: text,
        ocr_status: 'completed',
        ocr_result: {
          text,
          words_result: [{ words: text }],
        },
      }
    }),
  }), 'utf8')

  const app = await electron.launch({
    args: [
      '--disable-gpu',
      '--user-data-dir=' + userDataDir,
      '.',
    ],
    cwd: process.cwd(),
    env: {
      ...process.env,
      GUJISMART_SMOKE: '1',
      GUJISMART_DATA_DIR: dataDir,
      GUJISMART_PROFILE_DIR: profileDir,
    },
  })

  try {
    const win = await app.firstWindow({ timeout: 20000 })
    await win.waitForLoadState('domcontentloaded')
    await win.waitForFunction(() => !!window.api, null, { timeout: 15000 })

    const importResults = await importFilesWithCapabilities(win, [samplePath])
    assert(Array.isArray(importResults) && importResults[0]?.success, `Import failed: ${JSON.stringify(importResults)}`)
    const docId = importResults[0].id

    const detail = await win.evaluate(async (id) => window.api.getDocument(id), docId)
    assert(detail?.pages?.length === 3, `Expected imported pages, saw ${JSON.stringify(detail)}`)
    const pagePatchResults = await win.evaluate(async (pages) => {
      const results = []
      for (const page of pages) {
        const text = `ocr status reconcile page ${page.page_num}`
        results.push(await window.api.updatePage(page.id, {
          ocr_text: text,
          proofed_text: '',
          ocr_status: 'pending',
        }))
      }
      return results
    }, detail.pages)
    assert(pagePatchResults.every(Boolean), `Failed to patch imported pages: ${JSON.stringify(pagePatchResults)}`)

    const lightAfterPagePatch = await win.evaluate(async (id) => window.api.getDocumentLight(id), docId)
    assert(
      lightAfterPagePatch?.pages?.every((page) => page.has_text),
      `Expected patched pages to have OCR text, saw ${JSON.stringify(lightAfterPagePatch?.pages)}`,
    )

    const patched = await win.evaluate(async (id) => window.api.updateDocument(id, {
      ocr_status: 'pending',
      import_status: 'stored',
      error_message: 'simulated stale document status',
    }), docId)
    assert(patched, 'Failed to simulate stale document OCR status')

    const completedPage = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr status reconcile',
      searchFields: ['title'],
      limit: 10,
      offset: 0,
    }))
    const listed = completedPage.items.find((item) => item.id === docId)
    assert(listed, `Expected reconciled document in normal list, saw ${JSON.stringify(completedPage)}`)
    assert(listed.ocr_status === 'completed', `Expected page-derived completed status, saw ${JSON.stringify(listed)}`)
    assert(listed.import_status === 'processed', `Expected page-derived processed import status, saw ${JSON.stringify(listed)}`)
    assert(!listed.error_message, `Expected stale error cleared, saw ${JSON.stringify(listed)}`)
    assert(Number(listed.text_page_count) === 3, `Expected empty proofed_text to fall back to ocr_text, saw ${JSON.stringify(listed)}`)

    const persistedDetail = await win.evaluate(async (id) => window.api.getDocument(id), docId)
    assert(persistedDetail?.ocr_status === 'completed', `Expected reconciled status persisted, saw ${JSON.stringify(persistedDetail)}`)
    assert(persistedDetail?.import_status === 'processed', `Expected reconciled import status persisted, saw ${JSON.stringify(persistedDetail)}`)

    const pendingPage = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr status reconcile',
      searchFields: ['title'],
      ocrStatus: 'pending',
      limit: 10,
      offset: 0,
    }))
    assert(!pendingPage.items.some((item) => item.id === docId), `Completed document leaked into pending filter: ${JSON.stringify(pendingPage)}`)

    const repairPageAfterReconcile = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr status reconcile',
      searchFields: ['title'],
      ocrNeedsRepair: true,
      limit: 10,
      offset: 0,
    }))
    assert(
      !repairPageAfterReconcile.items.some((item) => item.id === docId),
      `Document with usable OCR text leaked into OCR repair filter: ${JSON.stringify(repairPageAfterReconcile)}`,
    )
    assert(
      repairPageAfterReconcile.total === 0,
      `Document with usable OCR text inflated OCR repair count: ${JSON.stringify(repairPageAfterReconcile)}`,
    )
    const countsAfterReconcile = await win.evaluate(async () => window.api.refreshLibrarySmartViewCounts())
    assert(
      Number(countsAfterReconcile.ocrNeedsRepair || 0) === 0,
      `Sidebar OCR repair count retained a repaired document: ${JSON.stringify(countsAfterReconcile)}`,
    )

    const completedFilterPage = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr status reconcile',
      searchFields: ['title'],
      ocrStatus: 'completed',
      limit: 10,
      offset: 0,
    }))
    assert(completedFilterPage.items.some((item) => item.id === docId), `Reconciled document missing from completed filter: ${JSON.stringify(completedFilterPage)}`)

    const healthReport = await win.evaluate(async () => window.api.getDocumentHealthReport({ refresh: false }))
    const healthRow = healthReport.rows.find((row) => row.id === docId)
    assert(healthRow?.ocr_status === 'completed', `Expected health report to derive completed OCR status, saw ${JSON.stringify(healthRow)}`)
    assert(!healthReport.rows.some((row) => row.id === docId && row.ocr_status !== 'completed'), `Expected health report not to flag reconciled doc as incomplete: ${JSON.stringify(healthReport)}`)

    const reviewImportResults = await importFilesWithCapabilities(win, [reviewSamplePath])
    assert(Array.isArray(reviewImportResults) && reviewImportResults[0]?.success, `Review import failed: ${JSON.stringify(reviewImportResults)}`)
    const reviewDocId = reviewImportResults[0].id
    const reviewDetail = await win.evaluate(async (id) => window.api.getDocument(id), reviewDocId)
    assert(reviewDetail?.pages?.length === 3, `Expected review imported pages, saw ${JSON.stringify(reviewDetail)}`)
    const reviewPendingPage = reviewDetail.pages.find((page) => page.page_num === 3)
    assert(reviewPendingPage, 'Expected page 3 to exist for pending-page repair simulation')
    const pendingPageSaved = await win.evaluate(async (page) => window.api.updatePage(page.id, {
      ocr_text: '',
      ocr_result: null,
      proofed_text: '',
      ocr_status: 'pending',
    }), reviewPendingPage)
    assert(pendingPageSaved, 'Failed to simulate a pending OCR page')
    const pendingDocumentSaved = await win.evaluate(async (id) => window.api.updateDocument(id, {
      ocr_status: 'completed',
      import_status: 'processed',
      error_message: null,
    }), reviewDocId)
    assert(pendingDocumentSaved, 'Failed to simulate completed document with a pending OCR page')
    const pendingRepairPage = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr review reconcile',
      searchFields: ['title'],
      ocrNeedsRepair: true,
      limit: 10,
      offset: 0,
    }))
    const pendingRepairListed = pendingRepairPage.items.find((item) => item.id === reviewDocId)
    assert(pendingRepairListed, `Pending OCR page was missing from OCR repair filter: ${JSON.stringify(pendingRepairPage)}`)
    assert(
      String(pendingRepairListed.error_message || '').includes('OCR待修复')
        && String(pendingRepairListed.error_message || '').includes('3')
        && Number(pendingRepairListed.text_page_count) === 2,
      `Pending OCR page should expose a repair message and page-derived counts: ${JSON.stringify(pendingRepairListed)}`,
    )
    const reviewPagePatchResults = await win.evaluate(async (pages) => {
      const results = []
      for (const page of pages) {
        if (page.page_num === 3) {
          results.push(await window.api.updatePage(page.id, {
            ocr_text: '',
            ocr_result: {
              error: 'simulated page quality issue',
              failed_at: new Date().toISOString(),
            },
            proofed_text: '',
            ocr_status: 'error',
          }))
        }
      }
      return results
    }, reviewDetail.pages)
    assert(reviewPagePatchResults.every(Boolean), `Failed to patch review page status: ${JSON.stringify(reviewPagePatchResults)}`)

    const reviewPatched = await win.evaluate(async (id) => window.api.updateDocument(id, {
      ocr_status: 'error',
      import_status: 'error',
      error_message: '第 3 页：simulated page quality issue',
    }), reviewDocId)
    assert(reviewPatched, 'Failed to simulate old document-level OCR failure with settled page error')

    const reviewListPage = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr review reconcile',
      searchFields: ['title'],
      limit: 10,
      offset: 0,
    }))
    const reviewListed = reviewListPage.items.find((item) => item.id === reviewDocId)
    assert(reviewListed, `Expected review document in normal list, saw ${JSON.stringify(reviewListPage)}`)
    assert(reviewListed.ocr_status === 'completed', `Expected review document to normalize to completed, saw ${JSON.stringify(reviewListed)}`)
    assert(reviewListed.import_status === 'processed', `Expected review document to normalize to processed, saw ${JSON.stringify(reviewListed)}`)
    assert(
      String(reviewListed.error_message || '').includes('OCR待修复')
        && String(reviewListed.error_message || '').includes('OCR 未成功')
        && String(reviewListed.error_message || '').includes('3'),
      `Expected short review warning listing failed page nums, saw ${JSON.stringify(reviewListed)}`,
    )

    const reviewPersistedDetail = await win.evaluate(async (id) => window.api.getDocument(id), reviewDocId)
    assert(reviewPersistedDetail?.ocr_status === 'completed', `Expected review normalized status persisted, saw ${JSON.stringify(reviewPersistedDetail)}`)
    assert(reviewPersistedDetail?.import_status === 'processed', `Expected review normalized import status persisted, saw ${JSON.stringify(reviewPersistedDetail)}`)
    assert(
      String(reviewPersistedDetail?.error_message || '').includes('OCR待修复')
        && String(reviewPersistedDetail?.error_message || '').includes('OCR 未成功'),
      `Expected short review warning persisted, saw ${JSON.stringify(reviewPersistedDetail)}`,
    )

    const reviewRepairPage = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr review reconcile',
      searchFields: ['title'],
      ocrNeedsRepair: true,
      limit: 10,
      offset: 0,
    }))
    assert(
      reviewRepairPage.items.some((item) => item.id === reviewDocId),
      `Genuine failed page was missing from OCR repair filter: ${JSON.stringify(reviewRepairPage)}`,
    )
    const countsWithGenuineFailure = await win.evaluate(async () => window.api.refreshLibrarySmartViewCounts())
    assert(
      Number(countsWithGenuineFailure.ocrNeedsRepair || 0) === 1,
      `Sidebar OCR repair count missed the genuine failed document: ${JSON.stringify(countsWithGenuineFailure)}`,
    )

    const repairedReviewPage = reviewDetail.pages.find((page) => page.page_num === 3)
    assert(repairedReviewPage, 'Expected page 3 to exist for manual OCR repair simulation')
    const repairedPageSaved = await win.evaluate(async (page) => {
      const text = 'manually repaired review page text'
      return window.api.updatePage(page.id, {
        ocr_text: text,
        proofed_text: text,
        ocr_result: {
          layout_result: [{
            manual_block_id: `manual-${page.id}-ocr-repair`,
            segmentation_source: 'manual',
            label: 'text',
            words: text,
            location: { left: 40, top: 40, width: 520, height: 80 },
          }],
          words_result: [{ words: text }],
        },
      })
    }, repairedReviewPage)
    assert(repairedPageSaved, 'Failed to persist manually repaired OCR page')

    const manuallyRepairedDetail = await win.evaluate(async (id) => window.api.getDocument(id), reviewDocId)
    const manuallyRepairedPage = manuallyRepairedDetail?.pages?.find((page) => page.page_num === 3)
    assert(
      manuallyRepairedPage?.ocr_status === 'completed',
      `Manual text save should complete the repaired page without a separate OCR action: ${JSON.stringify(manuallyRepairedPage)}`,
    )
    assert(
      manuallyRepairedDetail?.ocr_status === 'completed'
        && manuallyRepairedDetail?.import_status === 'processed'
        && !manuallyRepairedDetail?.error_message,
      `Manual text save should clear the document-level OCR repair state immediately: ${JSON.stringify(manuallyRepairedDetail)}`,
    )
    const repairPageAfterStaleError = await win.evaluate(async () => window.api.listDocumentsPage({
      search: 'library ocr review reconcile',
      searchFields: ['title'],
      ocrNeedsRepair: true,
      limit: 10,
      offset: 0,
    }))
    assert(
      !repairPageAfterStaleError.items.some((item) => item.id === reviewDocId),
      `Manually repaired page leaked into OCR repair filter: ${JSON.stringify(repairPageAfterStaleError)}`,
    )
    const countsAfterStaleErrorRepair = await win.evaluate(async () => window.api.refreshLibrarySmartViewCounts())
    assert(
      Number(countsAfterStaleErrorRepair.ocrNeedsRepair || 0) === 0,
      `Sidebar OCR repair count retained a manually repaired page: ${JSON.stringify(countsAfterStaleErrorRepair)}`,
    )

    await verifyZeroPagePdfRecovery(win, userDataDir, dataDir)
    await verifyTimeoutResume(app, win, userDataDir)
    console.log('Library OCR status reconcile regression passed.')
  } finally {
    await app.close()
  }
}

run()
  .then(() => {
    process.exit(0)
  })
  .catch((error) => {
    console.error('Library OCR status reconcile regression failed.')
    console.error(error)
    process.exit(1)
  })
