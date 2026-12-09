import { existsSync } from 'fs'
import { join } from 'path'
import { Worker } from 'worker_threads'
import { getErrorMessage } from '../shared/errors'
import type { SearchReindexDocumentResult } from '../shared/types'
import { beginDatabaseActivity, finishDatabaseActivity, updateDatabaseActivity } from './database-lock-monitor'

export interface SearchIndexWorkerTask {
  dbFilePath: string
  dataDir: string
  docId: string
  totalCount: number
  completedCount: number
  incremental?: boolean
  allowFullReindex?: boolean
}

export interface SearchIndexWorkerProgress {
  status: 'queued' | 'processing' | 'completed' | 'error'
  progress?: number
  message?: string
  docId?: string
  totalCount?: number
  completedCount?: number
  errorMessage?: string
}

type WorkerMessage =
  | { type: 'progress'; payload: SearchIndexWorkerProgress }
  | { type: 'result'; result: SearchReindexDocumentResult }
  | { type: 'error'; error: string }

interface ActiveIndexTask {
  progress: (value: SearchIndexWorkerProgress) => void
  succeed: (result: SearchReindexDocumentResult) => void
  fail: (error: Error) => void
}

let indexWorker: Worker | null = null
let activeTask: ActiveIndexTask | null = null
let shuttingDown = false

function getWorkerScriptPath(): string | null {
  const workerPath = join(__dirname, 'search-index-worker.js')
  return existsSync(workerPath) ? workerPath : null
}

export function isSearchIndexWorkerAvailable(): boolean {
  return !!getWorkerScriptPath()
}

function getIndexWorker(workerPath: string): Worker {
  if (indexWorker) return indexWorker
  const worker = new Worker(workerPath)
  indexWorker = worker
  worker.on('message', (message: WorkerMessage) => {
    const task = activeTask
    if (indexWorker !== worker || !task || !message || typeof message !== 'object') return
    if (message.type === 'progress') task.progress(message.payload)
    if (message.type === 'result') task.succeed(message.result)
    if (message.type === 'error') task.fail(new Error(message.error || 'Search index worker failed'))
  })
  worker.on('error', (error) => {
    if (indexWorker !== worker) return
    indexWorker = null
    activeTask?.fail(error)
  })
  worker.on('exit', (code) => {
    if (indexWorker !== worker) return
    indexWorker = null
    activeTask?.fail(new Error(`Search index worker exited with code ${code}`))
  })
  return worker
}

export function runSearchIndexWorkerTask(
  task: SearchIndexWorkerTask,
  onProgress: (progress: SearchIndexWorkerProgress) => void,
): Promise<SearchReindexDocumentResult> {
  const workerPath = getWorkerScriptPath()
  if (!workerPath) {
    return Promise.reject(new Error('Search index worker script not found'))
  }
  if (activeTask || shuttingDown) return Promise.reject(new Error('Search index worker is unavailable'))
  const worker = getIndexWorker(workerPath)

  const databaseActivityId = beginDatabaseActivity({
    category: 'search-index',
    label: '后台全文索引',
    state: 'running',
    detail: `正在处理第 ${task.completedCount + 1}/${task.totalCount} 篇`,
  })

  return new Promise<SearchReindexDocumentResult>((resolve, reject) => {
    const finish = (callback: () => void): void => {
      activeTask = null
      worker.unref()
      finishDatabaseActivity(databaseActivityId)
      callback()
    }
    activeTask = {
      progress: (payload) => {
        updateDatabaseActivity(databaseActivityId, {
          state: payload.status === 'queued' ? 'queued' : 'running',
          detail: payload.message || `正在处理第 ${task.completedCount + 1}/${task.totalCount} 篇`,
        })
        onProgress(payload)
      },
      succeed: (result) => finish(() => resolve(result)),
      fail: (error) => finish(() => reject(error)),
    }
    try {
      worker.ref()
      worker.postMessage({ type: 'indexDocument', task })
    } catch (error) {
      activeTask.fail(new Error(getErrorMessage(error)))
    }
  }).catch((error: unknown) => {
    throw new Error(getErrorMessage(error))
  })
}

export async function shutdownSearchIndexWorkers(): Promise<void> {
  shuttingDown = true
  const worker = indexWorker
  indexWorker = null
  activeTask?.fail(new Error('Search index worker is shutting down'))
  if (worker) await worker.terminate()
}
