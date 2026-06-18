const { v4: uuidv4 } = require('uuid');
const { getDb } = require('./database');

const MAX_NOTES = 20;

function now() {
  return new Date().toISOString();
}

function getAllNotes() {
  const db = getDb();
  return db
    .prepare(
      'SELECT * FROM notes WHERE deleted_at IS NULL ORDER BY position ASC'
    )
    .all();
}

function getNoteById(id) {
  const db = getDb();
  return db
    .prepare('SELECT * FROM notes WHERE id = ? AND deleted_at IS NULL')
    .get(id);
}

function createNote() {
  const db = getDb();
  const existing = getAllNotes();

  if (existing.length >= MAX_NOTES) {
    return { error: 'max notes reached' };
  }

  const nextPosition =
    existing.length > 0 ? existing[existing.length - 1].position + 1 : 0;

  const ts = now();
  const note = {
    id: uuidv4(),
    content: '',
    position: nextPosition,
    tint: null,
    title: null,
    created_at: ts,
    updated_at: ts,
    deleted_at: null,
  };

  db.prepare(
    `INSERT INTO notes (id, content, position, tint, title, created_at, updated_at, deleted_at)
     VALUES (@id, @content, @position, @tint, @title, @created_at, @updated_at, @deleted_at)`
  ).run(note);

  return { note };
}

function updateNoteContent(id, content) {
  const db = getDb();
  const ts = now();
  const result = db
    .prepare(
      'UPDATE notes SET content = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
    )
    .run(content, ts, id);

  if (result.changes === 0) return null;
  return getNoteById(id);
}

function updateNoteTint(id, tint) {
  const db = getDb();
  const ts = now();
  const result = db
    .prepare(
      'UPDATE notes SET tint = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
    )
    .run(tint, ts, id);

  if (result.changes === 0) return null;
  return getNoteById(id);
}

function updateNoteTitle(id, title) {
  const db = getDb();
  const ts = now();
  const result = db
    .prepare(
      'UPDATE notes SET title = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL'
    )
    .run(title, ts, id);

  if (result.changes === 0) return null;
  return getNoteById(id);
}

function deleteNote(id) {
  const db = getDb();
  const allNotes = getAllNotes();

  if (allNotes.length <= 1) {
    return { error: 'cannot delete the last note' };
  }

  const ts = now();
  const result = db
    .prepare('UPDATE notes SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL')
    .run(ts, id);

  if (result.changes === 0) return { error: 'note not found' };

  return { success: true };
}

function ensureAtLeastOneNote() {
  const notes = getAllNotes();
  if (notes.length === 0) {
    createNote();
  }
  return getAllNotes();
}

module.exports = {
  getAllNotes,
  getNoteById,
  createNote,
  updateNoteContent,
  updateNoteTint,
  updateNoteTitle,
  deleteNote,
  ensureAtLeastOneNote,
};
