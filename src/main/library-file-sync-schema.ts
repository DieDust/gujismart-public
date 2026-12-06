function incrementRevision(selection: string): string {
  return `INSERT INTO library_file_revisions (project_id, revision)
    ${selection} ON CONFLICT(project_id) DO UPDATE SET revision = revision + 1;`
}

const project = (value: string) => incrementRevision(`SELECT ${value}, 1 WHERE ${value} IS NOT NULL`)
const relation = (value: string) => incrementRevision(`SELECT library_project_id, 1 FROM folders WHERE id = ${value} AND library_project_id IS NOT NULL`)

export const LIBRARY_FILE_SYNC_SCHEMA = `
  CREATE TABLE IF NOT EXISTS library_file_revisions (
    project_id TEXT PRIMARY KEY, revision INTEGER NOT NULL
  );
  CREATE TRIGGER IF NOT EXISTS trg_library_files_create_folder AFTER INSERT ON folders BEGIN
    ${project('NEW.library_project_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_delete_folder AFTER DELETE ON folders BEGIN
    ${project('OLD.library_project_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_update_folder AFTER UPDATE OF name, parent_id, library_project_id ON folders
  WHEN OLD.name IS NOT NEW.name OR OLD.parent_id IS NOT NEW.parent_id OR OLD.library_project_id IS NOT NEW.library_project_id BEGIN
    ${project('OLD.library_project_id')}
    ${project('NEW.library_project_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_add_to_folder AFTER INSERT ON document_folders BEGIN
    ${relation('NEW.folder_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_remove_from_folder AFTER DELETE ON document_folders BEGIN
    ${relation('OLD.folder_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_add_document AFTER INSERT ON library_project_documents BEGIN
    ${project('NEW.project_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_remove_document AFTER DELETE ON library_project_documents BEGIN
    ${project('OLD.project_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_change_file_name AFTER UPDATE OF archive_name ON library_project_documents
  WHEN OLD.archive_name IS NOT NEW.archive_name BEGIN
    ${project('NEW.project_id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_change_original AFTER UPDATE OF file_path ON documents
  WHEN NEW.file_path IS NOT OLD.file_path BEGIN
    ${incrementRevision('SELECT project_id, 1 FROM library_project_documents WHERE document_id = NEW.id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_rename_project AFTER UPDATE OF name ON library_projects
  WHEN NEW.name IS NOT OLD.name BEGIN
    ${project('NEW.id')}
  END;
  CREATE TRIGGER IF NOT EXISTS trg_library_files_delete_project AFTER DELETE ON library_projects BEGIN
    ${project('OLD.id')}
  END;
`
