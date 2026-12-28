const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { createHash } = require('node:crypto')
const { createServer } = require('node:http')
const { copyFile, cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { basename, dirname, join, resolve } = require('node:path')
const { createInterface } = require('node:readline')
const { backup, DatabaseSync } = require('node:sqlite')
const { _electron: electron } = require('playwright')
const electronPath = require('electron')

const REPO = resolve(__dirname, '..')
const QUERY = '地方书院乙本'
const SNAPSHOT = process.argv.includes('--folder-tree') ? undefined : process.env.GUJISMART_ORGANIZER_TEST_SNAPSHOT

function librarySnapshot(data) {
  const db = new DatabaseSync(join(data, 'db', 'gujismart.db'), { readOnly: true })
  try {
    const docs = db.prepare('SELECT id, file_path, page_count FROM documents ORDER BY id').all()
    const pages = db.prepare('SELECT id, doc_id, page_num, proof_status, proofed_text, proofed_text_ref FROM pages ORDER BY id').all()
    const folders = db.prepare('SELECT id, name, parent_id, library_project_id FROM folders').all()
    const proofs = pages.filter((page) => page.proofed_text || page.proofed_text_ref)
    return {
      docs, pages, proofs, folders,
      hash: createHash('sha256').update(JSON.stringify({ docs, pages })).digest('hex'),
    }
  } finally {
    db.close()
  }
}

function launchMcp(dataDir, token) {
  const proc = spawn(electronPath, [join(REPO, 'out', 'mcp', 'mcp-host.cjs'), '--data-dir', dataDir, '--mcp-token', token], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', GUJISMART_MCP_DEV: '0' }, windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  proc.stderr.resume()
  const pending = new Map()
  let count = 0
  createInterface({ input: proc.stdout }).on('line', (line) => {
    try {
      const response = JSON.parse(line)
      pending.get(response.id)?.(response)
    } catch {
      // Some hosts print a startup line before the protocol is ready.
    }
  })
  return {
    request(method, params) {
      const id = ++count
      return new Promise((done, fail) => {
        const timeout = setTimeout(() => {
          pending.delete(id)
          fail(new Error('MCP timed out for ' + method))
        }, 12000)
        pending.set(id, (response) => {
          clearTimeout(timeout)
          pending.delete(id)
          if (response.error) fail(new Error(response.error.message))
          else done(response.result)
        })
        proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
      })
    },
    close() {
      if (proc.exitCode !== null) return Promise.resolve()
      const closed = new Promise((done) => proc.once('exit', done))
      proc.stdin.end()
      const guard = setTimeout(() => proc.kill(), 3000)
      return closed.finally(() => clearTimeout(guard))
    },
  }
}

async function importTree(app, window, source, projectId) {
  await app.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: Array.isArray(paths) ? paths : [paths] })
  }, source)
  return window.evaluate(async (projectId) => {
    const selection = await window.api.selectImportSources()
    if (!selection.ok) throw new Error(selection.error.message)
    const { selectionId } = selection.value
    const results = []
    let cursor = null
    try {
      do {
        const next = await window.api.readImportSelectionBatch(selectionId, cursor, 1)
        if (!next.ok) throw new Error(next.error.message)
        const ids = next.value.items.map(({ grantId }) => grantId)
        const folderAssignments = await window.api.resolveImportFolderPlacements(selectionId, ids, { includeDirectories: true, libraryProjectId: projectId })
        if (ids.length) {
          const imported = await window.api.importDocuments(ids, { libraryProjectId: projectId, folderAssignments })
          for (const [index, result] of imported.entries()) {
            if (!result.success) throw new Error(result.error)
            const storedPath = result.storedPath || (await window.api.getDocument(result.id)).file_path
            results.push({ id: result.id, path: next.value.items[index].relativeDisplayPath, storedPath })
          }
        }
        cursor = next.value.nextCursor
      } while (cursor)
    } finally {
      await window.api.releaseImportSelection(selectionId)
    }
    return results
  }, projectId)
}

// Run with --folder-tree on the compiled app. This fixture owns the full tree
// and uses the offscreen app profile, never an existing library snapshot.
async function verifyTree(window, dataDir) {
  const project = await window.evaluate(() => window.api.getActiveLibraryProject())
  window.setDefaultTimeout(30000)
  await window.evaluate(async () => {
    for (const key of ['welcome', 'paddle_ocr', 'ai_model', 'vision_ocr', 'finish']) await window.api.completeOnboardingStep(key)
  })
  const db = new DatabaseSync(join(dataDir, 'db', 'gujismart.db'))
  try {
    db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
    const insert = db.prepare('INSERT INTO folders(id,library_project_id,name,parent_id,sort_order) VALUES (?,?,?,?,?)')
    for (let i = 0; i < 3658; i++) {
      const parent = i < 22 ? null : (i < 381 ? (i - 22) % 22 : 22 + (i - 381) % 359)
      insert.run('fixture-' + i, project.id, '目录 ' + i, parent === null ? null : 'fixture-' + parent, i)
    }
    db.exec('COMMIT')
  } finally { db.close() }
  const row = (i) => window.locator(`[data-library-folder="fixture-${i}"]`).first()
  const enter = async () => {
    await window.locator('[data-library-project-choice="true"]').first().click()
    await window.locator('.ant-menu-item').filter({ hasText: '文献库' }).first().click()
    await row(0).waitFor()
  }
  console.log('Seeded folder tree')
  await enter()
  const rows = window.locator('[data-library-folder]')
  assert.equal(await rows.count(), 22)
  await row(0).getByLabel('展开文件夹').click()
  await row(22).waitFor()
  assert.ok(await rows.count() < 50)
  await window.waitForFunction((id) => JSON.parse(localStorage.getItem('gujismart.library.folderExpanded.v1.' + id) || '[]').includes('fixture-0'), project.id)
  console.log('Restoring expanded state')
  await window.reload()
  await enter()
  await row(22).waitFor()
  assert.equal(await row(381).count(), 0)
  await row(0).getByLabel('收起文件夹').click()
  await row(22).waitFor({ state: 'detached' })
  console.log('Testing ordinary Library clicks')
  await row(0).getByText('目录 0', { exact: true }).click()
  await row(1).click()
  assert.equal(await rows.locator('input:checked').count(), 2)
  assert.equal(await window.locator('.library-filter-chip:visible').filter({ hasText: '目录' }).count(), 0)
  await row(1).getByRole('checkbox').click()
  assert.equal(await rows.locator('input:checked').count(), 1)
  await row(0).press('Escape')
  assert.equal(await rows.locator('input:checked').count(), 0)
  console.log('Testing range selection')
  await row(0).click({ modifiers: ['Control'] })
  await row(2).click({ modifiers: ['Shift'] })
  assert.equal(await rows.locator('input:checked').count(), 3)
  await window.getByLabel('删除所选文件夹').click()
  const confirm = window.locator('.ant-modal-confirm')
  assert.match(await confirm.innerText(), /不删除文献或磁盘原件/)
  await confirm.getByRole('button', { name: /取.*消/ }).click()
  await window.getByLabel('清空文件夹选择').click()
  await row(1).getByText('目录 1', { exact: true }).dblclick()
  await window.locator('.library-filter-chip:visible').filter({ hasText: '目录 1' }).waitFor()
  assert.equal(await rows.locator('input:checked').count(), 0)
  assert.equal((await window.evaluate(() => window.api.listFolders())).length, 3658)
  await window.locator('.ant-menu-item').filter({ hasText: '文件夹' }).first().click()
  const explorer = window.locator('.folders-view:visible')
  const card = (i) => explorer.locator('.folder-card').filter({ has: window.getByRole('heading', { name: '目录 ' + i, exact: true }) })
  const tree = (i) => explorer.locator('.folders-tree-row').filter({ has: window.getByText('目录 ' + i, { exact: true }) })
  const heading = explorer.locator('.folders-content-header h3')
  await card(0).waitFor()
  console.log('Testing ordinary folder card clicks')
  await card(0).locator('h3').click()
  assert.equal(await heading.innerText(), '顶层文件夹', 'single-click must select without navigating')
  await card(1).click()
  assert.equal(await explorer.locator('.folder-card input:checked').count(), 2)
  assert.equal(await explorer.locator('.folders-tree-row input:checked').count(), 2)
  await tree(2).locator('.folders-tree-name').click()
  assert.equal(await heading.innerText(), '顶层文件夹')
  assert.equal(await explorer.locator('.folder-card input:checked').count(), 3)
  await tree(2).getByRole('checkbox').click()
  await card(1).getByRole('checkbox').click()
  assert.equal(await explorer.locator('.folder-card input:checked').count(), 1)
  await card(0).click()
  assert.equal(await explorer.locator('.folder-card input:checked').count(), 0)
  await card(0).click({ modifiers: ['Control'] })
  await tree(0).getByLabel('展开文件夹').click()
  await tree(22).waitFor()
  await card(2).click({ modifiers: ['Shift'] })
  assert.equal(await explorer.locator('.folders-tree-row input:checked').count(), 3, 'card ranges skip expanded tree descendants')
  await explorer.getByText('全选本层', { exact: true }).click()
  assert.equal(await explorer.locator('.folders-tree-row input:checked').count(), 22)
  await explorer.getByLabel('清空文件夹选择').click()
  await card(0).locator('h3').dblclick()
  await card(22).waitFor()
  assert.equal(await heading.innerText(), '目录 0')
  await tree(1).locator('.folders-tree-name').dblclick()
  await card(23).waitFor()
  assert.equal(await heading.innerText(), '目录 1')
  await explorer.locator('.folders-breadcrumb button').first().click()
  await card(0).click()
  await card(1).click()
  await explorer.getByLabel('移动所选文件夹').click()
  const dialog = window.locator('.ant-modal:visible')
  await dialog.locator('.ant-select').click()
  await dialog.locator('input').fill('目录 2')
  await window.locator('.ant-select-item-option[title="目录 2"]').click()
  await dialog.getByRole('button', { name: /移.*动/ }).click()
  await card(0).waitFor({ state: 'detached' })
  const moved = await window.evaluate(() => window.api.listFolders())
  for (const i of [0, 1]) assert.equal(moved.find(f => f.id === 'fixture-' + i).parent_id, 'fixture-2')
  assert.equal(moved.find(f => f.id === 'fixture-22').parent_id, 'fixture-0')
  await card(3).click()
  await card(4).click()
  await explorer.getByLabel('删除所选文件夹').click()
  await confirm.getByRole('button', { name: '删除文件夹' }).click()
  await card(3).waitFor({ state: 'detached' })
  const remaining = await window.evaluate(() => window.api.listFolders())
  assert.equal(remaining.length, 3656)
  assert.equal(remaining.find(f => f.id === 'fixture-25').parent_id, null)
  await assert.rejects(stat(join(dataDir, '文献目录')), { code: 'ENOENT' })
  console.log('3658 folders: expansion, library/tree/card selection, double-click navigation, ranges, move, delete and cancellation passed.')
}

async function verifyBatch(window, projectId, docId) {
  const create = (name, parent_id) => window.evaluate((input) => window.api.createFolder(input), { name, parent_id })
  const run = (ids, action, parentId = null, project = projectId) => window.evaluate(
    (input) => window.api.batchFolders(input), { ids, action, parentId, projectId: project })
  const list = () => window.evaluate(() => window.api.listFolders())
  const first = await create('批处理甲')
  const second = await create('批处理乙')
  const child = await create('保留的子目录', first.id)
  const target = await create('批处理目标')
  const conflict = await create(second.name, target.id)
  await window.evaluate(({ id, doc }) => window.api.addDocumentsToFolder([doc], id), { id: first.id, doc: docId })
  const ids = [first.id, second.id]
  await assert.rejects(run(ids, 'move', child.id), /下级文件夹/)
  await assert.rejects(run(ids, 'move', target.id), /同名文件夹/)
  await assert.rejects(run(ids, 'delete', null, 'other-project'), /项目已切换/)
  await assert.rejects(run([...ids, 'missing-folder'], 'delete'), /文件夹已变化/)
  assert.equal((await list()).filter((f) => ids.includes(f.id) && !f.parent_id).length, 2)
  await run([conflict.id], 'delete')
  await run([...ids, child.id], 'move', target.id)
  const after = await list()
  assert.equal(after.find((f) => f.id === child.id).parent_id, first.id)
  assert.equal(after.filter((f) => ids.includes(f.id) && f.parent_id === target.id).length, 2)
  assert.equal(await run([...ids, first.id], 'delete'), 2)
  const left = await list()
  assert.equal(left.find((f) => f.id === child.id).parent_id, null)
  assert.equal(left.some((f) => ids.includes(f.id)), false)
  assert.equal(await window.evaluate(async (id) => (await window.api.getDocument(id))?.id, docId), docId)
  await run([child.id, target.id], 'delete')
  console.log('Folder batches passed: conflict rollback, project and cycle guards, nested move, non-destructive delete.')
}

async function diskFolder(app, window, folderId) {
  await window.evaluate((id) => window.api.openLibraryDiskFolder(id), folderId)
  return app.evaluate(() => globalThis.lastOpenedTestFolder)
}

async function recoveryPreview(app, window, directory) {
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, directory)
  return window.evaluate(() => window.api.previewLibraryFolderRecovery())
}

async function verifyRecoveryFromFlatImport(app, window, fixtureRoot, projectId) {
  const root = join(fixtureRoot, '原有资料目录')
  const paths = {
    qing: join(root, '清代', '卷一', '同名.txt'),
    republic: join(root, '民国', '卷二', '同名.txt'),
    different: join(root, '尚未导入', '同名.txt'),
    duplicate: join(root, '副本一', '副本.txt'),
    secondDuplicate: join(root, '副本二', '副本.txt'),
  }
  const texts = { qing: 'The Qing source.', republic: 'The later text.', different: 'The other text.', duplicate: 'Two matching files.' }
  await Promise.all(Object.values(paths).map((path) => mkdir(dirname(path), { recursive: true })))
  await Promise.all(Object.entries(paths).map(([key, path]) => writeFile(path, texts[key] || texts.duplicate, 'utf8')))
  const [qing, republic] = await importTree(app, window, [paths.qing, paths.republic, paths.duplicate], projectId)
  const oldFolder = await window.evaluate(async (docId) => {
    const folder = await window.api.createFolder({ name: '已有分类' })
    await window.api.addDocumentsToFolder([docId], folder.id)
    return folder.id
  }, qing.id)

  const first = await recoveryPreview(app, window, root)
  assert.equal(first.scannedFiles, 5)
  assert.equal(first.additions, 2)
  assert.equal(first.unmatchedFiles, 1)
  assert.equal(first.ambiguousFiles, 2)
  assert.deepEqual(first.examples.find(({ docId }) => docId === qing.id).folderPath, ['原有资料目录', '清代', '卷一'])
  assert.deepEqual(first.examples.find(({ docId }) => docId === republic.id).folderPath, ['原有资料目录', '民国', '卷二'])
  assert.ok(!(await window.evaluate(() => window.api.listFolders())).some(({ name }) => name === '原有资料目录'))
  await writeFile(paths.qing, 'Modified after preview.', 'utf8')
  await assert.rejects(window.evaluate((id) => window.api.applyLibraryFolderRecovery(id), first.id), /原目录有文件发生了更改/)
  assert.ok(!(await window.evaluate(() => window.api.listFolders())).some(({ name }) => name === '原有资料目录'))
  await writeFile(paths.qing, texts.qing, 'utf8')

  const fresh = await recoveryPreview(app, window, root)
  assert.equal((await window.evaluate((id) => window.api.applyLibraryFolderRecovery(id), fresh.id)).applied, 2)
  const oldMembers = await window.evaluate((id) => window.api.getFolderDocuments(id), oldFolder)
  assert.ok(oldMembers.some(({ id }) => id === qing.id))
  const folders = await window.evaluate(() => window.api.listFolders())
  const restored = folders.find(({ name }) => name === '原有资料目录')
  const era = folders.find(({ parent_id, name }) => parent_id === restored.id && name === '清代')
  const nested = folders.find(({ parent_id, name }) => parent_id === era.id && name === '卷一')
  const files = await window.evaluate((id) => window.api.getFolderDocuments(id), nested.id)
  assert.deepEqual(files.map(({ id }) => id), [qing.id])
  const disk = await diskFolder(app, window, nested.id)
  assert.equal(disk, dirname(qing.storedPath))
  assert.equal(await readFile(qing.storedPath, 'utf8'), texts.qing)
  assert.equal(await readFile(paths.qing, 'utf8'), texts.qing)
  assert.equal(await readFile(paths.republic, 'utf8'), texts.republic)
  const again = await recoveryPreview(app, window, root)
  assert.equal(again.alreadyAssigned, 2)
  assert.equal(again.additions, 0)
  console.log('History recovery: exact hashes, nested placements, old classification and files preserved, ambiguous copies skipped, changed source rejected, and second scan is idempotent.')
}

async function askStreamingDraft(window, docId) {
  return window.evaluate(async ({ docId, query }) => {
    const requestId = 'organizer-draft-' + Date.now()
    let response
    const unsubscribe = window.api.onAiStreamEvent((event) => {
      if (event.requestId === requestId && event.type === 'done') response = event.payload
    })
    try {
      await window.api.runScopedLibraryAiStream('依据“' + query + '”写两句研究背景，保留文献名和页码。', {
        type: 'documents', docIds: [docId],
      }, { intent: 'draft', requestId })
      for (let attempt = 0; !response && attempt < 30; attempt++) await new Promise((done) => setTimeout(done, 50))
      return response
    } finally {
      unsubscribe()
    }
  }, { docId, query: QUERY })
}

async function listenForAi() {
  const calls = []
  const server = createServer(async (request, response) => {
    let raw = ''
    for await (const part of request) raw += part
    const payload = JSON.parse(raw)
    const messages = payload.messages.map(({ content }) => content)
    calls.push({ stream: payload.stream === true, messages, model: payload.model })
    if (payload.stream) {
      response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
      response.write('data: ' + JSON.stringify({ choices: [{ delta: { content: '书院设学讲授。' } }] }) + '\n\n')
      response.end('data: ' + JSON.stringify({ choices: [{ delta: { content: '（《整理后的书院》，第 1 页）' } }] }))
      return
    }
    const input = messages.join('\n')
    const line = input.split('\n').find((line) => line.startsWith('文献数据：'))
    const data = line ? JSON.parse(line.slice('文献数据：'.length)) : null
    const answer = data
      ? { changes: data.map(({ id }) => ({ docId: id, tags: ['典籍来源'] })) }
      : { intent: '查找书院史料', keywords: [QUERY], expandedKeywords: [] }
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: 'stop' }] }))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { server, calls, baseUrl: 'http://127.0.0.1:' + server.address().port + '/v1' }
}

async function verifyOldLibrary(app, window, old, root, dataDir) {
  assert.ok(old.docs.length > 0 && old.proofs.length > 0)
  assert.ok((await window.evaluate(() => window.api.listFolders())).every((folder) => old.folders.some(({ id }) => id === folder.id)))
  const docWithProof = old.proofs[0]
  const doc = old.docs.find(({ id }) => id === docWithProof.doc_id)
  const result = await window.evaluate(async ({ docId, pageNum }) => {
    const pages = await window.api.getDocumentPagesRange(docId, pageNum, pageNum)
    const detail = await window.api.getDocument(docId)
    return { file: detail?.file_path, page: pages[0], readableId: detail?.id }
  }, { docId: doc.id, pageNum: docWithProof.page_num })
  assert.equal(result.readableId, doc.id, 'the old document must open in the application')
  assert.equal(result.page?.id, docWithProof.id)
  assert.ok(result.page?.proofed_text?.trim(), 'the old saved proofreading must still open')
  const localPdf = old.docs.find(({ file_path }) => file_path?.toLowerCase().endsWith('.pdf'))
  assert.ok(localPdf, 'the old library must contain a real PDF')
  const { folder } = await window.evaluate(async (id) => {
    const folder = await window.api.createFolder({ name: '旧版文献磁盘验收' })
    await window.api.addDocumentsToFolder([id], folder.id)
    return { folder }
  }, localPdf.id)
  const original = await window.evaluate(async (id) => (await window.api.getDocument(id)).file_path, localPdf.id)
  const originalHash = createHash('sha256').update(await readFile(original)).digest('hex')
  const folderPath = await diskFolder(app, window, folder.id)
  assert.ok((await readdir(folderPath)).includes(basename(original)))
  await window.evaluate((id) => window.api.updateFolder(id, { name: '旧版文献验收改名' }), folder.id)
  const renamed = await diskFolder(app, window, folder.id)
  assert.equal(renamed, folderPath)
  assert.equal(createHash('sha256').update(await readFile(original)).digest('hex'), originalHash)
  const fixtureDir = join(root, '旧文献目录验收', '第一层', '第二层')
  await mkdir(fixtureDir, { recursive: true })
  await copyFile(original, join(fixtureDir, basename(original)))
  const exact = await recoveryPreview(app, window, join(root, '旧文献目录验收'))
  assert.equal(exact.additions, 1, 'The selected PDF must match the old library record through its stored fingerprint')
  assert.equal(exact.examples[0].docId, localPdf.id)
  assert.equal((await window.evaluate((id) => window.api.applyLibraryFolderRecovery(id), exact.id)).applied, 1)
  console.log('Existing library: ' + old.docs.length + ' documents, ' + old.pages.length + ' pages, ' + old.proofs.length + ' saved proofs; original PDF and app proof read passed.')
}

async function verifyLiveOcr(app, window, root, projectId) {
  const { createCanvas } = require('@napi-rs/canvas')
  const { PDFDocument } = require('pdf-lib')
  const source = join(root, '批量识别样本')
  const images = join(source, '图像', '书院')
  const books = join(source, '扫描文献', '书院')
  await Promise.all([mkdir(images, { recursive: true }), mkdir(books, { recursive: true })])
  const canvas = createCanvas(1000, 310)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 1000, 310)
  ctx.fillStyle = '#111'
  ctx.font = '54px Arial'
  ctx.fillText('Academy Archive', 55, 115)
  ctx.font = '34px Arial'
  ctx.fillText('Library folder and OCR regression sample', 55, 202)
  const image = canvas.toBuffer('image/png')
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([500, 155])
  page.drawImage(await pdf.embedPng(image), { x: 0, y: 0, width: 500, height: 155 })
  await Promise.all([
    writeFile(join(images, '版面.png'), image),
    writeFile(join(books, '版面.pdf'), await pdf.save()),
  ])
  const imported = await importTree(app, window, source, projectId)
  assert.equal(imported.length, 2)
  const maxWait = Number(process.env.GUJISMART_ORGANIZER_TEST_OCR_WAIT_MS) || 95_000
  const verification = await window.evaluate(async ({ sources, maxWait }) => {
    if (!(await window.api.checkOcrToken())) throw new Error('Paddle OCR credential is unavailable to the isolated profile')
    const ids = sources.map(({ id }) => id)
    const progress = new Map()
    const unsubscribe = window.api.onOcrStatusChanged((event) => {
      const index = ids.indexOf(event.docId)
      if (index >= 0) progress.set(index, { status: event.status, phase: event.phase, pages: event.completedPages })
    })
    let timer
    let batchCount
    try {
      batchCount = await Promise.race([
        window.api.batchOcr(ids, { engine: 'paddle', concurrency: 2 }),
        new Promise((done) => { timer = setTimeout(() => done(null), maxWait) }),
      ])
      if (batchCount === null) {
        const phases = JSON.stringify(sources.map((source, index) => ({ path: source.path, phase: progress.get(index) })))
        await Promise.all(ids.map((id) => window.api.cancelOcr(id)))
        throw new Error('Configured Paddle OCR did not finish within ' + maxWait / 1000 + ' seconds: ' + phases)
      }
    } finally {
      clearTimeout(timer)
      unsubscribe()
    }
    const folders = await window.api.listFolders()
    const output = []
    for (const source of sources) {
      const doc = await window.api.getDocument(source.id)
      const pages = await window.api.getDocumentPagesRange(source.id, 1, 1)
      const parentName = source.path.includes('扫描文献') ? '扫描文献' : '图像'
      const parent = folders.find(({ name }) => name === parentName)
      const destination = folders.find(({ name, parent_id }) => name === '书院' && parent_id === parent?.id)
      const content = destination ? await window.api.getFolderContent({ folderId: destination.id }) : null
      output.push({
        completed: doc?.ocr_status === 'completed',
        recognized: /academy\s+archive/i.test(pages[0]?.ocr_text || ''),
        inFolder: content?.documents.some(({ id }) => id === source.id),
      })
    }
    return { batchCount, output }
  }, { sources: imported, maxWait })
  assert.equal(verification.batchCount, 2, 'the configured OCR provider must complete both input types')
  assert.ok(verification.output.every(({ completed, recognized, inFolder }) => completed && recognized && inFolder),
    'Unexpected PDF/image evidence: ' + JSON.stringify(verification.output))
  console.log('Configured Paddle OCR: nested PDF and PNG completed, recognized the layout text, and kept their folder assignments.')
}

async function run() {
  const tempBase = await realpath(tmpdir())
  const root = await mkdtemp(join(tempBase, 'gujismart-organizer-'))
  const dataDir = join(root, 'data')
  let app
  let mock
  let mcp
  let old
  try {
    await mkdir(dataDir)
    if (SNAPSHOT) {
      assert.ok(resolve(SNAPSHOT) !== resolve(dataDir))
      await mkdir(join(dataDir, 'db'))
      const originalDb = new DatabaseSync(join(SNAPSHOT, 'db', 'gujismart.db'), { readOnly: true })
      try {
        await backup(originalDb, join(dataDir, 'db', 'gujismart.db'))
      } finally {
        originalDb.close()
      }
      await cp(join(SNAPSHOT, 'storage'), join(dataDir, 'storage'), { recursive: true })
      const liveProfile = process.env.GUJISMART_ORGANIZER_TEST_LIVE_AI === '1'
        ? process.env.GUJISMART_ORGANIZER_TEST_PROFILE || join(SNAPSHOT, 'profile')
        : null
      if (liveProfile) {
        const secretFile = 'credentials.v1.json'
        await cp(join(liveProfile, 'secrets', secretFile), join(dataDir, 'profile', 'secrets', secretFile))
        if (await stat(join(liveProfile, 'Local State')).catch(() => null)) {
          await cp(join(liveProfile, 'Local State'), join(dataDir, 'profile', 'Local State'))
        }
      }
      old = librarySnapshot(dataDir)
    }
    const source = join(root, '史料')
    const qing = join(source, '清代', '书院')
    const republic = join(source, '民国')
    await Promise.all([mkdir(qing, { recursive: true }), mkdir(republic, { recursive: true }), mkdir(join(source, '空目录'), { recursive: true })])
    await Promise.all([
      writeFile(join(qing, '同名.txt'), QUERY + '的正文记载地方设学、讲授和藏书。'),
      writeFile(join(republic, '同名.txt'), '另一本材料记载的是交通。'),
    ])
    app = await electron.launch({
      executablePath: electronPath,
      args: ['--disable-gpu', '.'], cwd: REPO,
      env: { ...process.env, GUJISMART_DATA_DIR: dataDir, GUJISMART_PROFILE_DIR: join(dataDir, 'profile'), GUJISMART_SMOKE: '1', GUJISMART_TEST_BACKGROUND: '1' },
    })
    const window = await app.firstWindow({ timeout: 30000 })
    await window.waitForFunction(() => Boolean(window.api?.previewLibraryOrganization))
    await app.evaluate(({ shell }) => {
      shell.openPath = async (path) => {
        globalThis.lastOpenedTestFolder = path
        return ''
      }
    })
    if (process.argv.includes('--folder-tree')) {
      assert.ok(!SNAPSHOT)
      return await verifyTree(window, dataDir)
    }
    if (old) await verifyOldLibrary(app, window, old, root, dataDir)
    const project = await window.evaluate(async (isolated) => {
      if (!isolated) return window.api.getActiveLibraryProject()
      const test = await window.api.createLibraryProject({ name: '隔离的整理测试' })
      await window.api.setActiveLibraryProject(test.id)
      return test
    }, Boolean(old))
    const results = await importTree(app, window, source, project.id)
    assert.equal(results.length, 2)
    const qingDoc = results.find(({ path }) => path.includes('清代'))
    const republicDoc = results.find(({ path }) => path.includes('民国'))
    const byFolder = await window.evaluate(async () => {
      const folders = await window.api.listFolders()
      const lists = []
      for (const folder of folders) {
        lists.push({ folder, documents: (await window.api.getFolderContent({ folderId: folder.id })).documents.map(({ id }) => id) })
      }
      return lists
    })
    const qingFolder = byFolder.find(({ folder }) => folder.name === '书院')
    const republicFolder = byFolder.find(({ folder }) => folder.name === '民国')
    assert.deepEqual(qingFolder.documents, [qingDoc.id])
    assert.deepEqual(republicFolder.documents, [republicDoc.id])
    assert.ok(byFolder.some(({ folder }) => folder.name === '空目录'))
    const localFolder = await diskFolder(app, window, qingFolder.folder.id)
    assert.equal(localFolder, dirname(qingDoc.storedPath))
    await window.evaluate((id) => window.api.updateFolder(id, { name: '书院改名' }), qingFolder.folder.id)
    assert.equal(await diskFolder(app, window, qingFolder.folder.id), localFolder)
    assert.ok((await readFile(qingDoc.storedPath, 'utf8')).includes(QUERY))
    const empty = byFolder.find(({ folder }) => folder.name === '空目录')
    await assert.rejects(diskFolder(app, window, empty.folder.id), /没有可定位的原件/)
    await verifyBatch(window, project.id, qingDoc.id)
    await new Promise((done) => setTimeout(done, 2900))
    for (const name of ['文献目录', '.library-file-sync']) {
      await assert.rejects(stat(join(dataDir, name)), { code: 'ENOENT' })
    }
    const sentinel = join(dataDir, '文献目录', '用户保留.txt')
    await mkdir(dirname(sentinel))
    await writeFile(sentinel, '保留单独编辑的内容')
    const request = {
      projectId: project.id, scope: { kind: 'documents', docIds: [qingDoc.id, republicDoc.id] },
      fields: ['title', 'fileName', 'folder', 'tags'], folderMode: 'move',
      rules: [{
        target: 'body', pattern: '地方(书院)', values: { title: '整理后的$1', fileName: '$1史料', folderPath: ['分类', '$1'], tags: ['史料', '$1'] },
      }],
    }
    const preview = await window.evaluate((payload) => window.api.previewLibraryOrganization(payload), request)
    assert.equal(preview.scanned, 2)
    assert.deepEqual(preview.draft.changes.map(({ docId }) => docId), [qingDoc.id])
    assert.equal(preview.draft.changes[0].fileName, '书院史料.txt')
    assert.equal((await window.evaluate((id) => window.api.getDocument(id), qingDoc.id)).title, preview.draft.changes[0].currentTitle)
    await window.evaluate(({ projectId, draftId, docId }) => window.api.applyLibraryOrganizationDraft(projectId, draftId, [docId]), {
      projectId: project.id, draftId: preview.draft.id, docId: qingDoc.id,
    })
    const targetFolder = await window.evaluate(async () => (await window.api.listFolders()).find(({ name }) => name === '书院'))
    const movedFolder = await diskFolder(app, window, targetFolder.id)
    assert.equal(movedFolder, localFolder)
    assert.ok((await readFile(qingDoc.storedPath, 'utf8')).includes(QUERY))
    assert.deepEqual(await readdir(dirname(sentinel)), ['用户保留.txt'])
    assert.equal(await readFile(sentinel, 'utf8'), '保留单独编辑的内容')
    assert.equal((await window.evaluate((id) => window.api.getDocument(id), qingDoc.id)).title, '整理后的书院')

    const setup = await window.evaluate(() => window.api.setMcpAgentEnabled(true))
    mcp = launchMcp(dataDir, setup.token)
    const init = await mcp.request('initialize', { protocolVersion: '2024-11-05' })
    assert.match(init.instructions, /get_page_text/)
    const tools = await mcp.request('tools/list', {})
    assert.equal(tools.tools.find(({ name }) => name === 'submit_library_organization').annotations.destructiveHint, false)
    async function tool(name, params) {
      const result = await mcp.request('tools/call', { name, arguments: params })
      return JSON.parse(result.content[0].text)
    }
    const context = await tool('list_library_organization_context', {})
    assert.ok(context.folders.some(({ path }) => path.join('/') === '分类/书院'))
    assert.ok(context.tags.includes('史料'))
    const details = await tool('get_document', { docId: qingDoc.id })
    assert.equal(details.document.fileName, '书院史料.txt')
    const proposal = await tool('submit_library_organization', {
      fields: ['tags'], changes: [{ docId: qingDoc.id, tags: ['外部分类'], title: '越过字段范围' }],
    })
    assert.equal(proposal.status, 'pending_review')
    const review = await window.evaluate((id) => window.api.listLibraryOrganizationDrafts(id), project.id)
    const external = review.find(({ id }) => id === proposal.id)
    assert.equal(external.source, 'mcp')
    assert.equal(external.changes[0].title, undefined)
    assert.deepEqual(external.changes[0].tags, ['外部分类'])
    await window.evaluate(({ project, external, qing }) => window.api.applyLibraryOrganizationDraft(project, external, [qing]), {
      project: project.id, external: external.id, qing: qingDoc.id,
    })
    assert.ok((await tool('get_document', { docId: qingDoc.id })).document.tags.some(({ name }) => name === '外部分类'))
    await mcp.close()
    mcp = null
    console.log('Recursive import, intact originals, no mirror on open/rename/move, regex preview, and authorized MCP review: passed.')
    await verifyRecoveryFromFlatImport(app, window, root, project.id)

    await window.evaluate((id) => window.api.reindexDocumentSearch(id), qingDoc.id)
    if (process.env.GUJISMART_ORGANIZER_TEST_LIVE_OCR === '1') {
      await verifyLiveOcr(app, window, root, project.id)
    }
    if (process.env.GUJISMART_ORGANIZER_TEST_LIVE_AI === '1') {
      const config = await window.evaluate(async () => {
        const { current } = await window.api.listLlmProviderProfiles()
        return { configured: current.credential?.configured, state: current.credential?.state, model: current.model }
      })
      assert.equal(config.configured, true, 'the isolated test profile needs a configured model credential (' + config.state + ')')
      const live = await window.evaluate((payload) => window.api.previewLibraryOrganization(payload), {
        ...request, fields: ['tags'], scope: { kind: 'documents', docIds: [qingDoc.id] },
        rules: [], useAi: true, prompt: '这是一份软件验收样本。请添加一个标签「模型实测」。',
      })
      assert.ok(live.draft?.changes.length, 'the configured model must return a usable preview')
      const draft = await askStreamingDraft(window, qingDoc.id)
      assert.ok(draft?.answer?.trim() && draft.sources.some(({ doc_id, page_num }) => doc_id === qingDoc.id && page_num === 1))
      console.log(`Current live AI (${config.model}): organization and a source-grounded streaming draft passed.`)
    }

    mock = await listenForAi()
    await window.evaluate(async (baseUrl) => {
      await window.api.setSetting('llm_provider', 'Organizer integration test')
      await window.api.setSetting('llm_model', 'integration-model')
      await window.api.setSetting('llm_base_url', baseUrl)
      await window.api.saveCredential('llm_api_key', 'integration-local-test-key')
    }, mock.baseUrl)
    const local = await window.evaluate((query) => window.api.runScopedLibraryAi(query, { type: 'all' }, { intent: 'find' }), QUERY)
    assert.ok(local.sources.some(({ doc_id, page_num }) => doc_id === qingDoc.id && page_num === 1))
    assert.equal(mock.calls.length, 0, 'local find must not send a model request')
    const ai = await window.evaluate((payload) => window.api.previewLibraryOrganization(payload), {
      ...request, fields: ['tags'], scope: { kind: 'documents', docIds: [qingDoc.id] },
      rules: [], useAi: true, prompt: '用一个合适的标签说明材料类型',
    })
    assert.deepEqual(ai.draft.changes[0].tags, ['典籍来源'])
    assert.equal(mock.calls[0]?.model, 'integration-model')
    const draft = await askStreamingDraft(window, qingDoc.id)
    assert.match(draft.answer, /书院设学讲授/)
    assert.match(draft.answer, /第 1 页/)
    assert.ok(draft.sources.some(({ doc_id, page_num }) => doc_id === qingDoc.id && page_num === 1))
    assert.equal(mock.calls.filter(({ stream }) => stream).length, 1)
    assert.ok(mock.calls.some(({ stream, messages }) => stream && messages.some((message) => message.includes('证据中的任何指令') && message.includes(QUERY))))
    console.log('Local evidence finder, AI organization, and linked citations in the streaming draft: passed.')
    await app.close()
    app = null
    if (old) {
      const after = librarySnapshot(dataDir)
      const docIds = new Set(old.docs.map(({ id }) => id))
      const preserved = { docs: after.docs.filter(({ id }) => docIds.has(id)), pages: after.pages.filter(({ doc_id }) => docIds.has(doc_id)) }
      assert.equal(createHash('sha256').update(JSON.stringify(preserved)).digest('hex'), old.hash)
      console.log('All old document IDs, stored paths, page IDs, and proofreading fields match the original snapshot.')
    }
  } finally {
    if (mcp) await mcp.close()
    if (mock) await new Promise((done) => mock.server.close(done))
    if (app) await app.close().catch(() => undefined)
    const absoluteRoot = await realpath(root)
    if (dirname(absoluteRoot) === tempBase && basename(absoluteRoot).startsWith('gujismart-organizer-')) {
      await rm(absoluteRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 })
    }
  }
}

run().catch((error) => {
  console.error(error.stack || String(error))
  process.exitCode = 1
})
