import { ipcMain } from 'electron'
import { prepareBookTranslationGlossary } from '../book-translation-glossary'
import { assertDocumentInLibraryProject, getActiveLibraryProjectId } from '../library-projects'
import {
  deleteTranslationGlossaryTerm,
  getActiveTranslationGlossary,
  getTranslationGlossaryVersionSignature,
  listTranslationGlossaryTerms,
  upsertTranslationGlossaryTerm,
} from '../glossary-service'
import type {
  ActiveTranslationGlossaryPayload,
  ActiveTranslationGlossaryResult,
  TranslationGlossaryListOptions,
  TranslationGlossaryTerm,
  TranslationGlossaryTermPayload,
} from '../../shared/types'

export function registerGlossaryIpc(): void {
  ipcMain.handle('glossary:prepareBook', async (_event, docId: string, projectId?: string | null) => {
    const id = assertDocumentInLibraryProject(docId, getActiveLibraryProjectId())
    return prepareBookTranslationGlossary(id, projectId)
  })
  ipcMain.handle('glossary:listTerms', async (_event, payload: TranslationGlossaryListOptions = {}): Promise<TranslationGlossaryTerm[]> => {
    if (payload.scope === 'book' && payload.docId) assertDocumentInLibraryProject(payload.docId, getActiveLibraryProjectId())
    return listTranslationGlossaryTerms(payload)
  })

  ipcMain.handle('glossary:upsertTerm', async (_event, payload: TranslationGlossaryTermPayload = {}): Promise<TranslationGlossaryTerm> => {
    if (payload.scope === 'book' || payload.docId) assertDocumentInLibraryProject(payload.docId || '', getActiveLibraryProjectId())
    return upsertTranslationGlossaryTerm(payload)
  })

  ipcMain.handle('glossary:deleteTerm', async (_event, id: string): Promise<boolean> => {
    return deleteTranslationGlossaryTerm(String(id || '').trim())
  })

  ipcMain.handle('glossary:getActiveTerms', async (_event, payload: ActiveTranslationGlossaryPayload = {}): Promise<ActiveTranslationGlossaryResult> => {
    return getActiveTranslationGlossary(payload)
  })

  ipcMain.handle('glossary:getVersionSignature', async (_event, projectId?: string | null): Promise<string> => {
    return getTranslationGlossaryVersionSignature(projectId)
  })
}
