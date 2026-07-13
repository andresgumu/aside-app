const { app, ipcMain } = require('electron');
const notes = require('./notes');
const settings = require('./settings');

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

  safeHandle('app:getVersion', () => app.getVersion());

  safeHandle('settings:getAll', () => settings.getAllSettings());
  safeHandle('settings:get', (_event, key) => settings.getSetting(key));
  safeHandle('settings:set', (_event, key, value) =>
    settings.setSetting(key, value));
}

module.exports = { register };
