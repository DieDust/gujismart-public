import { randomUUID } from 'node:crypto'
import type { Stats } from 'node:fs'
import { lstat, realpath } from 'node:fs/promises'
import { basename, dirname, relative, resolve, sep } from 'node:path'
import type { LibraryFolderRecoveryPreview } from '../shared/types'
import { getDatabase, getDataDir, queryAll, scheduleDatabaseSave, transactionAsync } from './database'
import { scanCanonicalExternalFolder } from './external-folder-boundary'
import { findManagedLibraryOriginal, getLibraryArchiveRoot } from './library-file-sync'
import { ensureLibraryFolder, ensureLibraryImportRoot, findLibraryImportRoot } from './library-folder-placement'
import { assertDocumentIdsInLibraryProject, getActiveLibraryProjectId } from './library-projects'
import { markLibraryStateCacheDirty, scheduleLibraryFolderCountsRefresh } from './library-state-cache'
import { classifyPathContainment } from './managed-path-boundary'
import { getFileFingerprintAsync } from './pdf-assets'

interface RecoveryDocument {
  id: string
  title: string | null
  file_path: string | null
  metadata: string | null
}

interface FolderMatch {
  document: RecoveryDocument
  segments: string[]
  sourcePath: string
  sourceVersion: string
}

export interface LibraryFolderRecoveryPlan {
  projectId: string
  rootPath: string
  importRoot: ReturnType<typeof findLibraryImportRoot>
  matches: FolderMatch[]
  preview: LibraryFolderRecoveryPreview
}

const FINGERPRINT_FIELDS = [
  ['file_sha256', 'file_size_bytes'],
  ['pdf_sha256', 'pdf_size_bytes'],
  ['pdf_original_sha256', 'pdf_original_size_bytes'],
  ['pdf_stored_sha256', 'pdf_stored_size_bytes'],
  ['pdf_repository_source_sha256', 'pdf_repository_source_size_bytes'],
]

function readMetadata(raw: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw || '{}')
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch {
    // Older records can have incomplete metadata. The managed original is a fallback.
  }
  return {}
}

function sourceVersion(info: Stats): string {
  return [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':')
}

function fileNameKey(value: string): string {
  return basename(value).normalize('NFC').toLowerCase()
}

async function verifiedSourceStat(rootPath: string, sourcePath: string): Promise<Stats> {
  const info = await lstat(sourcePath)
  if (!info.isFile() || info.isSymbolicLink() || classifyPathContainment(rootPath, sourcePath) !== 'descendant'
    || classifyPathContainment(sourcePath, await realpath(sourcePath)) !== 'same') {
    throw new Error('原目录中的文件已变更')
  }
  return info
}

function existingAssignments(projectId: string, rootId: string | null) {
  const children = new Map(queryAll<{ id: string; name: string; parent_id: string | null }>(
    'SELECT id, name, parent_id FROM folders WHERE library_project_id = ? ORDER BY created_at DESC, id DESC', [projectId],
  ).map(({ id, name, parent_id }) => [JSON.stringify([parent_id, name]), id]))
  const relations = new Set(queryAll<{ doc_id: string; folder_id: string }>(
    'SELECT df.doc_id, df.folder_id FROM document_folders df JOIN folders f ON f.id = df.folder_id WHERE f.library_project_id = ?',
    [projectId],
  ).map(({ doc_id, folder_id }) => JSON.stringify([doc_id, folder_id])))
  return ({ document, segments }: FolderMatch) => {
    let id = rootId
    for (const name of segments) {
      if (!id) return false
      id = children.get(JSON.stringify([id, name])) || null
    }
    return Boolean(id && relations.has(JSON.stringify([document.id, id])))
  }
}

export async function previewLibraryFolderRecovery(
  projectId: string,
  selectedPath: string,
  supportedExtensions: ReadonlySet<string>,
  signal: AbortSignal,
): Promise<LibraryFolderRecoveryPlan> {
  const dataDir = await realpath(getDataDir())
  const excluded = [resolve(dataDir, 'storage'), await getLibraryArchiveRoot()]
  const rootPath = await realpath(selectedPath)
  const rootName = basename(rootPath)
  if (!rootName || excluded.some((path) => classifyPathContainment(path, rootPath) !== 'outside')) {
    throw new Error('请选择导入前存放原文件的目录')
  }
  const files = await scanCanonicalExternalFolder(selectedPath, supportedExtensions, { excludeRoots: excluded, signal })
  const inputSizes = new Set(files.map(({ size }) => size))
  const byHash = new Map<string, Set<RecoveryDocument>>()
  const knownSizes = new Set<number>()
  const namesWithoutSize = new Set<string>()
  const documents = queryAll<RecoveryDocument>(
    `SELECT d.id, d.title, d.file_path, d.metadata FROM documents d JOIN library_project_documents lp ON lp.document_id = d.id
     WHERE lp.project_id = ? AND COALESCE(d.import_status, '') <> 'deleting'`, [projectId],
  )
  const remember = (doc: RecoveryDocument, hash: string, size: number, originalName: string) => {
    const matches = byHash.get(hash) || new Set<RecoveryDocument>()
    matches.add(doc)
    byHash.set(hash, matches)
    if (Number.isSafeInteger(size) && size > 0) knownSizes.add(size)
    else if (originalName) namesWithoutSize.add(fileNameKey(originalName))
  }
  for (const doc of documents) {
    signal.throwIfAborted()
    const metadata = readMetadata(doc.metadata)
    const names = [metadata.original_file_name, doc.file_path].filter((name): name is string => typeof name === 'string' && Boolean(name))
    let hasFingerprint = false
    for (const [shaField, sizeField] of FINGERPRINT_FIELDS) {
      const hash = String(metadata[shaField] || '').toLowerCase()
      if (!/^[\da-f]{64}$/.test(hash)) continue
      remember(doc, hash, Number(metadata[sizeField]), names[0] || '')
      hasFingerprint = true
    }
    if (hasFingerprint || !files.length) continue

    const original = await findManagedLibraryOriginal(dataDir, doc.id, doc.file_path)
    if (!original) continue
    const stat = await lstat(original.path).catch(() => null)
    if (!stat || !inputSizes.has(stat.size)) continue
    const fingerprint = await getFileFingerprintAsync(original.path).catch(() => null)
    const current = await findManagedLibraryOriginal(dataDir, doc.id, doc.file_path)
    if (fingerprint && current?.identity === original.identity) {
      remember(doc, fingerprint.sha256, fingerprint.sizeBytes, basename(original.path))
    }
  }

  const proposals = new Map<string, FolderMatch[]>()
  let unmatchedFiles = 0
  let ambiguousFiles = 0
  let unreadableFiles = 0
  for (const file of files) {
    signal.throwIfAborted()
    if (!knownSizes.has(file.size) && !namesWithoutSize.has(fileNameKey(file.name))) {
      unmatchedFiles++
      continue
    }
    try {
      const before = await verifiedSourceStat(rootPath, file.path)
      const fingerprint = await getFileFingerprintAsync(file.path)
      const version = sourceVersion(await verifiedSourceStat(rootPath, file.path))
      if (sourceVersion(before) !== version) throw new Error('原文件扫描期间发生更改')
      const possible = byHash.get(fingerprint.sha256)
      if (!possible?.size) {
        unmatchedFiles++
      } else if (possible.size > 1) {
        ambiguousFiles++
      } else {
        const [document] = possible
        const rows = proposals.get(document.id) || []
        const segments = relative(rootPath, dirname(file.path)).split(sep).filter(Boolean)
        rows.push({ document, segments, sourcePath: file.path, sourceVersion: version })
        proposals.set(document.id, rows)
      }
    } catch {
      unreadableFiles++
    }
  }
  signal.throwIfAborted()

  const importRoot = findLibraryImportRoot(projectId, null, rootPath, rootName)
  const isAlreadyAssigned = existingAssignments(projectId, importRoot.id)
  const matches: FolderMatch[] = []
  let alreadyAssigned = 0
  for (const entries of proposals.values()) {
    if (new Set(entries.map(({ segments }) => JSON.stringify(segments))).size > 1) {
      ambiguousFiles += entries.length
    } else if (isAlreadyAssigned(entries[0])) {
      alreadyAssigned++
    } else {
      matches.push(entries[0])
    }
  }
  const preview: LibraryFolderRecoveryPreview = {
    id: randomUUID(), rootName: importRoot.name, scannedFiles: files.length,
    additions: matches.length, alreadyAssigned, unmatchedFiles, ambiguousFiles, unreadableFiles,
    examples: matches.slice(0, 60).map(({ document, segments }) => ({
      docId: document.id, title: document.title || basename(document.file_path || ''), folderPath: [importRoot.name, ...segments],
    })),
  }
  return { projectId, rootPath, importRoot, matches, preview }
}

export async function applyLibraryFolderRecovery(plan: LibraryFolderRecoveryPlan): Promise<{ applied: number }> {
  if (!plan.matches.length) return { applied: 0 }
  const { projectId, rootPath, importRoot, matches } = plan
  if (getActiveLibraryProjectId() !== projectId) throw new Error('文献项目已切换，请重新扫描目录')
  for (const { sourcePath, sourceVersion: expected } of matches) {
    const current = await verifiedSourceStat(rootPath, sourcePath).catch(() => null)
    if (!current || sourceVersion(current) !== expected) throw new Error('原目录有文件发生了更改，请重新扫描目录')
  }
  let applied = 0
  await transactionAsync(() => {
    if (getActiveLibraryProjectId() !== projectId) throw new Error('文献项目已切换，请重新扫描目录')
    const currentRoot = findLibraryImportRoot(projectId, null, rootPath, basename(rootPath))
    if (currentRoot.id !== importRoot.id || currentRoot.name !== importRoot.name) throw new Error('文库中的目标文件夹已更改，请重新扫描目录')
    assertDocumentIdsInLibraryProject(matches.map(({ document }) => document.id), projectId)
    const rootId = ensureLibraryImportRoot(projectId, null, rootPath, basename(rootPath))
    const resolved = new Map<string, string>()
    const insert = getDatabase().prepare('INSERT OR IGNORE INTO document_folders (doc_id, folder_id) VALUES (?, ?)')
    for (const { document, segments } of matches) {
      let destination = rootId
      for (const name of segments) {
        const key = JSON.stringify([destination, name])
        destination = resolved.get(key) || ensureLibraryFolder(projectId, destination, name).id
        resolved.set(key, destination)
      }
      applied += Number(insert.run(document.id, destination).changes)
    }
  })
  scheduleDatabaseSave()
  markLibraryStateCacheDirty([projectId])
  scheduleLibraryFolderCountsRefresh([projectId])
  return { applied }
}
