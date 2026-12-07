import { nanoid } from 'nanoid'
import { BrowserWindow } from 'electron'
import { runAiTask } from './ai'
import { queryAll, queryOne, run, scheduleDatabaseSave, transaction } from './database'
import { getActiveTranslationGlossary, termMatchesText } from './glossary-service'
import { hydratePagePayloadRow, hydratePagePayloadRows, preparePagePayloadUpdate } from './page-payload-store'
import { getErrorMessage } from '../shared/errors'
import { notifySearchContentChanged } from './semantic-search'
import { resolveCanonicalPageContent } from './canonical-content'
import { DEFAULT_TRANSLATION_STYLE, TRANSLATION_CACHE_VERSION, buildTranslationCacheKey } from '../shared/translation-cache'
import { projectParallelTranslationBySourceCoverage } from '../shared/parallel-translation'
import {
  buildTranslationUnitDrafts,
  formatTranslationUnitInput,
  fnv1aTranslationHash,
  joinTranslationUnits,
  normalizeTranslationMode,
  normalizeTranslationUnitStatus,
  parseTranslationUnitOutput,
  restoreTranslationText,
  type TranslationUnitDraft,
} from '../shared/translation-units'
import {
  beginTranslationAttempt,
  commitMachineTranslationAttempt,
  commitManualTranslationRevision,
  createTranslationContextSnapshot,
  ensureActiveTranslationRevision,
  failTranslationAttempt,
  getActiveTranslationRevision,
} from './translation-revisions'
import type {
  Document,
  DocumentPage,
  PageTranslationRequest,
  PageTranslationProgressEvent,
  PageTranslationResult,
  TranslationMode,
  TranslationContextSnapshot,
  TranslationStyle,
  TranslationUnitUpdatePayload,
  TranslationUnitV1,
} from '../shared/types'

type TranslationUnitRow = {
  id: string
  doc_id: string
  page_id: string
  page_num: number
  unit_id: string
  block_id: string
  block_index: number
  unit_order: number
  block_type: string
  source_text: string
  source_hash: string
  translation_text: string
  target_language: string
  mode: string
  model_signature: string
  glossary_signature: string
  status: string
  manual_override: number
  stale: number
  skipped: number
  quality_json: string
  source_rect_json: string
  source_index: number | null
  created_at: string | null
  updated_at: string | null
}

type LegacyTranslationCacheRow = {
  source_text: string
  source_text_ref?: string | null
  translation_text: string
  translation_text_ref?: string | null
  skipped: number
  status: string
}

const PAGE_TRANSLATION_MAX_CHARS = 9200
const PAGE_TRANSLATION_MAX_UNITS = 90
const TRANSLATION_RETRY_DELAYS_MS = [900, 2200]
const canceledTranslationTaskIds = new Set<string>()

function throwIfTranslationCanceled(taskId: string): void {
  if (!canceledTranslationTaskIds.has(taskId)) return
  throw new Error('翻译任务已取消')
}

function emitPageTranslationProgress(payload: PageTranslationProgressEvent): void {
  BrowserWindow.getAllWindows().forEach((window) => {
    window.webContents.send('translation:pageProgress', payload)
  })
}

export function cancelTranslationTask(taskId: string): boolean {
  const normalized = String(taskId || '').trim()
  if (!normalized) return false
  canceledTranslationTaskIds.add(normalized)
  return true
}

function parseJsonRecord(value: unknown): Record<string, unknown> {
  if (!value) return {}
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {}
  } catch {
    return {}
  }
}

function getSettingValue(key: string, fallback = ''): string {
  return String(queryOne<{ value?: string | null }>('SELECT value FROM settings WHERE key = ?', [key])?.value || fallback)
}

function makeModelSignature(): string {
  return [
    getSettingValue('llm_active_provider_id'),
    getSettingValue('llm_provider', 'AI'),
    getSettingValue('llm_base_url'),
    getSettingValue('llm_model'),
  ].map((part) => part.trim()).filter(Boolean).join('|') || 'default'
}

function getTranslationProviderIdentity(): { providerId: string; model: string } {
  return {
    providerId: getSettingValue('llm_active_provider_id') || getSettingValue('llm_provider', 'AI'),
    model: getSettingValue('llm_model', 'default'),
  }
}

function rowToUnit(row: TranslationUnitRow): TranslationUnitV1 {
  const activeRevision = getActiveTranslationRevision(row.unit_id) || ensureActiveTranslationRevision(row.unit_id)
  return {
    id: row.unit_id,
    docId: row.doc_id,
    pageId: row.page_id,
    pageNum: Number(row.page_num || 0),
    blockId: row.block_id,
    blockIndex: Number(row.block_index || 0),
    order: Number(row.unit_order || 0),
    blockType: row.block_type || 'text',
    sourceText: row.source_text || '',
    sourceHash: row.source_hash || '',
    translationText: row.translation_text || '',
    targetLanguage: 'zh-CN',
    mode: normalizeTranslationMode(row.mode),
    modelSignature: row.model_signature || '',
    glossarySignature: row.glossary_signature || '',
    status: normalizeTranslationUnitStatus(row.status),
    manualOverride: Boolean(row.manual_override),
    stale: Boolean(row.stale),
    skipped: Boolean(row.skipped),
    quality: parseJsonRecord(row.quality_json),
    sourceRect: Object.keys(parseJsonRecord(row.source_rect_json)).length
      ? parseJsonRecord(row.source_rect_json) as TranslationUnitV1['sourceRect']
      : null,
    sourceIndex: row.source_index,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    currentRevisionId: activeRevision?.id || null,
    revision: activeRevision?.revision || null,
  }
}

function getPage(pageId: string): DocumentPage {
  const raw = queryOne<DocumentPage>(
    `SELECT id, doc_id, page_num, image_path, ocr_text, ocr_text_ref, ocr_result, ocr_result_ref,
            proofed_text, proofed_text_ref, ocr_status, proof_status, created_at
     FROM pages WHERE id = ?`,
    [pageId],
  )
  if (!raw) throw new Error('页面不存在')
  const hydrated = hydratePagePayloadRow(raw)
  const canonical = resolveCanonicalPageContent(pageId)
  return {
    ...hydrated,
    proofed_text: canonical.source === 'human-proof' ? canonical.text : null,
    ocr_text: canonical.text,
    canonical_content: canonical,
  }
}

function getStoredRows(pageId: string): TranslationUnitRow[] {
  return queryAll<TranslationUnitRow>(
    `SELECT * FROM page_translation_units
     WHERE page_id = ? AND target_language = 'zh-CN'
     ORDER BY unit_order, block_index`,
    [pageId],
  )
}

function importLegacyPageTranslation(page: DocumentPage, units: TranslationUnitV1[]): boolean {
  if (units.some((unit) => unit.manualOverride || (!unit.skipped && unit.status === 'ready' && !unit.stale && unit.translationText.trim()))) return false
  const legacyRows = hydratePagePayloadRows(queryAll<LegacyTranslationCacheRow>(
    `SELECT source_text, source_text_ref, translation_text, translation_text_ref, skipped, status
     FROM page_translation_cache
     WHERE page_id = ? AND status = 'ready'
       AND COALESCE(translation_text, '') <> ''
     ORDER BY updated_at DESC LIMIT 12`,
    [page.id],
  ))
  const candidates = units.filter((unit) => !unit.skipped)
  if (!candidates.length) return false
  const sourceUnits = candidates.map((unit) => unit.sourceText)
  const projection = legacyRows.map((legacy) =>
    projectParallelTranslationBySourceCoverage(sourceUnits, legacy.source_text, legacy.translation_text),
  ).find((match) => match.covered.every(Boolean) && match.translations.every((text) => text.trim()))
  if (!projection) return false
  const now = new Date().toISOString()
  transaction(() => {
    candidates.forEach((unit, index) => {
      run(
        `UPDATE page_translation_units
         SET translation_text = ?, status = 'ready', stale = 0,
             quality_json = ?, updated_at = ?
         WHERE page_id = ? AND unit_id = ? AND target_language = 'zh-CN'`,
        [
          projection.translations[index],
          JSON.stringify({ importedFromLegacyCache: true }),
          now,
          page.id,
          unit.id,
        ],
      )
    })
  })
  scheduleDatabaseSave()
  notifySearchContentChanged()
  return true
}

export function ensurePageTranslationUnits(pageId: string): TranslationUnitV1[] {
  return ensureTranslationUnitsForPage(getPage(pageId))
}

function ensureTranslationUnitsForPage(page: DocumentPage): TranslationUnitV1[] {
  const pageId = page.id
  const existingRows = getStoredRows(pageId)
  const savedTextUnits = existingRows.some((row) => !row.skipped && row.translation_text.trim()) ? existingRows : []
  const drafts = buildTranslationUnitDrafts(page, savedTextUnits)
  const existingById = new Map(existingRows.map((row) => [row.unit_id, row]))
  const draftIds = drafts.map((draft) => draft.id)
  const activeIds = new Set(draftIds)
  const changedDrafts = drafts.filter((draft) => {
    const prior = existingById.get(draft.id)
    return !prior || translationDraftChanged(prior, draft, Number(page.page_num || 0))
  })
  const retiredRows = existingRows.filter((row) => !activeIds.has(row.unit_id) && (!row.manual_override || !row.stale))
  const now = new Date().toISOString()

  if (changedDrafts.length || retiredRows.length) transaction(() => {
    changedDrafts.forEach((draft) => {
      const existing = existingById.get(draft.id)
      const sourceChanged = Boolean(existing && existing.source_hash !== draft.sourceHash)
      const wasSkipped = Boolean(existing?.skipped)
      const translationText = draft.skipped
        ? draft.sourceText
        : wasSkipped ? '' : String(existing?.translation_text || '')
      const status = draft.skipped
        ? 'skipped'
        : wasSkipped ? 'pending' : sourceChanged
          ? 'stale'
          : existing?.status || 'pending'
      run(
        `INSERT INTO page_translation_units (
          id, doc_id, page_id, page_num, unit_id, block_id, block_index, unit_order,
          block_type, source_text, source_hash, translation_text, target_language,
          mode, model_signature, glossary_signature, status, manual_override, stale,
          skipped, quality_json, source_rect_json, source_index, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'zh-CN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(page_id, unit_id, target_language) DO UPDATE SET
          page_num = excluded.page_num,
          block_id = excluded.block_id,
          block_index = excluded.block_index,
          unit_order = excluded.unit_order,
          block_type = excluded.block_type,
          source_text = excluded.source_text,
          source_hash = excluded.source_hash,
          translation_text = excluded.translation_text,
          status = excluded.status,
          stale = excluded.stale,
          skipped = excluded.skipped,
          source_rect_json = excluded.source_rect_json,
          source_index = excluded.source_index,
          updated_at = excluded.updated_at`,
        [
          existing?.id || nanoid(),
          page.doc_id,
          page.id,
          Number(page.page_num || 0),
          draft.id,
          draft.blockId,
          draft.blockIndex,
          draft.order,
          draft.blockType,
          draft.sourceText,
          draft.sourceHash,
          translationText,
          existing?.mode || 'balanced',
          existing?.model_signature || '',
          existing?.glossary_signature || '',
          status,
          Number(existing?.manual_override || 0),
          !draft.skipped && !wasSkipped && (sourceChanged || existing?.stale) ? 1 : 0,
          draft.skipped ? 1 : 0,
          existing?.quality_json || '{}',
          draft.sourceRect ? JSON.stringify(draft.sourceRect) : '',
          draft.sourceIndex ?? null,
          existing?.created_at || now,
          now,
        ],
      )
    })
    if (retiredRows.length && draftIds.length > 0) {
      run(
        `DELETE FROM page_translation_units
         WHERE page_id = ? AND target_language = 'zh-CN'
           AND manual_override = 0
           AND unit_id NOT IN (${draftIds.map(() => '?').join(',')})`,
        [page.id, ...draftIds],
      )
    } else if (retiredRows.length) {
      run(
        `DELETE FROM page_translation_units
         WHERE page_id = ? AND target_language = 'zh-CN'
           AND manual_override = 0`,
        [page.id],
      )
    }
    retiredRows.filter((row) => row.manual_override).forEach((row) => {
      run(
        `UPDATE page_translation_units SET stale = 1, status = 'stale', updated_at = ?
         WHERE page_id = ? AND unit_id = ? AND manual_override = 1`,
        [now, page.id, row.unit_id],
      )
    })
  })
  if (changedDrafts.length || retiredRows.length) {
    scheduleDatabaseSave()
    if (retiredRows.length || changedDrafts.some((draft) => existingById.get(draft.id)?.status === 'ready')) {
      notifySearchContentChanged()
    }
  }

  const storedRows = changedDrafts.length || retiredRows.length ? getStoredRows(pageId) : existingRows
  let units = storedRows
    .filter((row) => activeIds.has(row.unit_id))
    .map(rowToUnit)
  if (importLegacyPageTranslation(page, units)) {
    units = getStoredRows(pageId)
      .filter((row) => activeIds.has(row.unit_id))
      .map(rowToUnit)
  }
  return units
}

function translationDraftChanged(row: TranslationUnitRow, draft: TranslationUnitDraft, pageNum: number): boolean {
  return row.source_hash !== draft.sourceHash
    || row.page_num !== pageNum || row.block_id !== draft.blockId || row.block_index !== draft.blockIndex
    || row.unit_order !== draft.order || row.block_type !== draft.blockType
    || Boolean(row.skipped) !== draft.skipped || row.source_index !== (draft.sourceIndex ?? null)
    || (row.source_rect_json || '') !== (draft.sourceRect ? JSON.stringify(draft.sourceRect) : '')
}

export function getPageTranslationUnits(pageId: string): TranslationUnitV1[] {
  return ensurePageTranslationUnits(pageId)
}

export function readSavedPageTranslation(pageId: string): Array<{
  unitId: string; sourceText: string; translationText: string; manual: boolean
}> {
  const rows = getStoredRows(pageId)
  if (!rows.some((row) => row.status === 'ready' && !row.stale && !row.skipped)) return []
  const drafts = buildTranslationUnitDrafts(getPage(pageId), rows)
  const byId = new Map(rows.map((row) => [row.unit_id, row]))
  return drafts.flatMap((draft) => {
    const row = byId.get(draft.id)
    if (!row || draft.skipped || row.status !== 'ready' || row.stale || row.source_hash !== draft.sourceHash || !row.translation_text.trim()) {
      return []
    }
    return [{ unitId: row.unit_id, sourceText: draft.sourceText, translationText: row.translation_text, manual: Boolean(row.manual_override) }]
  })
}

function chunkTranslationUnits(units: TranslationUnitV1[]): TranslationUnitV1[][] {
  const batches: TranslationUnitV1[][] = []
  let current: TranslationUnitV1[] = []
  let currentChars = 0
  for (const unit of units) {
    const nextChars = unit.sourceText.length + unit.id.length + 4
    if (current.length > 0 && (current.length >= PAGE_TRANSLATION_MAX_UNITS || currentChars + nextChars > PAGE_TRANSLATION_MAX_CHARS)) {
      batches.push(current)
      current = []
      currentChars = 0
    }
    current.push(unit)
    currentChars += nextChars
  }
  if (current.length > 0) batches.push(current)
  return batches
}

function isRetryableTranslationError(error: unknown): boolean {
  return /429|rate limit|too many requests|timeout|timed out|temporar|network|fetch failed|503|502/i.test(getErrorMessage(error))
}

async function runTranslationTaskWithBackoff(text: string, options: Parameters<typeof runAiTask>[2]): Promise<string> {
  let lastError: unknown
  for (let attempt = 0; attempt <= TRANSLATION_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await runAiTask('translate', text, options)
    } catch (error) {
      lastError = error
      if (!isRetryableTranslationError(error) || attempt >= TRANSLATION_RETRY_DELAYS_MS.length) throw error
      await new Promise((resolve) => setTimeout(resolve, TRANSLATION_RETRY_DELAYS_MS[attempt]))
    }
  }
  throw lastError
}

function normalizeDigitsForComparison(value: string): string {
  const digitMap: Record<string, string> = {
    '０': '0',
    '１': '1',
    '２': '2',
    '３': '3',
    '４': '4',
    '５': '5',
    '６': '6',
    '７': '7',
    '８': '8',
    '９': '9',
    '⁰': '0',
    '¹': '1',
    '²': '2',
    '³': '3',
    '⁴': '4',
    '⁵': '5',
    '⁶': '6',
    '⁷': '7',
    '⁸': '8',
    '⁹': '9',
  }
  return String(value || '').replace(/[０-９⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (char) => digitMap[char] || char)
}

function hasPreservedNumbers(source: string, translation: string): boolean {
  const sourceNumbers = normalizeDigitsForComparison(source).match(/\d+/g) || []
  if (sourceNumbers.length === 0) return true
  const normalizedTranslation = normalizeDigitsForComparison(translation)
  return sourceNumbers.every((value) => normalizedTranslation.includes(value))
}

async function translateBatch(
  units: TranslationUnitV1[],
  request: PageTranslationRequest,
  mode: TranslationMode,
  documentTitle: string,
  review = false,
): Promise<{ translations: Map<string, string>; invalidIds: string[]; terminologyIds: Set<string> }> {
  const formatted = formatTranslationUnitInput(units)
  const glossary = getActiveTranslationGlossary({
    docId: request.docId, projectId: request.glossaryProjectId, text: units.map((unit) => unit.sourceText).join('\n'),
  })
  const draft = review
    ? units.map((unit) => `[${unit.id}] ${unit.translationText}`).join('\n')
    : ''
  const result = await runTranslationTaskWithBackoff(formatted.input, {
    pageId: request.pageId,
    glossaryProjectId: request.glossaryProjectId,
    glossaryDocId: request.docId,
    translationGlossaryHint: glossary.promptBlock,
    translationStyle: request.style || DEFAULT_TRANSLATION_STYLE,
    translationMode: mode,
    translationUnits: true,
    translationReview: review,
    previousTranslation: draft,
    documentTitle,
    pageContextBefore: mode === 'fast' ? '' : request.pageContextBefore,
    pageContextAfter: mode === 'fast' ? '' : request.pageContextAfter,
    segmentCount: units.length,
  })
  const parsed = parseTranslationUnitOutput(result)
  const translations = new Map<string, string>()
  const invalidIds: string[] = []
  const terminologyIds = new Set<string>()
  for (const unit of units) {
    const raw = parsed.get(unit.id) || ''
    const restored = restoreTranslationText(raw, formatted.protectedById[unit.id]?.placeholders || {})
    const qualityValid = mode === 'fast'
      ? restored.complete && Boolean(restored.text)
      : restored.complete
        && Boolean(restored.text)
        && hasPreservedNumbers(unit.sourceText, restored.text)
        && restored.text.length <= Math.max(80, unit.sourceText.length * 5)
    if (!qualityValid) {
      invalidIds.push(unit.id)
      continue
    }
    const matchedBookTerms = glossary.terms.filter((term) => term.scope === 'book' && termMatchesText(term, unit.sourceText))
    const normalizedTarget = restored.text.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
    const glossaryMismatch = matchedBookTerms.some((term) => {
      const source = term.source_term.toLowerCase()
      if (matchedBookTerms.some((other) => other.source_term.length > source.length
        && other.source_term.toLowerCase().includes(source))) return false
      return !normalizedTarget.includes(term.target_term.normalize('NFKC').replace(/\s+/g, '').toLowerCase())
    })
    if (glossaryMismatch) terminologyIds.add(unit.id)
    translations.set(unit.id, restored.text)
  }
  return { translations, invalidIds, terminologyIds }
}

function getOrCreateUnitTranslationContext(
  page: DocumentPage,
  unit: TranslationUnitV1,
  request: PageTranslationRequest,
  mode: TranslationMode,
  glossarySignature: string,
  documentTitle: string,
  review: boolean,
): TranslationContextSnapshot {
  const canonical = resolveCanonicalPageContent(page.id)
  const contentVersion = canonical.artifactId || canonical.baseArtifactId || `${canonical.source}:${canonical.sourceHash}`
  const provider = getTranslationProviderIdentity()
  const modelSignature = makeModelSignature()
  return createTranslationContextSnapshot({
    unitId: unit.id,
    contentVersion,
    canonicalSourceHash: canonical.sourceHash,
    sourceLocator: {
      schemaVersion: 'stable-reader-locator/v2',
      precision: 'block',
      documentId: page.doc_id,
      sourcePageId: page.id,
      pageNum: Number(page.page_num || 0),
      blockId: unit.blockId,
      contentVersion,
      sourceHash: canonical.sourceHash,
      sourceKind: canonical.source,
      verificationStatus: 'verified',
    },
    mode,
    style: request.style || DEFAULT_TRANSLATION_STYLE,
    providerId: provider.providerId,
    model: provider.model,
    modelSignature,
    parameters: {
      review,
      documentTitle,
      pageContextBefore: mode === 'fast' ? '' : request.pageContextBefore || '',
      pageContextAfter: mode === 'fast' ? '' : request.pageContextAfter || '',
    },
    glossaryVersion: glossarySignature || 'none',
    promptVersion: 'translation-prompt/v1',
    protectorVersion: 'translation-protector/v1',
    normalizerVersion: TRANSLATION_CACHE_VERSION,
  })
}

function beginTranslationBatchAttempts(
  taskId: string,
  page: DocumentPage,
  units: TranslationUnitV1[],
  request: PageTranslationRequest,
  mode: TranslationMode,
  glossarySignature: string,
  documentTitle: string,
  review: boolean,
): Map<string, string> {
  const attempts = new Map<string, string>()
  for (const unit of units) {
    const context = getOrCreateUnitTranslationContext(page, unit, request, mode, glossarySignature, documentTitle, review)
    const attempt = beginTranslationAttempt({ taskId, unitId: unit.id, contextSnapshotId: context.id })
    attempts.set(unit.id, attempt.id)
  }
  return attempts
}

function saveTranslatedUnits(
  pageId: string,
  units: TranslationUnitV1[],
  translations: Map<string, string>,
  invalidIds: Set<string>,
  attemptIds: Map<string, string>,
  quality: Record<string, unknown>,
  terminologyIds: Set<string>,
): void {
  for (const unit of units) {
    const attemptId = attemptIds.get(unit.id)
    if (!attemptId) continue
    const translation = translations.get(unit.id)
    if (invalidIds.has(unit.id) || !translation) {
      failTranslationAttempt(attemptId, invalidIds.has(unit.id) ? 'translation_quality_invalid' : 'translation_result_missing')
      continue
    }
    commitMachineTranslationAttempt({
      attemptId, translationText: translation, quality: { ...quality, glossaryCheckPending: terminologyIds.has(unit.id) },
    })
  }
  notifySearchContentChanged()
}

function saveLegacyPageCache(
  docId: string,
  pageId: string,
  pageNum: number,
  units: TranslationUnitV1[],
  modelSignature: string,
  glossarySignature: string,
  style: TranslationStyle,
): void {
  if (units.some((unit) => !unit.skipped && !isCurrentTranslation(unit))) return
  const sourceText = joinTranslationUnits(units, 'source')
  const translationText = joinTranslationUnits(units, 'translation')
  if (!sourceText || !translationText) return
  const sourceHash = buildTranslationCacheKey({
    docId,
    pageId,
    sourceText,
    modelSignature,
    glossarySignature,
    style,
  })
  const now = new Date().toISOString()
  const sourcePayload = preparePagePayloadUpdate(docId, pageId, 'source_text', sourceText)
  const translationPayload = preparePagePayloadUpdate(docId, pageId, 'translation_text', translationText)
  run(
    `INSERT INTO page_translation_cache (
      id, doc_id, page_id, page_num, source_hash, source_text, source_text_ref,
      translation_text, translation_text_ref, skipped, status, error_message,
      model, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'ready', NULL, ?, ?, ?)
    ON CONFLICT(page_id, source_hash) DO UPDATE SET
      source_text = excluded.source_text,
      source_text_ref = excluded.source_text_ref,
      translation_text = excluded.translation_text,
      translation_text_ref = excluded.translation_text_ref,
      status = excluded.status,
      error_message = NULL,
      model = excluded.model,
      updated_at = excluded.updated_at`,
    [
      nanoid(),
      docId,
      pageId,
      pageNum,
      sourceHash,
      sourcePayload.value,
      sourcePayload.ref,
      translationPayload.value,
      translationPayload.ref,
      modelSignature,
      now,
      now,
    ],
  )
  scheduleDatabaseSave()
}

function isCurrentTranslation(unit: TranslationUnitV1): boolean {
  return unit.status === 'ready' && !unit.stale && Boolean(unit.translationText.trim())
}

function buildPageResult(taskId: string, request: PageTranslationRequest, mode: TranslationMode, units: TranslationUnitV1[]): PageTranslationResult {
  const translatedCount = units.filter((unit) => unit.status === 'ready' && !unit.manualOverride).length
  const cachedCount = units.filter((unit) => unit.status === 'ready' && unit.manualOverride).length
  const failedCount = units.filter((unit) => unit.status === 'error').length
  const skippedCount = units.filter((unit) => unit.skipped).length
  return {
    taskId,
    docId: request.docId,
    pageId: request.pageId,
    pageNum: units[0]?.pageNum || 0,
    mode,
    units,
    sourceText: joinTranslationUnits(units, 'source'),
    translationText: joinTranslationUnits(units, 'translation'),
    translatedCount,
    cachedCount,
    failedCount,
    skippedCount,
    complete: units.length > 0 && units.every((unit) => unit.skipped || isCurrentTranslation(unit)),
  }
}

export async function translatePageUnits(request: PageTranslationRequest): Promise<PageTranslationResult> {
  const taskId = String(request.taskId || '').trim() || nanoid()
  canceledTranslationTaskIds.delete(taskId)
  const mode = normalizeTranslationMode(request.mode)
  const page = getPage(request.pageId)
  if (page.doc_id !== request.docId) throw new Error('页面与文献不匹配')
  const doc = queryOne<Pick<Document, 'title'>>('SELECT title FROM documents WHERE id = ?', [request.docId])
  const modelSignature = makeModelSignature()
  const glossary = getActiveTranslationGlossary({
    docId: request.docId,
    projectId: request.glossaryProjectId,
    text: page.canonical_content?.text || '',
  })
  let units = ensureTranslationUnitsForPage(page)
  const requestedIds = request.unitIds ? new Set(request.unitIds.map(String)) : null
  const eligibleUnits = units.filter((unit) => (
    !unit.skipped
    && !unit.manualOverride
    && (!requestedIds || requestedIds.has(unit.id))
    && (!request.missingOnly || !isCurrentTranslation(unit))
  ))
  const desiredContextIds = new Map(eligibleUnits.map((unit) => [
    unit.id,
    getOrCreateUnitTranslationContext(
      page,
      unit,
      request,
      mode,
      glossary.signature,
      doc?.title || request.documentTitle || '',
      mode === 'quality',
    ).id,
  ]))
  const targetUnits = eligibleUnits.filter((unit) => {
    const activeRevision = getActiveTranslationRevision(unit.id)
    return request.force || unit.status !== 'ready' || unit.stale || !unit.translationText
      || !activeRevision || activeRevision.context_snapshot_id !== desiredContextIds.get(unit.id)
  })
  if (targetUnits.length === 0) return buildPageResult(taskId, request, mode, units)
  const allAttemptIds = beginTranslationBatchAttempts(
    taskId,
    page,
    targetUnits,
    request,
    mode,
    glossary.signature,
    doc?.title || request.documentTitle || '',
    false,
  )

  const now = new Date().toISOString()
  transaction(() => {
    targetUnits.forEach((unit) => {
      run(
        `UPDATE page_translation_units
         SET status = CASE WHEN status = 'ready' AND stale = 0 THEN status ELSE 'processing' END,
             updated_at = ?
         WHERE page_id = ? AND unit_id = ? AND manual_override = 0`,
        [now, request.pageId, unit.id],
      )
    })
  })

  try {
    const batches = chunkTranslationUnits(targetUnits)
    for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
      throwIfTranslationCanceled(taskId)
      const batch = batches[batchIndex]
      const firstPass = await translateBatch(
        batch,
        request,
        mode,
        doc?.title || request.documentTitle || '',
      )
      const { translations, terminologyIds } = firstPass
      const invalidIds = new Set(firstPass.invalidIds)
      const retryIds = new Set([...invalidIds, ...terminologyIds])
      if (retryIds.size > 0) {
        const retryUnits = batch.filter((unit) => retryIds.has(unit.id)).map((unit) => ({
          ...unit,
          translationText: translations.get(unit.id) || '',
        }))
        try {
          const retry = await translateBatch(retryUnits, request, mode, doc?.title || request.documentTitle || '', true)
          for (const [id, translation] of retry.translations) {
            if (!translations.has(id) || !retry.terminologyIds.has(id)) translations.set(id, translation)
            invalidIds.delete(id)
            if (retry.terminologyIds.has(id)) terminologyIds.add(id)
            else terminologyIds.delete(id)
          }
        } catch {
          throwIfTranslationCanceled(taskId)
        }
      }
      saveTranslatedUnits(
        request.pageId,
        batch,
        translations,
        invalidIds,
        allAttemptIds,
        {
          batchIndex,
          batchCount: batches.length,
          targetedRetry: retryIds.size,
          glossaryTermCount: glossary.terms.length,
        },
        terminologyIds,
      )
      throwIfTranslationCanceled(taskId)
      const progressUnits = ensurePageTranslationUnits(request.pageId)
      emitPageTranslationProgress({
        taskId,
        docId: request.docId,
        pageId: request.pageId,
        pageNum: Number(page.page_num || 0),
        mode,
        completedBatches: batchIndex + 1,
        totalBatches: batches.length,
        units: progressUnits,
        sourceText: joinTranslationUnits(progressUnits, 'source'),
        translationText: joinTranslationUnits(progressUnits, 'translation'),
      })
    }

    units = ensurePageTranslationUnits(request.pageId)
    if (mode === 'quality') {
      const translatedIds = new Set(targetUnits.map((unit) => unit.id))
      const reviewTargets = units.filter((unit) =>
        translatedIds.has(unit.id) && !unit.skipped && !unit.manualOverride && !unit.stale && unit.translationText && unit.status === 'ready',
      )
      for (const batch of chunkTranslationUnits(reviewTargets)) {
        throwIfTranslationCanceled(taskId)
        const reviewAttemptIds = beginTranslationBatchAttempts(
          taskId,
          page,
          batch,
          request,
          mode,
          glossary.signature,
          doc?.title || request.documentTitle || '',
          true,
        )
        reviewAttemptIds.forEach((attemptId, unitId) => allAttemptIds.set(unitId, attemptId))
        try {
          const review = await translateBatch(batch, request, mode, doc?.title || request.documentTitle || '', true)
          const invalidIds = new Set(review.invalidIds)
          for (const unit of batch) {
            if (review.terminologyIds.has(unit.id) && unit.quality.glossaryCheckPending !== true) invalidIds.add(unit.id)
          }
          saveTranslatedUnits(request.pageId, batch, review.translations, invalidIds, reviewAttemptIds, { reviewed: true }, review.terminologyIds)
        } catch (error) {
          throwIfTranslationCanceled(taskId)
          const errorMessage = getErrorMessage(error, '译文校核失败')
          reviewAttemptIds.forEach((attemptId) => failTranslationAttempt(attemptId, errorMessage.slice(0, 200)))
        }
      }
      units = ensurePageTranslationUnits(request.pageId)
    }
  } catch (error) {
    const errorMessage = getErrorMessage(error, '页面翻译失败')
    allAttemptIds.forEach((attemptId) => {
      failTranslationAttempt(attemptId, errorMessage.slice(0, 200) || 'translation_failed')
    })
    throw error
  } finally {
    canceledTranslationTaskIds.delete(taskId)
  }

  saveLegacyPageCache(
    request.docId,
    request.pageId,
    Number(page.page_num || 0),
    units,
    modelSignature,
    glossary.signature,
    request.style || DEFAULT_TRANSLATION_STYLE,
  )
  return buildPageResult(taskId, request, mode, units)
}

export function updateTranslationUnit(unitId: string, payload: TranslationUnitUpdatePayload): TranslationUnitV1 | null {
  const row = queryOne<TranslationUnitRow>(
    `SELECT * FROM page_translation_units WHERE unit_id = ? AND target_language = 'zh-CN'`,
    [unitId],
  )
  if (!row) return null
  const translationText = String(payload.translationText || '').trim()
  if (!translationText) throw new Error('translation_text_required')
  commitManualTranslationRevision({
    unitId,
    translationText,
    expectedRevisionId: payload.expectedRevisionId,
    manualOverride: payload.manualOverride,
  })
  notifySearchContentChanged()
  return rowToUnit(queryOne<TranslationUnitRow>(
    `SELECT * FROM page_translation_units WHERE unit_id = ? AND target_language = 'zh-CN'`,
    [unitId],
  ) as TranslationUnitRow)
}

export function clearMachineTranslationUnits(docId: string, pageId?: string): number {
  const rows = queryAll<{ page_id: string; status: TranslationUnitV1['status'] }>(
    `SELECT page_id, status FROM page_translation_units
     WHERE doc_id = ? AND manual_override = 0 ${pageId ? 'AND page_id = ?' : ''}`,
    pageId ? [docId, pageId] : [docId],
  )
  run(
    `UPDATE page_translation_units
     SET translation_text = CASE WHEN skipped = 1 THEN source_text ELSE '' END,
         status = CASE WHEN skipped = 1 THEN 'skipped' ELSE 'pending' END,
         stale = 0, quality_json = '{}', updated_at = ?
     WHERE doc_id = ? AND manual_override = 0 ${pageId ? 'AND page_id = ?' : ''}`,
    pageId ? [new Date().toISOString(), docId, pageId] : [new Date().toISOString(), docId],
  )
  scheduleDatabaseSave()
  if (rows.length > 0) notifySearchContentChanged()
  return rows.length
}

export function getTranslationPageText(pageId: string): { sourceText: string; translationText: string; sourceHash: string } {
  const units = ensurePageTranslationUnits(pageId)
  const sourceText = joinTranslationUnits(units, 'source')
  return {
    sourceText,
    translationText: joinTranslationUnits(units, 'translation'),
    sourceHash: fnv1aTranslationHash(sourceText),
  }
}
