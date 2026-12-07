import { nanoid } from 'nanoid'
import type { Folder } from '../shared/types'
import { queryOne, run } from './database'

export function ensureLibraryFolder(
  projectId: string,
  parentId: string | null,
  name: string,
  metadata: { externalPath?: string; icon?: string; color?: string | null } = {},
): Folder {
  const existing = queryOne<Folder>(
    'SELECT * FROM folders WHERE library_project_id = ? AND parent_id IS ? AND name = ? ORDER BY created_at, id LIMIT 1',
    [projectId, parentId, name],
  )
  if (existing) {
    if (metadata.externalPath && !existing.external_path) {
      run('UPDATE folders SET external_path = ?, updated_at = ? WHERE id = ?', [metadata.externalPath, new Date().toISOString(), existing.id])
      return { ...existing, external_path: metadata.externalPath }
    }
    return existing
  }
  const id = nanoid()
  const now = new Date().toISOString()
  run(
    `INSERT INTO folders (id, library_project_id, name, parent_id, external_path, icon, color, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM folders WHERE library_project_id = ? AND parent_id IS ?), ?, ?)`,
    [id, projectId, name, parentId, metadata.externalPath || null, metadata.icon || 'folder', metadata.color || null, projectId, parentId, now, now],
  )
  return queryOne<Folder>('SELECT * FROM folders WHERE id = ?', [id])!
}

export function findLibraryImportRoot(projectId: string, parentId: string | null, rootPath: string, rootName: string): { id: string | null; name: string; mapped: boolean } {
  const prior = queryOne<Pick<Folder, 'id' | 'name'>>(
    'SELECT id, name FROM folders WHERE library_project_id = ? AND parent_id IS ? AND external_path = ? ORDER BY created_at, id LIMIT 1',
    [projectId, parentId, rootPath],
  )
  if (prior) return { id: prior.id, name: prior.name, mapped: true }

  let name = rootName
  let suffix = 2
  for (;;) {
    const folder = queryOne<Pick<Folder, 'id' | 'external_path'>>(
      'SELECT id, external_path FROM folders WHERE library_project_id = ? AND parent_id IS ? AND name = ? ORDER BY created_at, id LIMIT 1',
      [projectId, parentId, name],
    )
    if (!folder?.external_path) return { id: folder?.id ?? null, name, mapped: false }
    name = `${rootName} (${suffix++})`
  }
}

export function ensureLibraryImportRoot(projectId: string, parentId: string | null, rootPath: string, rootName: string): string {
  const root = findLibraryImportRoot(projectId, parentId, rootPath, rootName)
  if (root.id && root.mapped) return root.id
  return ensureLibraryFolder(projectId, parentId, root.name, { externalPath: rootPath }).id
}
