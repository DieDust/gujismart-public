import { useMemo, useState, type CSSProperties } from 'react'
import { Button, Input, Select, Space, message } from 'antd'
import { CloseOutlined, CopyOutlined, EditOutlined, RedoOutlined } from '@ant-design/icons'
import { getErrorMessage } from '@shared/errors'
import {
  buildParallelTranslationSegments,
  splitTextForParallelTranslation,
  type ParallelTranslationSegment,
} from '@shared/parallel-translation'
import { splitTranslationParagraphs } from '@shared/translation-units'
import type { TranslationUnitV1 } from '@shared/types'
import './ParallelTranslationView.css'

export { buildParallelTranslationSegments, splitTextForParallelTranslation }
export type { ParallelTranslationSegment }

type ComparisonLayout = 'columns' | 'alternating' | 'translation'
const LAYOUT_KEY = 'gujismart.reader.translationLayout.v1'

function preferredLayout(): ComparisonLayout {
  try {
    const value = localStorage.getItem(LAYOUT_KEY)
    if (value === 'alternating' || value === 'translation') return value
  } catch {
    // The reader can still use its default layout.
  }
  return 'columns'
}

function getDisplayTranslationForUnit(unit: TranslationUnitV1): string {
  if (unit.skipped || unit.status !== 'ready' || unit.stale) return ''
  return unit.translationText
}

interface ParallelTranslationViewProps {
  title: string
  pageLabel: string
  sourceText: string
  translationText?: string
  loading?: boolean
  skipped?: boolean
  themeName: 'paper' | 'sepia' | 'dark'
  themeStyle: { page: string; text: string; muted: string; border: string }
  fontSize: number
  lineHeight: number
  pageMetrics?: { pageWidth: number; pageHeight: number }
  adaptivePages?: boolean
  activeSegmentId?: string
  onActiveSegmentChange?: (segmentId: string) => void
  onSelectedTextChange?: (text: string) => void
  units?: TranslationUnitV1[]
  onUpdateUnit?: (unitId: string, translationText: string, expectedRevisionId: string | null) => Promise<void> | void
  onRetranslateUnit?: (unitId: string) => Promise<void> | void
  onResumePage?: () => void
  onClose?: () => void
}

type Edit = { unitId: string; text: string; revisionId: string | null }

export default function ParallelTranslationView({
  title, pageLabel, sourceText, translationText = '', loading = false, skipped = false,
  themeName, themeStyle, fontSize, lineHeight, pageMetrics, adaptivePages,
  activeSegmentId = '', onActiveSegmentChange, onSelectedTextChange, units = [],
  onUpdateUnit, onRetranslateUnit, onResumePage, onClose,
}: ParallelTranslationViewProps) {
  const [layout, setLayout] = useState(preferredLayout)
  const [editing, setEditing] = useState<Edit | null>(null)
  const [saving, setSaving] = useState(false)
  const [retryingUnitId, setRetryingUnitId] = useState('')
  const legacySegments = useMemo(() => {
    if (units.length) return []
    if (translationText && !skipped) return buildParallelTranslationSegments(sourceText, translationText)
    return splitTranslationParagraphs(sourceText).map((source, index) => ({
      id: 'paragraph-' + index, source, translation: '',
    }))
  }, [skipped, sourceText, translationText, units.length])
  const rows = units.length ? units.filter((unit) => unit.sourceText).map((unit) => ({
    id: unit.id, source: unit.sourceText, translation: getDisplayTranslationForUnit(unit), unit,
  })) : legacySegments.map((row) => ({ ...row, unit: undefined }))
  const translatable = rows.filter(({ unit, source }) => source.trim() && !skipped && !unit?.skipped)
  const readyCount = translatable.filter((row) => row.translation.trim()).length
  const hasPending = translatable.some((row) => !row.translation && !row.unit?.manualOverride)
  const busy = loading || Boolean(retryingUnitId)
  const colors = {
    '--translation-paper': themeStyle.page,
    '--translation-ink': themeStyle.text,
    '--translation-muted': themeStyle.muted,
    '--translation-border': themeStyle.border,
    '--translation-accent': themeName === 'dark' ? '#edc58d' : '#8b501d',
    '--translation-font-size': fontSize + 'px',
    '--translation-leading': lineHeight,
    '--translation-width': adaptivePages && pageMetrics ? Math.max(680, pageMetrics.pageWidth * 2) + 'px' : '1540px',
  } as CSSProperties

  function activate(id: string): void {
    onActiveSegmentChange?.(id)
    onSelectedTextChange?.(window.getSelection()?.toString().trim() || '')
  }

  async function saveUnit(): Promise<void> {
    if (!editing || !onUpdateUnit || !editing.text.trim()) return
    setSaving(true)
    try {
      await onUpdateUnit(editing.unitId, editing.text, editing.revisionId)
      setEditing(null)
      message.success('已保存本段译文')
    } catch (error) {
      message.error(getErrorMessage(error, '保存译文失败'))
    } finally {
      setSaving(false)
    }
  }

  async function retryUnit(id: string): Promise<void> {
    if (!onRetranslateUnit) return
    setRetryingUnitId(id)
    try {
      await onRetranslateUnit(id)
    } catch (error) {
      message.error(getErrorMessage(error, '重译失败'))
    } finally {
      setRetryingUnitId('')
    }
  }

  async function copyComparison(): Promise<void> {
    const text = rows.filter((row) => row.translation).map((row) => row.source + '\n' + row.translation).join('\n\n')
    try {
      await navigator.clipboard.writeText(text)
      message.success('已复制有译文的段落及其原文')
    } catch {
      message.error('无法复制原译对照')
    }
  }

  return (
    <section
      className="translation-comparison"
      aria-label="原译对照"
      data-reader-translation-compare="true"
      data-translation-layout={layout}
      style={colors}
    >
      <div className="translation-comparison__toolbar">
        <div className="translation-comparison__context">
          {title ? <span className="translation-comparison__title" title={title}>{title}</span> : null}
          <span>{pageLabel}</span>
          <span role="status">
            {translatable.length ? '已译 ' + readyCount + ' / ' + translatable.length + ' 段' : skipped ? '本页无需翻译' : ''}
            {loading ? ' · 翻译中' : ''}
          </span>
        </div>
        <Space wrap size={6}>
          <Select
            aria-label="原译布局"
            size="small"
            value={layout}
            options={[
              { value: 'columns', label: '左右并排' },
              { value: 'alternating', label: '上下对照' },
              { value: 'translation', label: '仅译文' },
            ]}
            onChange={(value) => {
              setLayout(value)
              try { localStorage.setItem(LAYOUT_KEY, value) } catch { /* Preference is kept for this view. */ }
            }}
          />
          {onResumePage && hasPending && !busy ? (
            <Button size="small" type="primary" onClick={onResumePage}>
              {readyCount > 0 ? '继续翻译' : '翻译本页'}
            </Button>
          ) : null}
          <Button size="small" type="text" icon={<CopyOutlined />} disabled={!readyCount} onClick={() => void copyComparison()}>
            复制对照
          </Button>
          {onClose ? <Button aria-label="关闭翻译" title="关闭翻译" size="small" type="text" icon={<CloseOutlined />} onClick={onClose} /> : null}
        </Space>
      </div>

      <div className="translation-comparison__body">
        <div className="translation-comparison__columns" aria-hidden="true">
          <span>原文</span><span>译文</span>
        </div>
        {rows.map(({ id, source, translation, unit }) => {
          const editingThisUnit = editing?.unitId === id
          const status = unit?.stale
            ? '原文已变化'
            : unit?.status === 'error'
              ? '翻译失败'
              : unit?.manualOverride
                ? '人工译文'
                  : unit?.quality.glossaryCheckPending === true ? '术语待核对' : ''
          return (
            <article key={id} className="translation-comparison__pair" data-active={activeSegmentId === id || undefined}>
              <div className="translation-comparison__cell" data-parallel-segment-id={id} data-parallel-side="source" onMouseUp={() => activate(id)}>
                <div className="translation-comparison__side-label">原文</div>
                <div className="translation-comparison__text" dir="auto">{source}</div>
              </div>
              <div className="translation-comparison__cell" data-parallel-segment-id={id} data-parallel-side="translation" onMouseUp={() => activate(id)}>
                <div className="translation-comparison__side-label">译文</div>
                {editing && editingThisUnit ? (
                  <Space direction="vertical" size={8} style={{ width: '100%' }}>
                    <Input.TextArea
                      aria-label="本段译文"
                      autoFocus
                      autoSize={{ minRows: 3, maxRows: 12 }}
                      value={editing.text}
                      onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                    />
                    <Space>
                      <Button size="small" type="primary" loading={saving} disabled={!editing.text.trim()} onClick={() => void saveUnit()}>保存译文</Button>
                      <Button size="small" disabled={saving} onClick={() => setEditing(null)}>取消</Button>
                    </Space>
                  </Space>
                ) : (
                  <>
                    {translation ? (
                      <div className="translation-comparison__text" dir="auto">{translation}</div>
                    ) : skipped || unit?.skipped ? (
                      <div className="translation-comparison__muted">保留原文</div>
                    ) : unit?.stale && unit.translationText ? (
                      <details className="translation-comparison__previous">
                        <summary>查看上一版译文</summary>
                        <div className="translation-comparison__text" dir="auto">{unit.translationText}</div>
                      </details>
                    ) : (
                      <div className="translation-comparison__muted">
                        {retryingUnitId === id ? '重译中' : loading && unit?.status !== 'error' ? '正在翻译' : '待翻译'}
                      </div>
                    )}
                    {unit && !unit.skipped ? (
                      <div className="translation-comparison__actions">
                        {status ? <span className="translation-comparison__muted">{status}</span> : null}
                        <Space size={4}>
                          {onUpdateUnit ? (
                            <Button size="small" type="text" icon={<EditOutlined />} aria-label="编辑本段译文"
                              onClick={() => setEditing({ unitId: id, text: unit.translationText, revisionId: unit.currentRevisionId || null })}>
                              编辑
                            </Button>
                          ) : null}
                          {onRetranslateUnit && !unit.manualOverride ? (
                            <Button size="small" type="text" icon={<RedoOutlined />} aria-label="重译本段"
                              disabled={busy && retryingUnitId !== id} loading={retryingUnitId === id} onClick={() => void retryUnit(id)}>
                              重译
                            </Button>
                          ) : null}
                        </Space>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
