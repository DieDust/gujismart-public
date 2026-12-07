import { nanoid } from 'nanoid'
import type { BatchOcrOptions, TaskClaim } from '../shared/types'
import { queryAll, queryOne, run, scheduleDatabaseSave, transaction, transactionAsync } from './database'
import {
  appendTaskItems,
  bridgeLegacyBatchQueue,
  claimTaskItem,
  completeTaskItem,
  createTaskJob,
  failTaskItem,
  heartbeatTaskLease,
  cancelTaskJob,
  pauseTaskJob,
  releaseTaskItemLease,
  retryTaskItem,
  resumeTaskJob,
} from './task-scheduler'

const DEFAULT_LEASE_MS = 10 * 60 * 1000
const MAX_HEARTBEAT_INTERVAL_MS = 20_000
const APPEND_BATCH_SIZE = 200
interface ActiveBatchClaim {
  claim: TaskClaim
  timer?: ReturnType<typeof setTimeout>
  onLeaseLost?: () => void
}

const activeClaims = new Map<string, ActiveBatchClaim>()

function clearActiveClaim(legacyItemId: string): void {
  const timer = activeClaims.get(legacyItemId)?.timer
  if (timer) clearTimeout(timer)
  activeClaims.delete(legacyItemId)
}

function scheduleClaimHeartbeat(legacyItemId: string, active: ActiveBatchClaim, leaseMs: number): void {
  const interval = Math.min(MAX_HEARTBEAT_INTERVAL_MS, Math.floor(leaseMs / 3))
  const delay = Math.min(interval, Math.max(0, active.claim.leaseExpiresAt - Date.now()))
  active.timer = setTimeout(async () => {
    if (activeClaims.get(legacyItemId) !== active) return
    try {
      await transactionAsync(() => {
        if (activeClaims.get(legacyItemId) !== active) return
        active.claim.leaseExpiresAt = heartbeatTaskLease({
          itemId: active.claim.itemId,
          leaseToken: active.claim.leaseToken,
          leaseMs,
        })
      }, { maxWaitMs: interval, activity: false })
    } catch (error) {
      if (activeClaims.get(legacyItemId) !== active) return
      if (isLeaseConflict(error) || Date.now() >= active.claim.leaseExpiresAt) {
        clearActiveClaim(legacyItemId)
        active.onLeaseLost?.()
        return
      }
    }
    if (activeClaims.get(legacyItemId) === active) scheduleClaimHeartbeat(legacyItemId, active, leaseMs)
  }, delay)
  active.timer.unref()
}

function isLeaseConflict(error: unknown): boolean {
  return error instanceof Error && ['task_item_not_found', 'task_lease_conflict', 'legacy_batch_lease_missing'].includes(error.message)
}

export interface LegacyBatchTaskItemRef {
  legacyItemId: string
  taskItemId: string
  docId: string
}

export interface LegacyBatchTaskResult {
  batchId: string
  jobId: string
  count: number
  batchSize: number
  items: LegacyBatchTaskItemRef[]
}

function safeBatchSize(value: number): number {
  const size = Number(value || 5)
  if (!Number.isSafeInteger(size) || size < 1 || size > 200) throw new Error('batch_size_invalid')
  return size
}

function resolveTaskItemId(legacyItemId: string): string {
  const row = queryOne<{ task_item_id: string }>(
    `SELECT ti.id AS task_item_id
       FROM task_items ti
      WHERE ti.idempotency_key = ?
      ORDER BY ti.created_at DESC LIMIT 1`,
    [`legacy:batch_queue:${legacyItemId}`],
  )
  if (row?.task_item_id) return row.task_item_id
  bridgeLegacyBatchQueue()
  const bridged = queryOne<{ task_item_id: string }>(
    `SELECT ti.id AS task_item_id
       FROM task_items ti
      WHERE ti.idempotency_key = ?
      ORDER BY ti.created_at DESC LIMIT 1`,
    [`legacy:batch_queue:${legacyItemId}`],
  )
  if (!bridged?.task_item_id) throw new Error('legacy_batch_item_not_found')
  return bridged.task_item_id
}

export function createLegacyBatchTask(
  docIds: string[],
  batchSizeValue = 5,
  options?: { batchId?: string; nowMs?: number; ocrOptions?: Pick<BatchOcrOptions, 'engine' | 'visionProfileId'> },
): LegacyBatchTaskResult {
  const uniqueDocIds = [...new Set((docIds || []).map((docId) => String(docId || '').trim()).filter(Boolean))]
  const batchSize = safeBatchSize(batchSizeValue)
  const batchId = String(options?.batchId || nanoid()).trim()
  if (!batchId || batchId.length > 240) throw new Error('legacy_batch_id_invalid')
  const nowMs = options?.nowMs === undefined ? Date.now() : Number(options.nowMs)
  const job = createTaskJob({
    kind: 'ocr.batch',
    idempotencyKey: `legacy:batch_queue:${batchId}`,
    settingsSnapshot: { batchSize, legacyBatchId: batchId, ...options?.ocrOptions },
    nowMs,
  })

  const existingRows = queryAll<{ id: string; doc_id: string }>(
    'SELECT id, doc_id FROM batch_queue WHERE batch_id = ? ORDER BY created_at, rowid',
    [batchId],
  )
  const existingByDocId = new Map(existingRows.map((row) => [row.doc_id, row.id]))
  const refs = uniqueDocIds.map((docId) => ({
    docId,
    legacyItemId: existingByDocId.get(docId) || nanoid(),
  }))

  for (let offset = 0; offset < refs.length; offset += APPEND_BATCH_SIZE) {
    appendTaskItems(
      job.id,
      refs.slice(offset, offset + APPEND_BATCH_SIZE).map((item) => ({
        idempotencyKey: `legacy:batch_queue:${item.legacyItemId}`,
        domainType: 'document',
        domainRef: item.docId,
        phase: 'queued',
        input: { docId: item.docId, legacyQueueItemId: item.legacyItemId },
      })),
      { nowMs },
    )
  }

  for (let offset = 0; offset < refs.length; offset += APPEND_BATCH_SIZE) {
    transaction(() => {
      refs.slice(offset, offset + APPEND_BATCH_SIZE).forEach((item) => {
        if (existingByDocId.has(item.docId)) return
        run(
          `INSERT INTO batch_queue (id, batch_id, doc_id, status, batch_size, progress, error_message, created_at)
           VALUES (?, ?, ?, 'pending', ?, 0, NULL, ?)`,
          [item.legacyItemId, batchId, item.docId, batchSize, new Date(nowMs).toISOString()],
        )
      })
    })
  }
  scheduleDatabaseSave()

  return {
    batchId,
    jobId: job.id,
    count: refs.length,
    batchSize,
    items: refs.map((item) => ({
      ...item,
      taskItemId: resolveTaskItemId(item.legacyItemId),
    })),
  }
}

export function startLegacyBatchItem(
  legacyItemId: string,
  workerId: string,
  options?: { leaseMs?: number; nowMs?: number; onLeaseLost?: () => void; recoverInterrupted?: boolean },
): TaskClaim {
  if (hasActiveLegacyBatchClaim(legacyItemId, options?.nowMs)) throw new Error('task_item_not_claimable')
  const itemId = resolveTaskItemId(legacyItemId)
  const nowMs = options?.nowMs ?? Date.now()
  const leaseMs = options?.leaseMs ?? DEFAULT_LEASE_MS
  function claimAndMarkProcessing(): TaskClaim {
    if (options?.recoverInterrupted) {
      // The desktop runtime holds a single instance lock. A persisted lease
      // without a local owner can be recovered immediately after restart.
      const previous = queryOne<{ lease_token: string }>(
        "SELECT lease_token FROM task_items WHERE id = ? AND status = 'running' AND lease_expires_at >= ?",
        [itemId, nowMs],
      )
      if (previous?.lease_token) releaseTaskItemLease({ itemId, leaseToken: previous.lease_token, nowMs })
    }
    const claim = claimTaskItem({ itemId, workerId, leaseMs, nowMs })
    run(
      `UPDATE batch_queue SET status = 'processing', progress = 0, error_message = NULL,
       started_at = COALESCE(started_at, ?), completed_at = NULL WHERE id = ?`,
      [new Date(nowMs).toISOString(), legacyItemId],
    )
    return claim
  }
  let claim!: TaskClaim
  transaction(() => { claim = claimAndMarkProcessing() })
  const active: ActiveBatchClaim = { claim, onLeaseLost: options?.onLeaseLost }
  activeClaims.set(legacyItemId, active)
  if (active.onLeaseLost) scheduleClaimHeartbeat(legacyItemId, active, leaseMs)
  scheduleDatabaseSave()
  return claim
}

function activeClaim(legacyItemId: string, leaseToken?: string): TaskClaim {
  const active = activeClaims.get(legacyItemId)
  if (!active || ((active.onLeaseLost || leaseToken) && active.claim.leaseToken !== leaseToken)) {
    throw new Error('legacy_batch_lease_missing')
  }
  return active.claim
}

function finishLegacyBatchClaim(legacyItemId: string, leaseToken: string | undefined, finish: (claim: TaskClaim) => void): void {
  const claim = activeClaim(legacyItemId, leaseToken)
  try {
    transaction(() => finish(claim))
  } catch (error) {
    if (isLeaseConflict(error)) clearActiveClaim(legacyItemId)
    throw error
  }
  clearActiveClaim(legacyItemId)
  scheduleDatabaseSave()
}

export function completeLegacyBatchItem(legacyItemId: string, options?: { message?: string; nowMs?: number; leaseToken?: string }): void {
  finishLegacyBatchClaim(legacyItemId, options?.leaseToken, (claim) => {
    completeTaskItem({ itemId: claim.itemId, leaseToken: claim.leaseToken, completionKind: options?.message ? 'partial' : 'full', nowMs: options?.nowMs })
    run(
      "UPDATE batch_queue SET status = 'completed', progress = 100, error_message = ?, completed_at = ? WHERE id = ?",
      [options?.message?.slice(0, 1000) || null, new Date(options?.nowMs ?? Date.now()).toISOString(), legacyItemId],
    )
  })
}

export function failLegacyBatchItem(
  legacyItemId: string,
  options: { errorMessage: string; recoverable?: boolean; nowMs?: number; leaseToken?: string },
): void {
  finishLegacyBatchClaim(legacyItemId, options.leaseToken, (claim) => {
    failTaskItem({
      itemId: claim.itemId,
      leaseToken: claim.leaseToken,
      error: {
        code: 'ocr_batch_item_error',
        message: options.errorMessage,
        recoverable: options.recoverable !== false,
        recoveryAction: options.recoverable === false ? undefined : 'retry_task',
      },
      nowMs: options.nowMs,
    })
    run(
      "UPDATE batch_queue SET status = 'failed', progress = 100, error_message = ?, completed_at = ? WHERE id = ?",
      [options.errorMessage.slice(0, 1000), new Date(options.nowMs ?? Date.now()).toISOString(), legacyItemId],
    )
  })
}

export function releaseLegacyBatchItem(legacyItemId: string, options?: { nowMs?: number; leaseToken?: string }): void {
  finishLegacyBatchClaim(legacyItemId, options?.leaseToken, (claim) => {
    releaseTaskItemLease({ itemId: claim.itemId, leaseToken: claim.leaseToken, nowMs: options?.nowMs })
    run(
      `UPDATE batch_queue SET status = 'pending', progress = 0, error_message = NULL,
       started_at = NULL, completed_at = NULL WHERE id = ?`,
      [legacyItemId],
    )
  })
}

export function hasActiveLegacyBatchClaim(legacyItemId: string, nowMs = Date.now()): boolean {
  const active = activeClaims.get(legacyItemId)
  if (!active) return false
  if (active.onLeaseLost || active.claim.leaseExpiresAt >= nowMs) return true
  clearActiveClaim(legacyItemId)
  return false
}

export function forgetLegacyBatchClaim(legacyItemId: string, leaseToken: string): void {
  if (activeClaims.get(legacyItemId)?.claim.leaseToken === leaseToken) clearActiveClaim(legacyItemId)
}

export function pauseLegacyBatchTask(jobId: string, options?: { nowMs?: number }): void {
  pauseTaskJob(jobId, options)
}

export function resumeLegacyBatchTask(jobId: string, options?: { nowMs?: number }): void {
  resumeTaskJob(jobId, options)
}

export function cancelLegacyBatchTask(jobId: string, options?: { nowMs?: number }): void {
  cancelTaskJob(jobId, options)
  let ordinal = -1
  while (true) {
    const rows = queryAll<{ ordinal: number; legacy_item_id: string }>(
      `SELECT ordinal, json_extract(input_json, '$.legacyQueueItemId') AS legacy_item_id
         FROM task_items WHERE job_id = ? AND ordinal > ?
         ORDER BY ordinal LIMIT ?`,
      [jobId, ordinal, APPEND_BATCH_SIZE],
    )
    if (rows.length === 0) break
    const chunk = rows.map((row) => String(row.legacy_item_id || '')).filter(Boolean)
    chunk.forEach(clearActiveClaim)
    const placeholders = chunk.map(() => '?').join(', ')
    if (chunk.length > 0) {
      run(
        `UPDATE batch_queue SET status = 'failed', error_message = '任务已取消', completed_at = ? WHERE id IN (${placeholders})`,
        [new Date(options?.nowMs ?? Date.now()).toISOString(), ...chunk],
      )
    }
    ordinal = Number(rows[rows.length - 1].ordinal)
  }
  scheduleDatabaseSave()
}

export function resetLegacyBatchItem(legacyItemId: string, options?: { nowMs?: number }): void {
  if (activeClaims.has(legacyItemId)) {
    releaseLegacyBatchItem(legacyItemId, options)
    return
  }
  const taskItemId = resolveTaskItemId(legacyItemId)
  const item = queryOne<{ status: string }>('SELECT status FROM task_items WHERE id = ?', [taskItemId])
  if (item?.status === 'error') retryTaskItem(taskItemId, options)
  run(
    `UPDATE batch_queue SET status = 'pending', progress = 0, error_message = NULL,
     started_at = NULL, completed_at = NULL WHERE id = ?`,
    [legacyItemId],
  )
  scheduleDatabaseSave()
}

export function releaseAllLegacyBatchClaims(options?: { nowMs?: number }): number {
  const entries = [...activeClaims.entries()]
  entries.forEach(([legacyItemId, { claim }]) => {
    try {
      releaseLegacyBatchItem(legacyItemId, { nowMs: options?.nowMs, leaseToken: claim.leaseToken })
    } catch (error) {
      if (!isLeaseConflict(error)) console.warn('[Batch] Could not release OCR lease at shutdown', error)
    } finally {
      clearActiveClaim(legacyItemId)
    }
  })
  if (entries.length > 0) scheduleDatabaseSave()
  return entries.length
}
