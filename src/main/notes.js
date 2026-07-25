const { v4: uuidv4 } = require('uuid');
const { getDb } = require('./database');
const settings = require('./settings');

const MAX_NOTES = 20;

// Seeded once per install (guarded by the welcome_seeded setting). Canonical
// note text: # / ## headings, "- " bullets, [ ]/[x] checkboxes, **bold**,
// *italic*, `code`, bare URLs become link chips.
const WELCOME_TITLE = 'welcome to aside';
const WELCOME_CONTENT = `# welcome to aside

this note is yours — edit it, play with it, delete it when it makes sense.

## the basics
press Alt+A anywhere to summon or dismiss this window. when it vanishes, your cursor is already back where you left it.

- type a dash and a space to start a bullet
  - Tab indents, Shift+Tab outdents
[ ] type [] for a checklist — click the box to tick it
- wrap words in double asterisks for **bold**, single for *italic*, two tildes for ~~strikethrough~~, backticks for \`code\`
- type a number and a period — like 1. — to start a numbered list that counts along with you
- start a line with # or ## for headings
- wrap math in dollar signs for $e^{i\\pi} + 1 = 0$ — it typesets as soon as you close it, and reopens for editing when you click or arrow back in. a line that is only $$…$$ becomes a centred equation

## timers
type \`timer study\` on its own line and press Enter — a focus timer starts in the footer. \`timer stop\` ends it, \`timer pause\` and \`timer resume\` work too. durations, breaks, and your own custom timers live in settings.

## make it yours
- hold Ctrl and drag to move the window anywhere; settings has presets for corners, halves, and thirds, each bindable to its own hotkey
- Alt+O opens settings — theme, font size, transparency, background patterns
- Alt+P pins the window — it stays visible and fully opaque until unpinned (also in the bottom-right menu)
- forgot a shortcut? the keyboard button in that same bottom-right menu opens a cheat sheet of every command, and it stays in sync with your custom keybinds and timers

## your notes, your machine
everything you write is stored locally on this computer — no cloud, no account, no sync, no questions asked. settings → Data exports every note as plain markdown files whenever you want them.

deleting a note moves it to settings → Data → recently deleted, where it can be restored for 30 days before it's purged for good.

## resources
- the site: https://setaside.dev/
- report a bug (please!): https://tally.so/r/44yveA

when you're done here, delete this note and dump your first real thought.`;

// Give brand-new installs the welcome note instead of an empty one; existing
// installs get it appended once (newest slot), never re-created after that.
function seedWelcomeNote() {
  if (settings.getSetting('welcome_seeded_v5')) return;
  settings.setSetting('welcome_seeded_v5', true);

  // Pre-release installs may hold an untouched v1 welcome note — retire it so
  // the reseed below doesn't leave two of them.
  getDb()
    .prepare(
      'UPDATE notes SET deleted_at = ? WHERE title = ? AND updated_at = created_at AND deleted_at IS NULL'
    )
    .run(now(), WELCOME_TITLE);

  const existing = getAllNotes();
  if (existing.length >= MAX_NOTES) return;

  const nextPosition =
    existing.length > 0 ? existing[existing.length - 1].position + 1 : 0;
  const ts = now();
  getDb().prepare(
    `INSERT INTO notes (id, content, position, tint, title, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, NULL, ?, ?, ?, NULL)`
  ).run(uuidv4(), WELCOME_CONTENT, nextPosition, WELCOME_TITLE, ts, ts);
}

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

// Soft-deleted notes are recoverable for 30 days, then hard-deleted at startup.
const DELETED_RETENTION_DAYS = 30;

function purgeOldDeletedNotes() {
  const cutoff = new Date(
    Date.now() - DELETED_RETENTION_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();
  getDb()
    .prepare('DELETE FROM notes WHERE deleted_at IS NOT NULL AND deleted_at < ?')
    .run(cutoff);
}

function getDeletedNotes() {
  const db = getDb();
  return db
    .prepare(
      'SELECT id, content, title, tint, deleted_at FROM notes WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 20'
    )
    .all();
}

// Hard-delete a single soft-deleted note ahead of the 30-day purge. Scoped to
// deleted_at IS NOT NULL so a live note can never be destroyed through this path.
function purgeNote(id) {
  const result = getDb()
    .prepare('DELETE FROM notes WHERE id = ? AND deleted_at IS NOT NULL')
    .run(id);

  if (result.changes === 0) return { error: 'note not found' };
  return { success: true };
}

function restoreNote(id) {
  const db = getDb();
  const existing = getAllNotes();
  if (existing.length >= MAX_NOTES) {
    return { error: 'max notes reached — delete one first' };
  }

  const nextPosition =
    existing.length > 0 ? existing[existing.length - 1].position + 1 : 0;
  const result = db
    .prepare(
      'UPDATE notes SET deleted_at = NULL, position = ?, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL'
    )
    .run(nextPosition, now(), id);

  if (result.changes === 0) return { error: 'note not found' };
  return { note: getNoteById(id) };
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
  seedWelcomeNote,
  purgeOldDeletedNotes,
  getDeletedNotes,
  restoreNote,
  purgeNote,
};
