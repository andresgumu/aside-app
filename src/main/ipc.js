const { ipcMain } = require('electron');
const notes = require('./notes');
const settings = require('./settings');

function register() {
  ipcMain.handle('notes:getAll', () => {
    return notes.getAllNotes();
  });

  ipcMain.handle('notes:get', (_event, id) => {
    return notes.getNoteById(id);
  });

  ipcMain.handle('notes:create', () => {
    return notes.createNote();
  });

  ipcMain.handle('notes:updateContent', (_event, id, content) => {
    return notes.updateNoteContent(id, content);
  });

  ipcMain.handle('notes:updateTint', (_event, id, tint) => {
    return notes.updateNoteTint(id, tint);
  });

  ipcMain.handle('notes:delete', (_event, id) => {
    return notes.deleteNote(id);
  });

  ipcMain.handle('settings:getAll', () => {
    return settings.getAllSettings();
  });

  ipcMain.handle('settings:get', (_event, key) => {
    return settings.getSetting(key);
  });

  ipcMain.handle('settings:set', (_event, key, value) => {
    return settings.setSetting(key, value);
  });
}

module.exports = { register };
