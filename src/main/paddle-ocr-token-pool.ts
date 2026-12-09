import { createHash, randomUUID } from 'crypto'
import { queryAll, queryOne, run, transactionAsync } from './database'
import {
  getCredentialPublicState,
  readProtectedSetting,
  revokeProtectedSetting,
  writeProtectedSetting,
} from './settings-security'
import type {
  PaddleOcrTokenModelUsage,
  PaddleOcrTokenPoolEntry,
  PaddleOcrTokenPoolState,
  PaddleOcrTokenRuntimeStatus,
} from '../shared/types'

const PRIMARY_TOKEN_ID = 'primary'
const PRIMARY_CREDENTIAL_KEY = 'paddleocr_api_key'
const TOKEN_POOL_SETTING_KEY = 'paddleocr_token_pool'
const TOKEN_RUNTIME_SETTING_KEY = 'paddleocr_token_runtime'
const TOKEN_CREDENTIAL_PREFIX = 'paddleocr_token:'
const MAX_POOL_SIZE = 32
/** Short cool-down after HTTP 429 "too many requests" — not the same as daily page quota. */
const RATE_LIMIT_COOLDOWN_MS = 90_000

interface StoredTokenEntry {
  id: string
  label: string
  enabled: boolean
}

interface StoredTokenPool {
  version: 1
  primaryLabel: string
  primaryEnabled: boolean
  entries: StoredTokenEntry[]
}

interface TokenRuntimeFailure {
  status: Exclude<PaddleOcrTokenRuntimeStatus, 'active' | 'ready'>
  until: number
  message: string
}

interface StoredTokenRuntime {
  version: 1
  activeTokenId: string | null
  failures: Record<string, {
    status: Exclude<PaddleOcrTokenRuntimeStatus, 'active' | 'ready'>
    until: number | null
    message: string
  }>
}

export interface PaddleOcrTokenLease {
  id: string
  label: string
  token: string
}

interface TokenDispatch {
  inFlight: number
  uploading: boolean
  lastUsed: number
  queueBusyUntil: number
  queueBusyStreak: number
}

type PaddleSubmissionSelection = {
  kind: 'ready'
  lease: PaddleOcrTokenLease
  accepted: () => void
  release: () => void
} | {
  kind: 'waiting'
  reason: 'queue_busy' | 'rate_limited' | 'uploading'
  retryAt: number
}

interface PendingUsage {
  day: string
  tokenKey: string
  model: string
  pages: number
  jobId?: string
}

const runtimeFailures = new Map<string, TokenRuntimeFailure>()
let activeTokenId: string | null = null
let runtimeHydrated = false
const dispatchByToken = new Map<string, TokenDispatch>()
let dispatchOrder = 0
const pendingUsage = new Map<string, PendingUsage>()
let pendingUsageFlush: Promise<void> | undefined
let pendingUsageTimer: ReturnType<typeof setTimeout> | undefined
let pendingUsageRetryAt = 0

function sanitizeLabel(value: unknown, fallback: string): string {
  return String(value || '').trim().replace(/[\r\n\t]+/g, ' ').slice(0, 40) || fallback
}

function isStoredTokenEntry(value: unknown): value is StoredTokenEntry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return /^[a-f0-9-]{16,64}$/i.test(String(record.id || ''))
}

function readStoredPool(): StoredTokenPool {
  const row = queryOne<{ value?: string | null }>('SELECT value FROM settings WHERE key = ?', [TOKEN_POOL_SETTING_KEY])
  try {
    const parsed = JSON.parse(String(row?.value || '')) as Partial<StoredTokenPool>
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries.filter(isStoredTokenEntry).slice(0, MAX_POOL_SIZE - 1).map((entry, index) => ({
        id: String(entry.id),
        label: sanitizeLabel(entry.label, `Token ${index + 2}`),
        enabled: entry.enabled !== false,
      }))
      : []
    return {
      version: 1,
      primaryLabel: sanitizeLabel(parsed.primaryLabel, 'Token 1'),
      primaryEnabled: parsed.primaryEnabled !== false,
      entries,
    }
  } catch {
    return { version: 1, primaryLabel: 'Token 1', primaryEnabled: true, entries: [] }
  }
}

function writeStoredPool(pool: StoredTokenPool): void {
  run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [TOKEN_POOL_SETTING_KEY, JSON.stringify(pool)])
}

function getCredentialKey(id: string): string {
  if (id === PRIMARY_TOKEN_ID) return PRIMARY_CREDENTIAL_KEY
  if (!/^[a-f0-9-]{16,64}$/i.test(id)) throw new Error('PaddleOCR Token 标识无效')
  return `${TOKEN_CREDENTIAL_PREFIX}${id}`
}

function localUsageDay(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function paddleOcrTokenKey(token: string): string {
  // The same credential can move from a backup slot to the primary slot.
  return createHash('sha256').update('gujismart:paddle-ocr:usage:').update(token).digest('hex')
}

export function flushPendingPaddleOcrUsage(): Promise<void> {
  if (pendingUsageFlush) return pendingUsageFlush
  if (pendingUsage.size === 0) return Promise.resolve()
  if (pendingUsageTimer) clearTimeout(pendingUsageTimer)
  pendingUsageTimer = undefined
  const entries = [...pendingUsage.entries()].slice(0, 128)
  let retryDelay = 50
  pendingUsageFlush = transactionAsync(() => {
    for (const [, entry] of entries) {
      const { day, tokenKey, model, pages, jobId } = entry
      if (jobId) {
        if (queryOne('SELECT 1 FROM paddle_ocr_usage_receipts WHERE token_key = ? AND job_id = ?', [tokenKey, jobId])) continue
        run('INSERT INTO paddle_ocr_usage_receipts (token_key, job_id, counted_at) VALUES (?, ?, ?)', [tokenKey, jobId, Date.now()])
      }
      run(
        'INSERT INTO paddle_ocr_daily_usage (usage_day, token_key, model, pages) VALUES (?, ?, ?, ?) '
        + 'ON CONFLICT(usage_day, token_key, model) DO UPDATE SET pages = pages + excluded.pages',
        [day, tokenKey, model, pages],
      )
    }
  }, { maxWaitMs: 2500, activity: false }).then(() => {
    pendingUsageRetryAt = 0
    for (const [key, entry] of entries) {
      if (pendingUsage.get(key) === entry) pendingUsage.delete(key)
    }
  }).catch(() => {
    retryDelay = 5000
    pendingUsageRetryAt = Date.now() + retryDelay
  }).finally(() => {
    pendingUsageFlush = undefined
    if (pendingUsage.size === 0) return
    pendingUsageTimer = setTimeout(() => {
      pendingUsageTimer = undefined
      void flushPendingPaddleOcrUsage()
    }, retryDelay)
    pendingUsageTimer.unref()
  })
  return pendingUsageFlush
}

export async function recordPaddleOcrResultUsage(lease: PaddleOcrTokenLease, model: string, pages: number, jobId?: string): Promise<void> {
  if (!Number.isSafeInteger(pages) || pages <= 0) return
  const tokenKey = paddleOcrTokenKey(lease.token)
  const key = jobId ? `${tokenKey}:${jobId}` : randomUUID()
  if (!pendingUsage.has(key)) pendingUsage.set(key, { day: localUsageDay(), tokenKey, model, pages, jobId })
  while (pendingUsage.has(key) && Date.now() >= pendingUsageRetryAt) {
    await flushPendingPaddleOcrUsage()
  }
}

/** Next local-calendar day shortly after midnight — skip exhausted tokens for the rest of today. */
export function nextDailyQuotaReset(nowMs = Date.now()): number {
  const reset = new Date(nowMs)
  reset.setHours(24, 5, 0, 0)
  return reset.getTime()
}

function failureMessage(error: unknown): string {
  return String((error as { message?: unknown })?.message || error || '').trim()
}

function failureStatus(error: unknown): number {
  const record = error as { status?: unknown; code?: unknown }
  const status = Number(record?.status || 0)
  if (status === 401 || status === 403 || status === 429) return status
  const code = Number(record?.code || 0)
  return code === 401 || code === 403 || code === 429 ? code : status
}

/**
 * True daily page/credit quota — skip the token until the next local day.
 * Do NOT include "rate limit / too many requests" here; those are temporary.
 */
function isQuotaExhaustionMessage(message: string): boolean {
  return /(?:quota|credit|balance).*(?:exhaust|insufficient|exceed)|(?:daily|page).*(?:quota|limit).*(?:exceed|reach)|(?:额度|配额|余额|次数|页数).*(?:不足|耗尽|用完|超出|上限)|超出.*(?:解析|页面|单日).*(?:页数|上限|额度)|单日.*(?:页|额度)|当日.*额度|今日.*额度|日限额|已达.*(?:解析|页数).*上限/i.test(message)
}

/**
 * The hosted async API uses code 10010 / HTTP 400 when its shared submission
 * queue is full. This is provider backpressure, not a failure of any Token.
 */
function isProviderQueueBusyMessage(message: string): boolean {
  return /(?:任务)?提交队列已满|任务队列已满|submission\s+queue|queue\s*(?:is\s*)?full|queue\s+capacity|\b10010\b/i.test(message)
}

/** Provider throttling — short cool-down only; token still has daily quota. */
function isRateLimitMessage(message: string): boolean {
  return /请求频率|频率过高|请求过快|限流|rate.?limit|too many requests|throttl|并发.*过高/i.test(message)
}

function isInvalidTokenMessage(message: string): boolean {
  return /(?:token|access.?token|api.?key).*(?:invalid|expired|error|denied|unauthorized)|Token\s*(?:错误|无效|过期)|认证失败|鉴权失败|unauthorized|forbidden/i.test(message)
}

function classifyTokenFailure(error: unknown, redactSecret = ''): {
  status: Exclude<PaddleOcrTokenRuntimeStatus, 'active' | 'ready'>
  until: number
  message: string
} {
  const httpStatus = failureStatus(error)
  const code = Number((error as { code?: unknown })?.code || 0)
  const rawMessage = failureMessage(error)
  const message = (redactSecret
    ? rawMessage.split(redactSecret).join('[redacted]')
    : rawMessage
  ).slice(0, 240)

  // Prefer explicit quota wording even when HTTP status is 429.
  if (code === 12001 || isQuotaExhaustionMessage(message)) {
    return {
      status: 'quota_exhausted',
      until: nextDailyQuotaReset(),
      message: message || '当日 OCR 额度已用完',
    }
  }
  // "429 请求频率过高" is temporary throttling, not daily page quota.
  if (code === 12002 || isRateLimitMessage(message) || httpStatus === 429) {
    return {
      status: 'rate_limited',
      until: Date.now() + RATE_LIMIT_COOLDOWN_MS,
      message: message || '请求频率过高，请稍后再试',
    }
  }
  if (httpStatus === 403 || isInvalidTokenMessage(message)) {
    return {
      status: 'invalid',
      until: Number.POSITIVE_INFINITY,
      message: message || 'Token 无效',
    }
  }
  return {
    status: 'invalid',
    until: Number.POSITIVE_INFINITY,
    message: message || 'Token 不可用',
  }
}

function persistRuntimeState(): void {
  const failures: StoredTokenRuntime['failures'] = {}
  runtimeFailures.forEach((failure, id) => {
    failures[id] = {
      status: failure.status,
      // Infinity is not JSON-safe; null means permanent (invalid token).
      until: Number.isFinite(failure.until) ? failure.until : null,
      message: failure.message,
    }
  })
  const payload: StoredTokenRuntime = {
    version: 1,
    activeTokenId,
    failures,
  }
  run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [TOKEN_RUNTIME_SETTING_KEY, JSON.stringify(payload)])
}

function hydrateRuntimeState(): void {
  if (runtimeHydrated) return
  runtimeHydrated = true
  const row = queryOne<{ value?: string | null }>('SELECT value FROM settings WHERE key = ?', [TOKEN_RUNTIME_SETTING_KEY])
  try {
    const parsed = JSON.parse(String(row?.value || '')) as Partial<StoredTokenRuntime>
    const now = Date.now()
    const failures = parsed.failures && typeof parsed.failures === 'object' ? parsed.failures : {}
    Object.entries(failures).forEach(([id, raw]) => {
      if (!raw || typeof raw !== 'object') return
      const message = String(raw.message || '').slice(0, 240)
      // Repair a previous bug: rate-limit 429s were persisted as "今日额度已用完".
      let status: Exclude<PaddleOcrTokenRuntimeStatus, 'active' | 'ready'> =
        raw.status === 'invalid'
          ? 'invalid'
          : raw.status === 'rate_limited'
            ? 'rate_limited'
            : 'quota_exhausted'
      if (isProviderQueueBusyMessage(message)) {
        // Older builds treated "queue full, retry later" as Token throttling.
        // Drop that false Token block immediately after upgrading.
        return
      }
      if (status === 'quota_exhausted' && isRateLimitMessage(message)) {
        // Drop the false daily ban so the token can be used again immediately after upgrade.
        return
      }
      const until = raw.until == null
        ? (status === 'invalid' ? Number.POSITIVE_INFINITY : now + RATE_LIMIT_COOLDOWN_MS)
        : Number(raw.until)
      if (!Number.isFinite(until) && status !== 'invalid') return
      if (Number.isFinite(until) && until <= now) return
      runtimeFailures.set(id, {
        status,
        until: status === 'invalid' && !Number.isFinite(until) ? Number.POSITIVE_INFINITY : until,
        message,
      })
    })
    const candidate = String(parsed.activeTokenId || '').trim()
    activeTokenId = candidate || null
  } catch {
    // Ignore corrupt runtime snapshots; in-memory pool starts empty.
  }
}

function getRuntimeFailure(id: string): TokenRuntimeFailure | null {
  hydrateRuntimeState()
  const failure = runtimeFailures.get(id)
  if (!failure) return null
  if (Number.isFinite(failure.until) && failure.until <= Date.now()) {
    runtimeFailures.delete(id)
    persistRuntimeState()
    return null
  }
  return failure
}

function getConfiguredTokens(): Array<{ id: string; label: string; enabled: boolean; primary: boolean; token: string }> {
  hydrateRuntimeState()
  const pool = readStoredPool()
  const candidates = [
    {
      id: PRIMARY_TOKEN_ID,
      label: pool.primaryLabel,
      enabled: pool.primaryEnabled,
      primary: true,
      token: readProtectedSetting(PRIMARY_CREDENTIAL_KEY),
    },
    ...pool.entries.map((entry) => ({
      ...entry,
      primary: false,
      token: readProtectedSetting(getCredentialKey(entry.id)),
    })),
  ]
  return candidates.filter((entry) => Boolean(entry.token))
}

function listUsableTokens(excludedIds: ReadonlySet<string> = new Set()) {
  return getConfiguredTokens().filter((entry) => (
    entry.enabled
    && !excludedIds.has(entry.id)
    && !getRuntimeFailure(entry.id)
  ))
}

function tokenDispatch(token: string): TokenDispatch {
  const key = paddleOcrTokenKey(token)
  let state = dispatchByToken.get(key)
  if (!state) {
    state = { inFlight: 0, uploading: false, lastUsed: 0, queueBusyUntil: 0, queueBusyStreak: 0 }
    dispatchByToken.set(key, state)
  }
  return state
}

/** A queue refusal cools down this credential while other enabled entries can be tried. */
export function markPaddleOcrQueueBusy(lease: PaddleOcrTokenLease): number {
  const state = tokenDispatch(lease.token)
  state.queueBusyStreak = Math.min(5, state.queueBusyStreak + 1)
  state.queueBusyUntil = Date.now() + Math.min(60_000, 5000 * 2 ** (state.queueBusyStreak - 1))
  return state.queueBusyUntil
}

export function reservePaddleOcrSubmission(excludedIds: ReadonlySet<string>): PaddleSubmissionSelection {
  const now = Date.now()
  const tokens = listUsableTokens(excludedIds)
  if (tokens.length === 0) {
    const next = getConfiguredTokens().filter((entry) => entry.enabled && !excludedIds.has(entry.id))
      .map((entry) => getRuntimeFailure(entry.id))
      .filter((failure) => failure?.status === 'rate_limited')
    if (next.length) return { kind: 'waiting', reason: 'rate_limited', retryAt: Math.min(...next.map((failure) => failure!.until)) }
    // Reuse the existing credentials and quota diagnostics.
    acquirePaddleOcrToken(excludedIds)
    throw new Error('未找到可调度的 PaddleOCR Token。')
  }
  const candidates = tokens.map((lease) => ({ lease, state: tokenDispatch(lease.token) }))
  const ready = candidates.filter(({ state }) => !state.uploading && state.queueBusyUntil <= now)
  ready.sort((left, right) => left.state.inFlight - right.state.inFlight || left.state.lastUsed - right.state.lastUsed)
  const selected = ready[0]
  if (!selected) {
    const retryAt = Math.min(...candidates.map(({ state }) => state.uploading ? now + 500 : state.queueBusyUntil))
    return { kind: 'waiting', reason: candidates.every(({ state }) => state.queueBusyUntil > now) ? 'queue_busy' : 'uploading', retryAt }
  }
  const { lease, state } = selected
  let submitting = true
  let released = false
  state.inFlight += 1
  state.uploading = true
  state.lastUsed = ++dispatchOrder
  activeTokenId = lease.id
  return {
    kind: 'ready', lease: { id: lease.id, label: lease.label, token: lease.token },
    accepted() {
      if (released || !submitting) return
      submitting = false
      state.uploading = false
      state.queueBusyStreak = 0
      state.queueBusyUntil = 0
    },
    release() {
      if (released) return
      released = true
      if (submitting) state.uploading = false
      state.inFlight -= 1
    },
  }
}

export function findPaddleOcrReceiptToken(tokenKey: string): PaddleOcrTokenLease | undefined {
  const entry = getConfiguredTokens().find((candidate) => candidate.enabled && paddleOcrTokenKey(candidate.token) === tokenKey)
  if (!entry) return undefined
  const { id, label, token } = entry
  return { id, label, token }
}

export function trackResumedPaddleOcrJob(lease: PaddleOcrTokenLease): () => void {
  const state = tokenDispatch(lease.token)
  state.inFlight += 1
  let released = false
  return () => {
    if (released) return
    released = true
    state.inFlight -= 1
  }
}

function preferNextActiveToken(excludedIds: ReadonlySet<string> = new Set()): void {
  const usable = listUsableTokens(excludedIds)
  if (usable.some((entry) => entry.id === activeTokenId)) return
  activeTokenId = usable[0]?.id || null
}

export function isPaddleOcrTokenFailure(error: unknown): boolean {
  const status = failureStatus(error)
  const code = Number((error as { code?: unknown })?.code || 0)
  const message = failureMessage(error)
  if (isProviderQueueBusyMessage(message)) return false
  if (code === 10010) return false
  if (status === 401 || status === 403 || status === 429 || code === 12001 || code === 12002) return true
  return isQuotaExhaustionMessage(message) || isRateLimitMessage(message) || isInvalidTokenMessage(message)
}

export function markPaddleOcrTokenFailure(lease: PaddleOcrTokenLease, error: unknown): void {
  if (!isPaddleOcrTokenFailure(error)) return
  hydrateRuntimeState()
  const classified = classifyTokenFailure(error, lease.token)
  const message = classified.message

  runtimeFailures.set(lease.id, {
    status: classified.status,
    until: classified.until,
    message,
  })

  // Leave this token temporarily so concurrent workers try another one (or cool down).
  if (activeTokenId === lease.id || !activeTokenId) {
    preferNextActiveToken(new Set([lease.id]))
  }
  persistRuntimeState()
}

export function getPaddleOcrDispatchFailureMessage(error: unknown, label: string): string {
  const status = classifyTokenFailure(error).status
  if (status === 'quota_exhausted') return `${label} 今日额度已用完，尝试其他可用 Token`
  if (status === 'rate_limited') return `${label} 遇到飞桨请求限流，尝试其他可用 Token`
  return `${label} 鉴权失败，尝试其他可用 Token`
}

export function resetPaddleOcrTokenRuntime(id?: string): void {
  hydrateRuntimeState()
  if (id) runtimeFailures.delete(id)
  else runtimeFailures.clear()
  if (id && activeTokenId === id) activeTokenId = null
  if (!id) activeTokenId = null
  preferNextActiveToken()
  persistRuntimeState()
}

/**
 * Acquire the sticky active token when still usable.
 * - quota_exhausted: skipped until nextDailyQuotaReset()
 * - rate_limited: skipped only for a short cool-down (not the whole day)
 * - invalid: skipped until the user re-enables/replaces the token
 */
export function acquirePaddleOcrToken(excludedIds: ReadonlySet<string> = new Set()): PaddleOcrTokenLease {
  hydrateRuntimeState()
  const configured = getConfiguredTokens()
  const usable = listUsableTokens(excludedIds)
  if (usable.length === 0) {
    if (configured.length === 0) {
      throw new Error('尚未配置 PaddleOCR API Token，请先到设置页添加 Token。')
    }
    const enabled = configured.filter((entry) => entry.enabled && !excludedIds.has(entry.id))
    const failures = enabled.map((entry) => getRuntimeFailure(entry.id)).filter(Boolean) as TokenRuntimeFailure[]
    const allRateLimited = failures.length > 0 && failures.every((failure) => failure.status === 'rate_limited')
    if (allRateLimited) {
      const waitMs = Math.max(0, ...failures.map((failure) => failure.until - Date.now()))
      const waitSec = Math.max(1, Math.ceil(waitMs / 1000))
      throw new Error(`PaddleOCR 请求过于频繁（限流），约 ${waitSec} 秒后可自动恢复。可降低 OCR 并发或稍后再试；这不是当日额度用完。`)
    }
    throw new Error('所有可用的 PaddleOCR Token 均已达到当日额度、无效或被停用，请添加新的 Token 后继续。')
  }
  const selected = usable.find((entry) => entry.id === activeTokenId) || usable[0]
  if (activeTokenId !== selected.id) {
    activeTokenId = selected.id
    persistRuntimeState()
  }
  return { id: selected.id, label: selected.label, token: selected.token }
}

export function getPaddleOcrTokenPoolState(): PaddleOcrTokenPoolState {
  hydrateRuntimeState()
  const configured = getConfiguredTokens()
  if (!configured.some((entry) => entry.id === activeTokenId && entry.enabled && !getRuntimeFailure(entry.id))) {
    const nextTokenId = configured.find((entry) => entry.enabled && !getRuntimeFailure(entry.id))?.id || null
    if (activeTokenId !== nextTokenId) {
      activeTokenId = nextTokenId
      persistRuntimeState()
    }
  }
  const usageDay = localUsageDay()
  const todayUsage = new Map<string, PaddleOcrTokenModelUsage[]>()
  if (configured.length) {
    const rows = queryAll<PaddleOcrTokenModelUsage & { token_key: string }>(
      'SELECT token_key, model, pages FROM paddle_ocr_daily_usage WHERE usage_day = ? ORDER BY model',
      [usageDay],
    )
    for (const { token_key, model, pages } of rows) {
      const usage = todayUsage.get(token_key) || []
      usage.push({ model, pages })
      todayUsage.set(token_key, usage)
    }
  }
  const entries: PaddleOcrTokenPoolEntry[] = configured.map((entry) => {
    const credential = getCredentialPublicState(getCredentialKey(entry.id))
    const failure = getRuntimeFailure(entry.id)
    const dispatch = dispatchByToken.get(paddleOcrTokenKey(entry.token))
    const status: PaddleOcrTokenRuntimeStatus = failure?.status || (entry.id === activeTokenId || dispatch?.inFlight ? 'active' : 'ready')
    return {
      id: entry.id,
      label: entry.label,
      last4: credential.last4 || entry.token.slice(-4),
      enabled: entry.enabled,
      primary: entry.primary,
      status,
      todayUsage: todayUsage.get(paddleOcrTokenKey(entry.token)) || [],
      inFlight: dispatch?.inFlight || 0,
      ...(dispatch && dispatch.queueBusyUntil > Date.now() ? { queueBusyUntil: new Date(dispatch.queueBusyUntil).toISOString() } : {}),
      ...(failure && Number.isFinite(failure.until) ? { unavailableUntil: new Date(failure.until).toISOString() } : {}),
      ...(failure?.message ? { lastError: failure.message } : {}),
    }
  })
  return {
    entries,
    activeTokenId,
    configuredCount: entries.length,
    enabledCount: entries.filter((entry) => entry.enabled).length,
    usageDay,
  }
}

export function addPaddleOcrToken(label: string, tokenValue: string): PaddleOcrTokenPoolState {
  const token = String(tokenValue || '').trim()
  if (!token) throw new Error('PaddleOCR API Token 不能为空')
  const configured = getConfiguredTokens()
  if (configured.some((entry) => entry.token === token)) throw new Error('这个 PaddleOCR Token 已经在轮询池中')
  if (configured.length >= MAX_POOL_SIZE) throw new Error(`PaddleOCR Token 最多可添加 ${MAX_POOL_SIZE} 个`)

  const pool = readStoredPool()
  pool.entries = pool.entries.filter((entry) => Boolean(readProtectedSetting(getCredentialKey(entry.id))))
  let addedId = PRIMARY_TOKEN_ID
  if (!readProtectedSetting(PRIMARY_CREDENTIAL_KEY)) {
    writeProtectedSetting(PRIMARY_CREDENTIAL_KEY, token)
    pool.primaryLabel = sanitizeLabel(label, 'Token 1')
    pool.primaryEnabled = true
    writeStoredPool(pool)
    activeTokenId = PRIMARY_TOKEN_ID
  } else {
    const id = randomUUID()
    addedId = id
    writeProtectedSetting(getCredentialKey(id), token)
    pool.entries.push({ id, label: sanitizeLabel(label, `Token ${configured.length + 1}`), enabled: true })
    writeStoredPool(pool)
  }
  resetPaddleOcrTokenRuntime(addedId)
  return getPaddleOcrTokenPoolState()
}

export function removePaddleOcrToken(id: string): PaddleOcrTokenPoolState {
  const pool = readStoredPool()
  if (id === PRIMARY_TOKEN_ID) {
    const replacement = pool.entries.find((entry) => readProtectedSetting(getCredentialKey(entry.id)))
    if (replacement) {
      const replacementToken = readProtectedSetting(getCredentialKey(replacement.id))
      writeProtectedSetting(PRIMARY_CREDENTIAL_KEY, replacementToken)
      revokeProtectedSetting(getCredentialKey(replacement.id))
      pool.primaryLabel = replacement.label
      pool.primaryEnabled = replacement.enabled
      pool.entries = pool.entries.filter((entry) => entry.id !== replacement.id)
    } else {
      revokeProtectedSetting(PRIMARY_CREDENTIAL_KEY)
    }
  } else {
    revokeProtectedSetting(getCredentialKey(id))
    pool.entries = pool.entries.filter((entry) => entry.id !== id)
  }
  writeStoredPool(pool)
  resetPaddleOcrTokenRuntime(id)
  activeTokenId = null
  preferNextActiveToken()
  persistRuntimeState()
  return getPaddleOcrTokenPoolState()
}

export function setPaddleOcrTokenEnabled(id: string, enabled: boolean): PaddleOcrTokenPoolState {
  const pool = readStoredPool()
  if (id === PRIMARY_TOKEN_ID) {
    pool.primaryEnabled = Boolean(enabled)
  } else {
    const entry = pool.entries.find((item) => item.id === id)
    if (!entry) throw new Error('未找到 PaddleOCR Token')
    entry.enabled = Boolean(enabled)
  }
  writeStoredPool(pool)
  // Re-enable clears runtime blocks so the user can force-retry after topping up quota.
  resetPaddleOcrTokenRuntime(id)
  if (!enabled && activeTokenId === id) activeTokenId = null
  preferNextActiveToken()
  persistRuntimeState()
  return getPaddleOcrTokenPoolState()
}
