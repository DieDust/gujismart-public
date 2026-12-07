import type { OcrProgressPhase } from '../shared/types'

export type PaddlePdfStage =
  | 'preparing'
  | 'waiting_job_slot'
  | 'waiting_upload_slot'
  | 'uploading'
  | 'retrying_upload'
  | 'submitted'
  | 'queued'
  | 'recognizing'
  | 'querying'
  | 'waiting_result'
  | 'downloading'
  | 'saving'
  | 'saved'
  | 'failed'

interface PaddlePdfProgressUpdate {
  pdfStage?: PaddlePdfStage
  chunkIndex?: number
  totalChunks?: number
  errorMessage?: string
  retryAt?: number
  fallbackReason?: string
}

const stageText: Record<PaddlePdfStage, string> = {
  preparing: '正在准备 PDF',
  waiting_job_slot: '等待软件分配 OCR 名额',
  waiting_upload_slot: '等待上传通道',
  uploading: '正在上传并等待飞桨受理',
  retrying_upload: '等待重试上传',
  submitted: '飞桨已受理，正在查询进度',
  queued: '飞桨已受理，正在排队',
  recognizing: '飞桨正在识别',
  querying: '飞桨已受理，正在重查进度',
  waiting_result: '飞桨已处理，正在等待结果文件生成',
  downloading: '正在下载飞桨识别结果',
  saving: '正在保存结果',
  saved: '已保存',
  failed: '处理失败',
}

function formatStageElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  if (seconds < 5) return ''
  const minutes = Math.floor(seconds / 60)
  return minutes > 0 ? `（${minutes} 分 ${seconds % 60} 秒）` : `（${seconds} 秒）`
}

export function getPaddlePdfProviderStage(payload: {
  status?: string
  state?: string
  retryingStatusQuery?: boolean
  awaitingResultFile?: boolean
}): PaddlePdfStage {
  if (payload.retryingStatusQuery) return 'querying'
  if (payload.awaitingResultFile) return 'waiting_result'
  const state = String(payload.status || payload.state || '').toLowerCase()
  if (state === 'pending' || state === 'queued' || state === 'waiting') return 'queued'
  return 'recognizing'
}

export function createPaddlePdfProgress(targetPageCount: number) {
  const chunks = new Map<number, { stage: PaddlePdfStage; since: number; detail?: string; retryAt?: number }>()
  let plannedChunks = 0
  let preparation = stageText.preparing
  let preparationSince = Date.now()

  return {
    update(payload: PaddlePdfProgressUpdate, now = Date.now()): void {
      if (!payload.chunkIndex) {
        if (payload.fallbackReason) {
          chunks.clear()
          plannedChunks = 0
          preparation = payload.fallbackReason
          preparationSince = now
        }
        return
      }
      if (!payload.pdfStage) return
      const previous = chunks.get(payload.chunkIndex)
      plannedChunks = Math.max(plannedChunks, payload.totalChunks || 0, payload.chunkIndex)
      chunks.set(payload.chunkIndex, {
        stage: payload.pdfStage,
        since: previous?.stage === payload.pdfStage ? previous.since : now,
        detail: payload.pdfStage === 'retrying_upload' || payload.pdfStage === 'querying' ? payload.errorMessage : undefined,
        retryAt: payload.retryAt,
      })
    },
    describe(now = Date.now()): { phase: OcrProgressPhase; message: string } {
      const active = [...chunks].filter(([, chunk]) => chunk.stage !== 'saved' && chunk.stage !== 'failed')
      if (chunks.size === 0) {
        const target = targetPageCount > 0 ? `，待识别 ${targetPageCount} 页` : ''
        return { phase: 'ocr', message: `${preparation}${target}${formatStageElapsed(now - preparationSince)}` }
      }
      const savedChunks = [...chunks.values()].filter((chunk) => chunk.stage === 'saved').length
      const failedChunks = [...chunks.values()].filter((chunk) => chunk.stage === 'failed').length
      if (active.length === 0) {
        const saved = plannedChunks > 1 ? `已保存 ${savedChunks}/${plannedChunks} 片` : 'OCR 结果已保存'
        const failed = failedChunks > 0 ? `${failedChunks} 片待重试` : ''
        return { phase: 'saving', message: failedChunks > 0 && savedChunks === 0 ? failed : [saved, failed].filter(Boolean).join(' · ') }
      }
      const parts = active.sort(([left], [right]) => left - right).map(([index, chunk]) => {
        const label = plannedChunks > 1 ? `第 ${index}/${plannedChunks} 片` : targetPageCount > 0 ? `${targetPageCount} 页` : 'PDF'
        const action = chunk.detail || stageText[chunk.stage]
        const wait = chunk.retryAt ? Math.max(0, Math.ceil((chunk.retryAt - now) / 1000)) : 0
        const timing = wait > 0 ? `，${wait} 秒后尝试提交` : formatStageElapsed(now - chunk.since)
        return `${label} ${action}${timing}`
      })
      const queued = active.every(([, chunk]) => (
        chunk.stage === 'queued' || chunk.stage === 'waiting_job_slot'
        || chunk.stage === 'waiting_upload_slot' || chunk.stage === 'retrying_upload'
      ))
      const saving = active.every(([, chunk]) => (
        chunk.stage === 'waiting_result' || chunk.stage === 'downloading' || chunk.stage === 'saving'
      ))
      return { phase: queued ? 'queued' : saving ? 'saving' : 'ocr', message: parts.join(' · ') }
    },
  }
}
