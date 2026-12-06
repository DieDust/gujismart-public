import { randomUUID } from 'node:crypto'
import { posix } from 'node:path'
import type {
  LibraryOrganizationChange, LibraryOrganizationDraft, LibraryOrganizationField,
  LibraryOrganizationFolderMode, LibraryOrganizationScope, LibraryOrganizationValues,
} from '../shared/types'
import { normalizeMetadataTagName } from '../shared/metadata-tag-guard'
import { queryAll, queryOne, refreshTagUsageForTags, run, scheduleDatabaseSave, transactionAsync } from './database'
import { resolveFolderAndDescendantIds } from './folder-scope'
import { ensureLibraryFolder } from './library-folder-placement'
import { requireLibraryProjectId } from './library-projects'
import { markLibraryStateCacheDirty, scheduleLibraryFolderCountsRefresh } from './library-state-cache'
import { upsertTag } from './metadata-tags'

export const ORGANIZATION_FIELDS = ['title', 'fileName', 'folder', 'tags'] as const
export const ORGANIZATION_PAGE_SIZE = 30
const MAX_PENDING_DRAFTS = 100

interface OrganizationFile {
  id: string
  title: string | null
  file_path: string | null
  archive_name: string | null
}

interface PlanItem {
  change: LibraryOrganizationChange
  folderIds: string[]
}

interface DraftRow {
  id: string
  source: LibraryOrganizationDraft['source']
  created_at: string
  plan_json: string
}

interface DraftPlan {
  folderMode: LibraryOrganizationFolderMode
  items: PlanItem[]
}

interface OrganizationFolder {
  id: string
  name: string
  parent_id: string | null
}

export function organizationFields(input: unknown): LibraryOrganizationField[] {
  if (!Array.isArray(input) || !input.length || input.some((field) => !ORGANIZATION_FIELDS.includes(field))) {
    throw new Error('请选择有效的整理字段')
  }
  return ORGANIZATION_FIELDS.filter((field) => input.includes(field))
}

export function organizationFolderMode(input: unknown): LibraryOrganizationFolderMode {
  if (input !== 'move' && input !== 'add') throw new Error('请选择有效的文件夹整理方式')
  return input
}

function checkedText(input: unknown, max: number): string {
  if (typeof input !== 'string') throw new Error('整理建议应使用文字')
  const value = input.trim()
  if (!value || value.length > max || /[\u0000-\u001F]/.test(value)) throw new Error('整理建议含有空值、控制字符或过长文字')
  return value
}

export function normalizeOrganizationValues(
  values: unknown,
  fields: LibraryOrganizationField[],
): LibraryOrganizationValues {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('整理建议的格式无效')
  const input = values as Record<string, unknown>
  const result: LibraryOrganizationValues = {}
  if (fields.includes('title') && input.title !== undefined) result.title = checkedText(input.title, 300)
  if (fields.includes('fileName') && input.fileName !== undefined) {
    result.fileName = checkedText(input.fileName, 200)
    if (/[<>:"/\\|?*]/.test(result.fileName) || /^\.{1,2}$/.test(result.fileName)) throw new Error('文件名含有无效字符')
  }
  if (fields.includes('folder') && input.folderPath !== undefined) {
    if (!Array.isArray(input.folderPath) || !input.folderPath.length || input.folderPath.length > 12) {
      throw new Error('文件夹路径应包含 1 到 12 层名称')
    }
    result.folderPath = input.folderPath.map((segment) => {
      const name = checkedText(segment, 96)
      if (/[<>:"/\\|?*]/.test(name) || /^\.{1,2}$/.test(name)) throw new Error('文件夹路径含有无效名称')
      return name
    })
  }
  if (fields.includes('tags') && input.tags !== undefined) {
    if (!Array.isArray(input.tags) || input.tags.length > 20) throw new Error('每篇文献最多建议 20 个标签')
    result.tags = [...new Map(input.tags.map((tag) => {
      const name = checkedText(tag, 60)
      return [normalizeMetadataTagName(name), name] as const
    })).values()]
  }
  return result
}

function listOrganizationFolders(projectId: string): OrganizationFolder[] {
  return queryAll('SELECT id, name, parent_id FROM folders WHERE library_project_id = ? ORDER BY sort_order, name, id', [projectId])
}

function folderPath(id: string, folders: Map<string, OrganizationFolder>): string[] {
  const parts: string[] = []
  const visited = new Set<string>()
  let current = folders.get(id)
  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    parts.unshift(current.name)
    current = current.parent_id ? folders.get(current.parent_id) : undefined
  }
  return parts
}

export function getLibraryOrganizationContext(projectId: string, offset = 0): {
  folders: Array<{ id: string; path: string[] }>
  tags: string[]
  nextOffset: number | null
} {
  requireLibraryProjectId(projectId)
  const all = listOrganizationFolders(projectId)
  const folders = new Map(all.map((folder) => [folder.id, folder]))
  const tags = queryAll<{ name: string }>(
    'SELECT name FROM tags WHERE library_project_id = ? ORDER BY usage_count DESC, name, id LIMIT 100 OFFSET ?',
    [projectId, offset],
  ).map(({ name }) => name)
  return {
    folders: all.slice(offset, offset + 100).map(({ id }) => ({ id, path: folderPath(id, folders) })),
    tags,
    nextOffset: offset + 100 < all.length || tags.length === 100 ? offset + 100 : null,
  }
}

export function listOrganizationFiles(
  projectId: string,
  scope: LibraryOrganizationScope,
  afterId?: string | null,
  untilId?: string | null,
  pageSize = ORGANIZATION_PAGE_SIZE,
): { files: OrganizationFile[]; nextId: string | null; untilId: string | null } {
  requireLibraryProjectId(projectId)
  const params: unknown[] = [projectId]
  let clause = ''
  const boundary = untilId ?? queryOne<{ id: string | null }>(
    'SELECT MAX(document_id) AS id FROM library_project_documents WHERE project_id = ?', [projectId],
  )?.id ?? null
  if (!boundary) return { files: [], nextId: null, untilId: null }
  if (scope.kind === 'documents') {
    if (!Array.isArray(scope.docIds) || scope.docIds.some((id) => typeof id !== 'string')) throw new Error('所选文献无效')
    if (!scope.docIds.length) return { files: [], nextId: null, untilId: boundary }
    clause = 'AND d.id IN (SELECT value FROM json_each(?))'
    params.push(JSON.stringify(scope.docIds))
  } else if (scope.kind === 'folder') {
    if (!queryOne('SELECT 1 FROM folders WHERE library_project_id = ? AND id = ?', [projectId, scope.folderId])) throw new Error('所选文献夹已不存在')
    const ids = resolveFolderAndDescendantIds([scope.folderId], projectId)
    clause = 'AND EXISTS (SELECT 1 FROM document_folders df WHERE df.doc_id = d.id AND df.folder_id IN (SELECT value FROM json_each(?)))'
    params.push(JSON.stringify(ids))
  } else if (scope.kind === 'unfiled') {
    clause = 'AND NOT EXISTS (SELECT 1 FROM document_folders df JOIN folders f ON f.id = df.folder_id WHERE df.doc_id = d.id AND f.library_project_id = p.project_id)'
  } else if (scope.kind !== 'project') {
    throw new Error('整理范围无效')
  }
  const files = queryAll<OrganizationFile>(
    'SELECT d.id, d.title, d.file_path, p.archive_name FROM library_project_documents p ' +
    'JOIN documents d ON d.id = p.document_id WHERE p.project_id = ? ' + clause +
    ' AND d.id > ? AND d.id <= ? ORDER BY d.id LIMIT ?', [...params, afterId || '', boundary, pageSize + 1],
  )
  const page = files.slice(0, pageSize)
  return { files: page, nextId: files.length > page.length ? page.at(-1)!.id : null, untilId: boundary }
}

function getProjectFolderIds(projectId: string, docId: string): string[] {
  return queryAll<{ folder_id: string }>(
    'SELECT df.folder_id FROM document_folders df JOIN folders f ON f.id = df.folder_id ' +
    'WHERE f.library_project_id = ? AND df.doc_id = ? ORDER BY df.folder_id', [projectId, docId],
  ).map(({ folder_id }) => folder_id)
}

function getProjectTagNames(projectId: string, docId: string): string[] {
  return queryAll<{ name: string }>(
    'SELECT t.name FROM document_tags dt JOIN tags t ON t.id = dt.tag_id ' +
    'WHERE t.library_project_id = ? AND dt.doc_id = ? ORDER BY t.name', [projectId, docId],
  ).map(({ name }) => name)
}

function getOrganizationFile(projectId: string, docId: string): OrganizationFile {
  const file = queryOne<OrganizationFile>(
    'SELECT d.id, d.title, d.file_path, p.archive_name FROM library_project_documents p ' +
    'JOIN documents d ON d.id = p.document_id WHERE p.project_id = ? AND d.id = ?', [projectId, docId],
  )
  if (!file) throw new Error('部分文献已不属于当前项目，请重新生成整理建议')
  return file
}

export function organizationFileName(file: Pick<OrganizationFile, 'file_path' | 'archive_name'>): string | null {
  if (!file.file_path) return null
  const base = posix.basename(file.file_path.replace(/\\/g, '/'))
  return file.archive_name ? file.archive_name + posix.extname(base) : base
}

export function getOrganizationDocumentContext(projectId: string, file: OrganizationFile) {
  return { id: file.id, title: file.title || '', fileName: organizationFileName(file), tags: getProjectTagNames(projectId, file.id) }
}

function fileNameStem(name: string, fileName: string): string {
  const extension = posix.extname(fileName)
  return extension && name.toLowerCase().endsWith(extension.toLowerCase()) && name.length > extension.length
    ? name.slice(0, -extension.length)
    : name
}

function readDraft(projectId: string, draftId: string): DraftRow {
  const row = queryOne<DraftRow>('SELECT id, source, plan_json, created_at FROM library_organization_drafts WHERE project_id = ? AND id = ?', [projectId, draftId])
  if (!row) throw new Error('整理建议已处理或不属于当前项目')
  return row
}

function publicDraft(row: DraftRow): LibraryOrganizationDraft {
  const plan = JSON.parse(row.plan_json) as DraftPlan
  return {
    id: row.id, source: row.source, createdAt: row.created_at,
    folderMode: plan.folderMode, changes: plan.items.map(({ change }) => change),
  }
}

export function listLibraryOrganizationDrafts(projectId: string): LibraryOrganizationDraft[] {
  requireLibraryProjectId(projectId)
  return queryAll<DraftRow>(
    'SELECT id, source, plan_json, created_at FROM library_organization_drafts WHERE project_id = ? ORDER BY created_at DESC, id DESC',
    [projectId],
  ).map(publicDraft)
}

export async function saveLibraryOrganizationDraft(
  projectId: string,
  source: LibraryOrganizationDraft['source'],
  folderMode: LibraryOrganizationFolderMode,
  fields: LibraryOrganizationField[],
  suggestions: Array<LibraryOrganizationValues & { docId: string }>,
): Promise<LibraryOrganizationDraft | null> {
  requireLibraryProjectId(projectId)
  if (!Array.isArray(suggestions) || suggestions.length > ORGANIZATION_PAGE_SIZE) throw new Error('每次最多提交 30 篇文献的整理建议')
  const id = randomUUID()
  let draft: LibraryOrganizationDraft | null = null
  await transactionAsync(() => {
    const folders = new Map(listOrganizationFolders(projectId).map((folder) => [folder.id, folder]))
    const seen = new Set<string>()
    const items: PlanItem[] = []
    for (const suggestion of suggestions) {
      const docId = checkedText(suggestion?.docId, 160)
      if (seen.has(docId)) throw new Error('单份整理建议中每篇文献只能出现一次')
      seen.add(docId)
      const values = normalizeOrganizationValues(suggestion, fields)
      const file = getOrganizationFile(projectId, docId)
      const currentTitle = file.title || ''
      const currentFileName = organizationFileName(file)
      const folderIds = getProjectFolderIds(projectId, docId)
      const currentFolders = folderIds.map((folderId) => folderPath(folderId, folders))
      const currentTags = getProjectTagNames(projectId, docId)
      const change: LibraryOrganizationChange = { docId, currentTitle, currentFileName, currentFolders, currentTags }
      if (values.title && values.title !== currentTitle) change.title = values.title
      if (values.fileName && currentFileName) {
        const name = fileNameStem(values.fileName, currentFileName) + posix.extname(currentFileName)
        if (name !== currentFileName) change.fileName = name
      }
      if (values.folderPath) {
        const exists = currentFolders.some((path) => JSON.stringify(path) === JSON.stringify(values.folderPath))
        if (!exists || (folderMode === 'move' && currentFolders.length > 1)) change.folderPath = values.folderPath
      }
      if (values.tags?.length) {
        const knownTags = new Set(currentTags.map(normalizeMetadataTagName))
        const added = values.tags.filter((tag) => !knownTags.has(normalizeMetadataTagName(tag)))
        if (added.length) change.tags = added
      }
      if (ORGANIZATION_FIELDS.some((field) => change[field === 'folder' ? 'folderPath' : field] !== undefined)) {
        items.push({ change, folderIds })
      }
    }
    if (!items.length) return
    const count = queryOne<{ count: number }>('SELECT COUNT(*) AS count FROM library_organization_drafts WHERE project_id = ?', [projectId])
    if ((count?.count || 0) >= MAX_PENDING_DRAFTS) throw new Error('待处理的整理建议已满，请先处理已有建议')
    const created_at = new Date().toISOString()
    const row = { id, created_at, source, plan_json: JSON.stringify({ folderMode, items }) }
    run('INSERT INTO library_organization_drafts (id, project_id, source, plan_json, created_at) VALUES (?, ?, ?, ?, ?)', [id, projectId, source, row.plan_json, created_at])
    draft = publicDraft(row)
  })
  if (draft) scheduleDatabaseSave()
  return draft
}

export async function applyLibraryOrganizationDraft(projectId: string, draftId: string, docIds: string[]): Promise<{ applied: number }> {
  requireLibraryProjectId(projectId)
  if (!Array.isArray(docIds) || !docIds.length || docIds.length > ORGANIZATION_PAGE_SIZE || docIds.some((id) => typeof id !== 'string')) throw new Error('请选择要应用的文献')
  const selected = new Set(docIds)
  await transactionAsync(() => {
    const plan = JSON.parse(readDraft(projectId, draftId).plan_json) as DraftPlan
    const items = plan.items.filter(({ change }) => selected.has(change.docId))
    if (items.length !== selected.size) throw new Error('部分文献不在这份整理建议中')
    const folders = new Map(listOrganizationFolders(projectId).map((folder) => [folder.id, folder]))
    const tagIds = new Set<string>()
    const now = new Date().toISOString()
    for (const { change, folderIds } of items) {
      const { docId, title, fileName, folderPath: destination, tags } = change
      const current = getOrganizationFile(projectId, docId)
      const liveFolders = destination ? getProjectFolderIds(projectId, docId) : []
      if ((title && (current.title || '') !== change.currentTitle)
        || (fileName && organizationFileName(current) !== change.currentFileName)
        || (destination && (JSON.stringify(folderIds) !== JSON.stringify(liveFolders)
          || JSON.stringify(liveFolders.map((id) => folderPath(id, folders))) !== JSON.stringify(change.currentFolders)))) {
        throw new Error('预览后文献信息有更新，请重新生成整理建议')
      }
      if (title) run('UPDATE documents SET title = ?, updated_at = ? WHERE id = ?', [title, now, docId])
      if (fileName && change.currentFileName) {
        run('UPDATE library_project_documents SET archive_name = ?, updated_at = ? WHERE project_id = ? AND document_id = ?',
          [fileNameStem(fileName, change.currentFileName), now, projectId, docId])
      }
      if (destination) {
        let target: string | null = null
        for (const segment of destination) target = ensureLibraryFolder(projectId, target, segment).id
        if (plan.folderMode === 'move') {
          run('DELETE FROM document_folders WHERE doc_id = ? AND folder_id <> ? AND folder_id IN (SELECT id FROM folders WHERE library_project_id = ?)',
            [docId, target, projectId])
        }
        run('INSERT OR IGNORE INTO document_folders (doc_id, folder_id) VALUES (?, ?)', [docId, target])
      }
      for (const tag of tags || []) {
        const tagId = upsertTag(tag, '#1677ff', 'manual', null, projectId)
        if (!tagId) continue
        tagIds.add(tagId)
        run('INSERT INTO document_tags (doc_id, tag_id, is_manual, is_metadata, created_at, updated_at) VALUES (?, ?, 1, 0, ?, ?) ' +
          'ON CONFLICT(doc_id, tag_id) DO UPDATE SET is_manual = 1, updated_at = excluded.updated_at', [docId, tagId, now, now])
      }
    }
    refreshTagUsageForTags([...tagIds])
    run('DELETE FROM library_organization_drafts WHERE project_id = ? AND id = ?', [projectId, draftId])
  })
  scheduleDatabaseSave()
  markLibraryStateCacheDirty()
  scheduleLibraryFolderCountsRefresh([projectId])
  return { applied: selected.size }
}

export async function discardLibraryOrganizationDraft(projectId: string, draftId: string): Promise<void> {
  requireLibraryProjectId(projectId)
  await transactionAsync(() => {
    run('DELETE FROM library_organization_drafts WHERE project_id = ? AND id = ?', [projectId, draftId])
  })
  scheduleDatabaseSave()
}
