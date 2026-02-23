const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aside', {
  notes: {
    getAll: () => ipcRenderer.invoke('notes:getAll'),
    get: (id) => ipcRenderer.invoke('notes:get', id),
    create: () => ipcRenderer.invoke('notes:create'),
    updateContent: (id, content) =>
      ipcRenderer.invoke('notes:updateContent', id, content),
    delete: (id) => ipcRenderer.invoke('notes:delete', id),
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    get: (key) => ipcRenderer.invoke('settings:get', key),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value),
  },
});
