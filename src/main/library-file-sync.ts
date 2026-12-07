import { createHash, randomUUID } from 'node:crypto'
import { constants, type Stats } from 'node:fs'
import { copyFile, link, lstat, mkdir, readFile, realpath, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, resolve } from 'node:path'
import { getDataDir, queryAll, queryOne, resolveManagedStoragePath } from './database'
import { classifyPathContainment } from './managed-path-boundary'

const LIBRARY_DIRECTORY = '文献目录'
const SYNC_INTERVAL_MS = 2500

interface DiskEntry {
  path: string
  identity: string
  owned: boolean
}

interface DiskFile extends DiskEntry {
  docId: string
  sourceIdentity: string
}

interface DiskManifest {
  directories: DiskEntry[]
  files: DiskFile[]
}

interface ProjectRevision {
  id: string
  name: string | null
  revision: number
}

interface DiskSyncResult {
  directories: Map<string, string>
  missingFiles: number
}

const synced = new Map<string, { revision: number; result: DiskSyncResult }>()
const retryAfter = new Map<string, number>()
let activeSync: Promise<DiskSyncResult> | undefined
let timer: NodeJS.Timeout | undefined
let stopping = false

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

function diskName(value: string, fallback: string): string {
  let name = value.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '＿').trim().replace(/[ .]+$/, '')
  if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(name)) name = `_${name}`
  return [...(name || fallback)].slice(0, 72).join('').replace(/[ .]+$/, '') || fallback
}

function pathKey(value: string): string {
  return process.platform === 'win32' ? value.toLowerCase() : value
}

function targetPath(root: string, path: string): string {
  const parts = path.split('/')
  if (parts.some((part) => !part || part === '.' || part === '..' || /[\\:\u0000]/.test(part))) {
    throw new Error('整理目录路径无效')
  }
  const target = resolve(root, ...parts)
  if (classifyPathContainment(root, target) !== 'descendant') throw new Error('整理目录超出文库范围')
  return target
}

function fileIdentity(info: Stats): string {
  return [info.dev, info.ino, info.size, info.mtimeMs].join(':')
}

function directoryIdentity(info: Stats): string {
  return [info.dev, info.ino].join(':')
}

async function checkedDirectory(path: string): Promise<void> {
  const info = await lstat(path)
  if (!info.isDirectory() || info.isSymbolicLink() || pathKey(resolve(await realpath(path))) !== pathKey(resolve(path))) {
    throw new Error('整理目录含有无法跟随的链接或重定向')
  }
}

async function managedRoot(path: string): Promise<string> {
  await mkdir(path, { recursive: true })
  await checkedDirectory(path)
  return path
}

export async function getLibraryArchiveRoot(): Promise<string> {
  return resolve(await realpath(getDataDir()), LIBRARY_DIRECTORY)
}

async function readManifest(path: string): Promise<DiskManifest> {
  const info = await pathStats(path)
  if (!info) return { directories: [], files: [] }
  if (!info.isFile() || info.isSymbolicLink()) throw new Error('整理目录记录不可读取')
  const data = JSON.parse(await readFile(path, 'utf8')) as DiskManifest
  if (!Array.isArray(data.directories) || !Array.isArray(data.files)) throw new Error('整理目录记录格式无效')
  return data
}

async function saveManifest(path: string, manifest: DiskManifest): Promise<void> {
  const temp = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temp, JSON.stringify(manifest), { flag: 'wx' })
    await rename(temp, path)
  } finally {
    await unlink(temp).catch(() => undefined)
  }
}

function availableNames(stem: string, extension = ''): Iterable<string> {
  return {
    *[Symbol.iterator]() {
      yield stem + extension
      for (let number = 2; number <= 10000; number++) yield `${stem} (${number})${extension}`
    },
  }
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

function getRevision(projectId: string): ProjectRevision {
  return queryOne<ProjectRevision>(
    `SELECT ? AS id, (SELECT name FROM library_projects WHERE id = ?) AS name,
       COALESCE((SELECT revision FROM library_file_revisions WHERE project_id = ?), 0) AS revision`,
    [projectId, projectId, projectId],
  )!
}

async function reconcileProject(project: ProjectRevision): Promise<DiskSyncResult> {
  const dataDir = await realpath(getDataDir())
  const root = await managedRoot(resolve(dataDir, LIBRARY_DIRECTORY))
  const state = await managedRoot(resolve(dataDir, '.library-file-sync'))
  const projectKey = createHash('sha256').update(project.id).digest('hex').slice(0, 12)
  const manifestPath = resolve(state, `${projectKey}.json`)
  const previous = await readManifest(manifestPath)
  const oldDirectories = new Map(previous.directories.map((entry) => [pathKey(entry.path), entry]))
  const oldFiles = new Map(previous.files.map((entry) => [pathKey(entry.path), entry]))
  const previousByDocument = new Map<string, DiskFile[]>()
  for (const entry of previous.files) {
    const entries = previousByDocument.get(entry.docId) || []
    entries.push(entry)
    previousByDocument.set(entry.docId, entries)
  }
  const next: DiskManifest = { directories: [], files: [] }
  const directories = new Map<string, string>()
  const used = new Set<string>()
  let missingFiles = 0

  async function createFolder(id: string, parent: string, preferredName: string): Promise<string> {
    for (const name of availableNames(preferredName)) {
      const path = parent ? `${parent}/${name}` : name
      const key = pathKey(path)
      if (used.has(key)) continue
      const target = targetPath(root, path)
      await checkedDirectory(dirname(target))
      const before = await pathStats(target)
      if (before && (!before.isDirectory() || before.isSymbolicLink())) continue
      if (!before) await mkdir(target)
      await checkedDirectory(target)
      const identity = directoryIdentity(await lstat(target))
      const known = oldDirectories.get(key)
      const owned = !before || (known?.identity === identity && known.owned)
      if (before && owned && known && basename(known.path) !== name && process.platform === 'win32') {
        await rename(resolve(dirname(target), basename(known.path)), target)
      }
      next.directories.push({ path, identity, owned })
      used.add(key)
      directories.set(id, path)
      return path
    }
    throw new Error('整理目录里有过多同名项目')
  }

  async function copyDocument(docId: string, folder: string, name: string, source: {path: string; identity: string}, reusePath?: string): Promise<void> {
    const extension = extname(name)
    const stem = diskName(basename(name, extension), '文献')
    for (const name of availableNames(stem, extension)) {
      const path = `${folder}/${name}`
      const key = pathKey(path)
      if (used.has(key)) continue
      const target = targetPath(root, path)
      await checkedDirectory(dirname(target))
      const info = await pathStats(target)
      const known = oldFiles.get(key)
      if (info) {
        if (!info.isFile() || info.isSymbolicLink() || !known || known.docId !== docId
          || known.sourceIdentity !== source.identity || known.identity !== fileIdentity(info)) continue
        if (basename(known.path) !== name && process.platform === 'win32') {
          await rename(resolve(dirname(target), basename(known.path)), target)
        }
      } else {
        try {
          if (reusePath) await link(reusePath, target)
          else await copyFile(source.path, target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE)
        } catch (error) {
          if (errorCode(error) === 'EEXIST') continue
          if (!reusePath || !['ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'EXDEV', 'EMLINK', 'ENOSYS'].includes(errorCode(error) || '')) throw error
          await copyFile(source.path, target, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE)
        }
      }
      const entry = { path, docId, identity: fileIdentity(await lstat(target)), sourceIdentity: source.identity, owned: true }
      next.files.push(entry)
      used.add(key)
      return
    }
    throw new Error('整理目录里有过多同名文献')
  }

  try {
    if (project.name !== null) {
      const projectRoot = await createFolder('', '', `${diskName(project.name, '文献项目')} - ${projectKey}`)
      const rows = queryAll<{ id: string; name: string; parent_id: string | null }>(
        'SELECT id, name, parent_id FROM folders WHERE library_project_id = ? ORDER BY created_at, id', [project.id],
      )
      const folderIds = new Set(rows.map((row) => row.id))
      const children = new Map<string, typeof rows>()
      for (const row of rows) {
        const parent = row.parent_id && folderIds.has(row.parent_id) ? row.parent_id : ''
        const siblings = children.get(parent) || []
        siblings.push(row)
        children.set(parent, siblings)
      }
      const parents = ['']
      for (let offset = 0; offset < parents.length; offset++) {
        if (stopping) throw new Error('文献目录同步已暂停')
        const parentId = parents[offset]
        for (const row of children.get(parentId) || []) {
          await createFolder(row.id, directories.get(parentId)!, diskName(row.name, '文件夹'))
          parents.push(row.id)
        }
      }
      const placements = queryAll<{ doc_id: string; file_path: string | null; archive_name: string | null; folder_id: string | null }>(
        `SELECT d.id AS doc_id, d.file_path, p.archive_name, f.folder_id FROM library_project_documents p
          JOIN documents d ON d.id = p.document_id
          LEFT JOIN (SELECT df.doc_id, df.folder_id FROM document_folders df
            JOIN folders fo ON fo.id = df.folder_id WHERE fo.library_project_id = ?) f ON f.doc_id = d.id
          WHERE p.project_id = ? ORDER BY d.id, f.folder_id`,
        [project.id, project.id],
      )
      const originals = new Map<string, Awaited<ReturnType<typeof findManagedLibraryOriginal>>>()
      for (const row of placements) {
        if (stopping) throw new Error('文献目录同步已暂停')
        if (!originals.has(row.doc_id)) originals.set(row.doc_id, await findManagedLibraryOriginal(dataDir, row.doc_id, row.file_path))
        const original = originals.get(row.doc_id)
        const reusable = [...(previousByDocument.get(row.doc_id) || []), ...next.files.slice(-1).filter((entry) => entry.docId === row.doc_id)]
          .filter((entry) => !original || entry.sourceIdentity === original.identity)
        let reusableFile: DiskFile | undefined
        for (const entry of reusable) {
          const candidate = targetPath(root, entry.path)
          const stat = await pathStats(candidate)
          if (stat?.isFile() && !stat.isSymbolicLink() && entry.identity === fileIdentity(stat)) {
            await checkedDirectory(dirname(candidate))
            reusableFile = entry
            break
          }
        }
        const reusePath = reusableFile && targetPath(root, reusableFile.path)
        const source = original || (reusePath && reusableFile ? { path: reusePath, identity: reusableFile.sourceIdentity } : undefined)
        if (!source) {
          missingFiles++
          continue
        }
        const name = row.archive_name ? diskName(row.archive_name, '文献') + extname(source.path) : basename(source.path)
        await copyDocument(row.doc_id, directories.get(row.folder_id || '') || projectRoot, name, source, reusePath)
      }
    }
  } finally {
    // Keep both sets of records until obsolete paths have been safely removed.
    await saveManifest(manifestPath, {
      files: [...previous.files.filter((entry) => !used.has(pathKey(entry.path))), ...next.files],
      directories: [...previous.directories.filter((entry) => !used.has(pathKey(entry.path))), ...next.directories],
    })
  }

  for (const entry of previous.files) {
    if (used.has(pathKey(entry.path)) || !entry.owned) continue
    const target = targetPath(root, entry.path)
    const info = await pathStats(target)
    if (info?.isFile() && !info.isSymbolicLink() && fileIdentity(info) === entry.identity) {
      await checkedDirectory(dirname(target))
      await unlink(target)
    }
  }
  for (const entry of [...previous.directories].sort((left, right) => right.path.length - left.path.length)) {
    if (used.has(pathKey(entry.path)) || !entry.owned) continue
    const target = targetPath(root, entry.path)
    const info = await pathStats(target)
    if (info?.isDirectory() && !info.isSymbolicLink() && directoryIdentity(info) === entry.identity) {
      await checkedDirectory(target)
      await rmdir(target).catch((error: unknown) => {
        if (errorCode(error) !== 'ENOTEMPTY' && errorCode(error) !== 'EEXIST') throw error
      })
    }
  }
  await saveManifest(manifestPath, next)
  return {
    directories: new Map([...directories].map(([id, path]) => [id, targetPath(root, path)])),
    missingFiles,
  }
}

export async function syncLibraryFiles(projectId: string, force = false): Promise<DiskSyncResult> {
  while (activeSync) await activeSync.catch(() => undefined)
  if (stopping) throw new Error('文献目录同步已暂停')
  const revision = getRevision(projectId)
  const existing = synced.get(projectId)
  if (!force && existing?.revision === revision.revision) return existing.result
  const running = reconcileProject(revision)
  activeSync = running
  try {
    const result = await running
    synced.set(projectId, { revision: revision.revision, result })
    return result
  } finally {
    if (activeSync === running) activeSync = undefined
  }
}

export async function getLibraryDiskFolder(projectId: string, folderId: string | null): Promise<{ path: string; missingFiles: number }> {
  const id = folderId || ''
  let result = await syncLibraryFiles(projectId)
  let path = result.directories.get(id)
  if (!path || !(await pathStats(path))) {
    result = await syncLibraryFiles(projectId, true)
    path = result.directories.get(id)
  }
  if (!path) throw new Error('未找到对应的磁盘文件夹')
  await checkedDirectory(path)
  return { path, missingFiles: result.missingFiles }
}

export function startLibraryFileSync(): void {
  if (timer) return
  stopping = false
  let checking = false
  timer = setInterval(() => {
    if (checking) return
    checking = true
    void (async () => {
      const projects = queryAll<{ id: string }>(
        'SELECT id FROM library_projects UNION SELECT project_id AS id FROM library_file_revisions',
      )
      for (const { id } of projects) {
        if (!timer) break
        if ((retryAfter.get(id) || 0) > Date.now()) continue
        try {
          await syncLibraryFiles(id)
          retryAfter.delete(id)
        } catch (error) {
          if (stopping) break
          retryAfter.set(id, Date.now() + 60_000)
          console.warn('[LibraryFiles] Folder synchronization can be retried:', error)
        }
      }
    })().catch((error) => console.warn('[LibraryFiles] Could not read library changes:', error)).finally(() => { checking = false })
  }, SYNC_INTERVAL_MS)
  timer.unref()
}

export async function stopLibraryFileSync(): Promise<void> {
  if (timer) clearInterval(timer)
  timer = undefined
  stopping = true
  await activeSync?.catch(() => undefined)
}
