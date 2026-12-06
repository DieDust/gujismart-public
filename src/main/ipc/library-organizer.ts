import { ipcMain } from 'electron'
import type { LibraryOrganizationRequest } from '../../shared/types'
import { getActiveLibraryProjectId } from '../library-projects'
import {
  applyLibraryOrganizationDraft, discardLibraryOrganizationDraft, listLibraryOrganizationDrafts,
} from '../library-organizer'
import { generateLibraryOrganizationPreview } from '../library-organizer-preview'

function activeProject(projectId: string): string {
  const active = getActiveLibraryProjectId()
  if (projectId !== active) throw new Error('文献项目已切换，请重新打开整理面板')
  return active
}

export function registerLibraryOrganizerIpc(): void {
  ipcMain.handle('organizer:listDrafts', (_event, projectId: string) => listLibraryOrganizationDrafts(activeProject(projectId)))
  ipcMain.handle('organizer:preview', (_event, request: LibraryOrganizationRequest) => {
    activeProject(request?.projectId)
    return generateLibraryOrganizationPreview(request)
  })
  ipcMain.handle('organizer:apply', (_event, projectId: string, draftId: string, docIds: string[]) =>
    applyLibraryOrganizationDraft(activeProject(projectId), draftId, docIds))
  ipcMain.handle('organizer:discard', (_event, projectId: string, draftId: string) =>
    discardLibraryOrganizationDraft(activeProject(projectId), draftId))
}
