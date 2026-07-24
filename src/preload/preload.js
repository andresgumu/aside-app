const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aside', {
  notes: {
    getAll: () => ipcRenderer.invoke('notes:getAll'),
    get: (id) => ipcRenderer.invoke('notes:get', id),
    create: () => ipcRenderer.invoke('notes:create'),
    updateContent: (id, content) =>
      ipcRenderer.invoke('notes:updateContent', id, content),
    updateTint: (id, tint) =>
      ipcRenderer.invoke('notes:updateTint', id, tint),
    updateTitle: (id, title) =>
      ipcRenderer.invoke('notes:updateTitle', id, title),
    delete: (id) => ipcRenderer.invoke('notes:delete', id),
    getDeleted: () => ipcRenderer.invoke('notes:getDeleted'),
    restore: (id) => ipcRenderer.invoke('notes:restore', id),
    purge: (id) => ipcRenderer.invoke('notes:purge', id),
    export: () => ipcRenderer.invoke('notes:export'),
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
  },
  updates: {
    onReady: (callback) => ipcRenderer.on('update-ready', callback),
    onDownloading: (callback) => ipcRenderer.on('update-downloading', callback),
    onProgress: (callback) => ipcRenderer.on('update-progress', callback),
    onFailed: (callback) => ipcRenderer.on('update-failed', callback),
    getState: () => ipcRenderer.invoke('update:getState'),
    install: () => ipcRenderer.invoke('update:install'),
  },
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    get: (key) => ipcRenderer.invoke('settings:get', key),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value),
  },
  window: {
    setPinned: (value) => ipcRenderer.invoke('window:setPinned', value),
    unregisterHotkeys: () => ipcRenderer.invoke('window:unregisterHotkeys'),
    registerHotkeys: () => ipcRenderer.invoke('window:registerHotkeys'),
    setHotkey: (hotkey) => ipcRenderer.invoke('window:setHotkey', hotkey),
    setPresetHotkey: (preset, hotkey) => ipcRenderer.invoke('window:setPresetHotkey', preset, hotkey),
    reposition: (animate) => ipcRenderer.invoke('window:reposition', animate),
    setOpacity: (value) => ipcRenderer.invoke('window:setOpacity', value),
    show: () => ipcRenderer.invoke('window:show'),
    setDragActive: (active) => ipcRenderer.send('window:setDragActive', active),
    clearCustomPosition: () => ipcRenderer.invoke('window:clearCustomPosition'),
    setLaunchOnStartup: (enabled) => ipcRenderer.invoke('window:setLaunchOnStartup', enabled),
    openExternal: (url) => ipcRenderer.invoke('window:openExternal', url),
    onShown: (callback) => ipcRenderer.on('window-shown', callback),
    onHidden: (callback) => ipcRenderer.on('window-hidden', callback),
    onOpenSettings: (callback) => ipcRenderer.on('open-settings', callback),
    onToggleSettings: (callback) => ipcRenderer.on('toggle-settings', callback),
    onTogglePin: (callback) => ipcRenderer.on('toggle-pin', callback),
    onNavigateNote: (callback) => ipcRenderer.on('navigate-note', callback),
    onPositionChanged: (callback) => ipcRenderer.on('position-changed', callback),
  },
});
