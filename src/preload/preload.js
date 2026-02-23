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
  window: {
    setPinned: (value) => ipcRenderer.invoke('window:setPinned', value),
    show: () => ipcRenderer.invoke('window:show'),
    setHotkey: (hotkey) => ipcRenderer.invoke('window:setHotkey', hotkey),
    reposition: () => ipcRenderer.invoke('window:reposition'),
    setOpacity: (percent) => ipcRenderer.invoke('window:setOpacity', percent),
  },
});
