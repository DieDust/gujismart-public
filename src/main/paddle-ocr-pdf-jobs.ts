import { createHash } from 'crypto'
import { stat } from 'fs/promises'
import { queryAll, queryOne, runAsync } from './database'

export interface PaddlePdfJobLayout {
  sourcePageIndexes: number[]
  resultPageIndexes?: number[]
  uploadPageCount?: number
  fullFileUpload?: boolean
}

export interface PaddlePdfJobReceipt {
  jobId: string
  tokenKey: string
  layout: PaddlePdfJobLayout
}

export interface PaddlePdfJobScope {
  docId: string
  inputKey: string
}

// Keep a local recovery window even when the provider has no documented
// retention period. The provider's explicit not-found response takes priority.
const RECEIPT_RETENTION_MS = 7 * 24 * 60 * 60_000

export function hasPendingPaddlePdfJob(docId: string): boolean {
  return Boolean(queryOne('SELECT 1 FROM paddle_ocr_pdf_jobs WHERE doc_id = ? AND accepted_at >= ? LIMIT 1',
    [docId, Date.now() - RECEIPT_RETENTION_MS]))
}

export async function getPaddlePdfJobScope(
  docId: string, filePath: string, model: string, requestOptions: unknown,
): Promise<PaddlePdfJobScope> {
  const info = await stat(filePath, { bigint: true })
  const source = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].map(String)
  if (info.ino === 0n) source.push(filePath)
  const inputKey = createHash('sha256').update(JSON.stringify([source, model, requestOptions])).digest('hex')
  return { docId, inputKey }
}

function isPageIndexList(value: unknown): value is number[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 1000
    && value.every((pageIndex) => Number.isSafeInteger(pageIndex) && pageIndex >= 0)
    && new Set(value).size === value.length
}

export function listPaddlePdfJobReceipts(scope: PaddlePdfJobScope): PaddlePdfJobReceipt[] {
  const rows = queryAll<{ token_key: string; job_id: string; chunk_json: string }>(
    `SELECT token_key, job_id, chunk_json FROM paddle_ocr_pdf_jobs
     WHERE doc_id = ? AND input_key = ? AND accepted_at >= ? ORDER BY accepted_at DESC`,
    [scope.docId, scope.inputKey, Date.now() - RECEIPT_RETENTION_MS],
  )
  const receipts: PaddlePdfJobReceipt[] = []
  for (const row of rows) {
    try {
      const layout = JSON.parse(row.chunk_json) as PaddlePdfJobLayout
      if (!layout || !isPageIndexList(layout.sourcePageIndexes)) continue
      if (layout.resultPageIndexes !== undefined && !isPageIndexList(layout.resultPageIndexes)) continue
      receipts.push({ tokenKey: row.token_key, jobId: row.job_id, layout })
    } catch {
      // Malformed recovery metadata cannot be used to assign page results.
    }
  }
  return receipts
}

export async function rememberPaddlePdfJob(scope: PaddlePdfJobScope, receipt: PaddlePdfJobReceipt): Promise<void> {
  if (!isPageIndexList(receipt.layout.sourcePageIndexes)) return
  await runAsync(
    `INSERT OR IGNORE INTO paddle_ocr_pdf_jobs (doc_id, input_key, token_key, job_id, chunk_json, accepted_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [scope.docId, scope.inputKey, receipt.tokenKey, receipt.jobId, JSON.stringify(receipt.layout), Date.now()],
    { maxWaitMs: 20_000, activity: false },
  )
}

export async function finishPaddlePdfJob(scope: PaddlePdfJobScope, receipt: PaddlePdfJobReceipt): Promise<void> {
  await runAsync('DELETE FROM paddle_ocr_pdf_jobs WHERE doc_id = ? AND input_key = ? AND token_key = ? AND job_id = ?',
    [scope.docId, scope.inputKey, receipt.tokenKey, receipt.jobId], { maxWaitMs: 5000, activity: false })
}

export async function pruneOldPaddleOcrReceipts(): Promise<void> {
  const cutoff = Date.now() - RECEIPT_RETENTION_MS
  await runAsync('DELETE FROM paddle_ocr_pdf_jobs WHERE rowid IN (SELECT rowid FROM paddle_ocr_pdf_jobs WHERE accepted_at < ? LIMIT 256)',
    [cutoff], { maxWaitMs: 1500, activity: false })
  await runAsync('DELETE FROM paddle_ocr_usage_receipts WHERE rowid IN (SELECT rowid FROM paddle_ocr_usage_receipts WHERE counted_at < ? LIMIT 512)',
    [cutoff - RECEIPT_RETENTION_MS], { maxWaitMs: 1500, activity: false })
}
