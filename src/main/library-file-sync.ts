import type { Stats } from 'node:fs'
import { lstat, realpath } from 'node:fs/promises'
import { dirname, isAbsolute, resolve } from 'node:path'
import { getDataDir, queryAll, queryOne, resolveManagedStoragePath } from './database'
import { classifyPathContainment } from './managed-path-boundary'
import { resolveCanonicalRepositoryPdfPathAsync } from './pdf-assets'

// Historical mirrors may contain user edits. Keep the import exclusion but
// never create, reconcile or remove any of their files.
const LIBRARY_DIRECTORY = '文献目录'

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException)?.code
}

async function pathStats(path: string): Promise<Stats | undefined> {
  try {
    return await lstat(path)
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error
    return undefined
  }
}

function pathKey(value: string): string {
  return process.platform === 'win32' ? value.toLowerCase() : value
}

function fileIdentity(info: Stats): string {
  return [info.dev, info.ino, info.size, info.mtimeMs].join(':')
}

export async function getLibraryArchiveRoot(): Promise<string> {
  return resolve(await realpath(getDataDir()), LIBRARY_DIRECTORY)
}

export async function findManagedLibraryOriginal(dataDir: string, docId: string, filePath: string | null): Promise<{
  path: string; identity: string
} | undefined> {
  if (!filePath || !docId || /[\\/]/.test(docId) || docId === '.' || docId === '..') return undefined
  const root = resolve(dataDir, 'storage', docId)
  const candidate = resolveManagedStoragePath(filePath, docId, { verifyExists: false })
  if (classifyPathContainment(root, candidate) !== 'descendant') return undefined
  const info = await pathStats(candidate)
  if (!info?.isFile() || info.isSymbolicLink()) return undefined
  const actual = await realpath(candidate)
  if (pathKey(resolve(actual)) !== pathKey(resolve(candidate))) return undefined
  return { path: actual, identity: fileIdentity(info) }
}

// A virtual folder can span several volumes. Locate one original on demand.
export async function getLibraryDiskFolder(projectId: string, folderId: string | null) {
  if (folderId) {
    const folder = queryOne<{ external_path: string | null }>(
      'SELECT external_path FROM folders WHERE library_project_id=? AND id=?', [projectId, folderId])
    if (!folder) throw new Error('文件夹不存在')
    const linked = folder.external_path
    if (linked && isAbsolute(linked) && (await lstat(linked).catch(() => null))?.isDirectory()) {
      return { path: linked, missingFiles: 0 }
    }
  }
  const dataDir = await realpath(getDataDir())
  const rows = queryAll<{ id: string; file_path: string }>(
    `WITH RECURSIVE scope(id) AS (
       SELECT id FROM folders WHERE library_project_id=? AND id=?
       UNION SELECT f.id FROM folders f JOIN scope s ON f.parent_id=s.id WHERE f.library_project_id=?
     ) SELECT d.id, d.file_path FROM library_project_documents m JOIN documents d ON d.id=m.document_id
       WHERE m.project_id=? AND d.file_path <> '' AND d.import_status <> 'deleting'
       AND (? IS NULL OR d.id IN (SELECT doc_id FROM document_folders WHERE folder_id IN scope))
       ORDER BY d.id`, [projectId, folderId, projectId, projectId, folderId])
  let missingFiles = 0
  for (const row of rows) {
    const file = await findManagedLibraryOriginal(dataDir, row.id, row.file_path).catch(() => undefined)
    const path = file?.path || (isAbsolute(row.file_path)
      ? await resolveCanonicalRepositoryPdfPathAsync(row.file_path) : null)
    if (path) return { path: dirname(path), missingFiles }
    missingFiles++
  }
  throw new Error('没有可定位的原件，请检查原件目录或外接磁盘。')
}
