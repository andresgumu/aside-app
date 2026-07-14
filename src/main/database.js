const path = require('path');
const Database = require('better-sqlite3');
const { app } = require('electron');

let db = null;

function getDbPath() {
  return path.join(app.getPath('userData'), 'aside.db');
}

function init() {
  db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate();
  return db;
}

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      id          TEXT PRIMARY KEY,
      content     TEXT NOT NULL DEFAULT '',
      position    INTEGER NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      deleted_at  TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_notes_position
      ON notes(position) WHERE deleted_at IS NULL;

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  try {
    db.exec('ALTER TABLE notes ADD COLUMN tint TEXT;');
  } catch (err) {
    // Column might already exist
  }

  try {
    db.exec('ALTER TABLE notes ADD COLUMN title TEXT;');
  } catch (err) {
    // Column might already exist
  }

  seedDefaults();
}

function seedDefaults() {
  const insert = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );

  const defaults = {
    global_hotkey: '"Alt+A"',
    theme: '"dark"',
    window_position: '"bottom-right"',
    font_size: '16',
    preset_hotkeys: '{}',
    quick_settings_hotkey: '"Alt+O"',
    quick_pin_hotkey: '"Alt+P"',
    next_note_hotkey: '"Ctrl+Alt+Right"',
    prev_note_hotkey: '"Ctrl+Alt+Left"',
    background_pattern: '"dots"',
    opacity: '97',
    taskbar_padding: 'false',
    launch_on_startup: 'true',
  };

  const tx = db.transaction(() => {
    for (const [key, value] of Object.entries(defaults)) {
      insert.run(key, value);
    }
  });
  tx();
}

function getDb() {
  if (!db) throw new Error('Database not initialised — call init() first');
  return db;
}

function close() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = { init, getDb, close };
