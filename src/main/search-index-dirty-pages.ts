import type Database from 'better-sqlite3'

export interface DirtySearchPage {
  page_id: string
  revision: string
}

export function acknowledgeDirtySearchPages(sqlite: Database.Database, pages: DirtySearchPage[]): void {
  const acknowledge = sqlite.prepare('DELETE FROM search_index_dirty_pages WHERE page_id = ? AND revision = ?')
  for (const page of pages) acknowledge.run(page.page_id, page.revision)
}

// Keep the invalidation in the same SQLite transaction as the source. A crash
// after saving OCR or a translation must not lose the pending index update.
export function ensureSearchIndexDirtyPages(sqlite: Database.Database): void {
  const pageColumns = ['page_num', 'ocr_text', 'ocr_text_ref', 'proofed_text', 'proofed_text_ref', 'ocr_result', 'ocr_result_ref']
  const containsSource = (row: string): string => pageColumns.slice(1)
    .map((column) => `COALESCE(${row}.${column}, '') <> ''`).join(' OR ')
  const changed = (columns: string[]): string => columns.map((column) => `NEW.${column} IS NOT OLD.${column}`).join(' OR ')
  const readyTranslation = (row: string): string => `(${row}.status = 'ready' AND ${row}.stale = 0 AND ${row}.skipped = 0 AND TRIM(COALESCE(${row}.translation_text, '')) <> '')`
  const enqueue = (row: string, pageId: string): string => `
    INSERT INTO search_index_dirty_pages (page_id, doc_id, revision)
    SELECT ${row}.${pageId}, ${row}.doc_id, lower(hex(randomblob(16)))
    WHERE EXISTS (SELECT 1 FROM pages WHERE id = ${row}.${pageId})
    ON CONFLICT(page_id) DO UPDATE SET doc_id = excluded.doc_id, revision = excluded.revision;`
  const bumpGeneration = "UPDATE search_generation_state SET generation = generation + 1 WHERE scope = 'library';"
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS search_index_dirty_pages (
      page_id TEXT PRIMARY KEY,
      doc_id TEXT NOT NULL,
      revision TEXT NOT NULL,
      FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_search_dirty_pages_doc ON search_index_dirty_pages(doc_id, page_id);
    CREATE TRIGGER IF NOT EXISTS trg_search_dirty_page_insert AFTER INSERT ON pages
    WHEN ${containsSource('NEW')}
    BEGIN ${enqueue('NEW', 'id')} END;
    CREATE TRIGGER IF NOT EXISTS trg_search_dirty_page_update AFTER UPDATE OF ${pageColumns.join(', ')} ON pages
    WHEN (${changed(pageColumns)}) AND ((${containsSource('NEW')}) OR (${containsSource('OLD')}))
    BEGIN ${enqueue('NEW', 'id')} END;

    CREATE TRIGGER IF NOT EXISTS trg_search_dirty_translation_insert AFTER INSERT ON page_translation_units
    WHEN ${readyTranslation('NEW')}
    BEGIN ${enqueue('NEW', 'page_id')} ${bumpGeneration} END;
    CREATE TRIGGER IF NOT EXISTS trg_search_dirty_translation_update
    AFTER UPDATE OF translation_text, status, stale, skipped, page_num, block_id, unit_order ON page_translation_units
    WHEN (${changed(['translation_text', 'status', 'stale', 'skipped', 'page_num', 'block_id', 'unit_order'])})
      AND (${readyTranslation('NEW')} OR ${readyTranslation('OLD')})
    BEGIN ${enqueue('NEW', 'page_id')} ${bumpGeneration} END;
    CREATE TRIGGER IF NOT EXISTS trg_search_dirty_translation_delete AFTER DELETE ON page_translation_units
    WHEN ${readyTranslation('OLD')}
    BEGIN ${enqueue('OLD', 'page_id')} ${bumpGeneration} END;
  `)
}
