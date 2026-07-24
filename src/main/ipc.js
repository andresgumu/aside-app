const { app, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const notes = require('./notes');
const settings = require('./settings');

// One .md file per note in a dated subfolder of a user-chosen directory.
async function exportAllNotes() {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Choose a folder to export your notes into',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths.length) return { canceled: true };

  const stamp = new Date().toISOString().slice(0, 10);
  const dir = path.join(filePaths[0], `aside-notes-${stamp}`);
  fs.mkdirSync(dir, { recursive: true });

  const all = notes.getAllNotes();
  all.forEach((n, i) => {
    const firstLine = (n.content.split('\n').find((l) => l.trim()) || '')
      .replace(/^#+\s*/, '');
    const base = (n.title || firstLine || 'untitled')
      .replace(/[<>:"/\\|?*]/g, '')
      .trim()
      .slice(0, 60) || 'untitled';
    const name = `${String(i + 1).padStart(2, '0')} - ${base}.md`;
    fs.writeFileSync(path.join(dir, name), n.content, 'utf8');
  });

  return { dir, count: all.length };
}

// Wrap a handler so a thrown DB/runtime error is returned as { error } instead of
// rejecting the invoke() promise — an unhandled rejection would crash the renderer.
function safeHandle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      return await fn(event, ...args);
    } catch (err) {
      console.error(`IPC handler "${channel}" failed:`, err);
      return { error: (err && err.message) ? err.message : 'internal error' };
    }
  });
}

function register() {
  safeHandle('notes:getAll', () => notes.getAllNotes());
  safeHandle('notes:get', (_event, id) => notes.getNoteById(id));
  safeHandle('notes:create', () => notes.createNote());
  safeHandle('notes:updateContent', (_event, id, content) =>
    notes.updateNoteContent(id, content));
  safeHandle('notes:updateTint', (_event, id, tint) =>
    notes.updateNoteTint(id, tint));
  safeHandle('notes:updateTitle', (_event, id, title) =>
    notes.updateNoteTitle(id, title));
  safeHandle('notes:delete', (_event, id) => notes.deleteNote(id));
  safeHandle('notes:getDeleted', () => notes.getDeletedNotes());
  safeHandle('notes:restore', (_event, id) => notes.restoreNote(id));
  safeHandle('notes:purge', (_event, id) => notes.purgeNote(id));
  safeHandle('notes:export', () => exportAllNotes());

  safeHandle('app:getVersion', () => app.getVersion());

  safeHandle('settings:getAll', () => settings.getAllSettings());
  safeHandle('settings:get', (_event, key) => settings.getSetting(key));
  safeHandle('settings:set', (_event, key, value) =>
    settings.setSetting(key, value));
}

module.exports = { register };
