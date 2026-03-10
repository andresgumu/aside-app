const { app, BrowserWindow, globalShortcut, screen, ipcMain } = require('electron');
const path = require('path');
const database = require('./database');
const ipc = require('./ipc');
const notes = require('./notes');
const settings = require('./settings');

let mainWindow = null;
let pinned = false;

const POSITION_MAP = {
  'bottom-right': (sw, sh, ww, wh) => ({ x: sw - ww - 25, y: sh - wh - 25 }),
  'bottom-left': (_sw, sh, _ww, wh) => ({ x: 25, y: sh - wh - 25 }),
  'top-right': (sw, _sh, ww) => ({ x: sw - ww - 25, y: 25 }),
  'top-left': () => ({ x: 25, y: 25 }),
};

function computeWindowBounds() {
  const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
  const ww = Math.floor(sw * 0.24);
  const wh = Math.floor(sh * 0.50);

  const posKey = settings.getSetting('window_position') || 'bottom-right';
  const calcPos = POSITION_MAP[posKey] || POSITION_MAP['bottom-right'];
  const { x, y } = calcPos(sw, sh, ww, wh);

  return { width: ww, height: wh, x, y };
}

function createWindow() {
  const bounds = computeWindowBounds();

  mainWindow = new BrowserWindow({
    ...bounds,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(
    path.join(__dirname, '..', 'renderer', 'index.html')
  );

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('blur', () => {
    if (mainWindow && mainWindow.isVisible() && !pinned) {
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function toggleWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }

  if (mainWindow.isVisible()) {
    mainWindow.hide();
  } else {
    const bounds = computeWindowBounds();
    mainWindow.setBounds(bounds);
    mainWindow.show();
    mainWindow.focus();
  }
}

function registerGlobalHotkey() {
  const hotkey = settings.getSetting('global_hotkey') || 'Alt+A';
  globalShortcut.unregisterAll();
  globalShortcut.register(hotkey, toggleWindow);
}

app.whenReady().then(() => {
  database.init();
  ipc.register();
  notes.ensureAtLeastOneNote();

  // Natively register the app to launch on system startup
  app.setLoginItemSettings({
    openAtLogin: true,
    args: [app.getAppPath()]
  });

  ipcMain.handle('window:setPinned', (_event, value) => {
    pinned = !!value;
    return { pinned };
  });

  ipcMain.handle('window:setHotkey', (_event, hotkey) => {
    try {
      globalShortcut.unregisterAll();
      globalShortcut.register(hotkey, toggleWindow);
      settings.setSetting('global_hotkey', hotkey);
      return { hotkey };
    } catch {
      registerGlobalHotkey();
      return { error: 'invalid hotkey' };
    }
  });

  ipcMain.handle('window:reposition', () => {
    if (!mainWindow) return;
    const bounds = computeWindowBounds();
    mainWindow.setBounds(bounds);
    return bounds;
  });

  ipcMain.handle('window:setOpacity', (_event, value) => {
    if (mainWindow) {
      mainWindow.setOpacity(value);
    }
    return { opacity: value };
  });

  ipcMain.handle('window:show', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) {
        const bounds = computeWindowBounds();
        mainWindow.setBounds(bounds);
      }
      mainWindow.show();
      mainWindow.focus();
    }
  });

  registerGlobalHotkey();
  createWindow();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  database.close();
});

app.on('window-all-closed', () => {
  // On Windows, keep the app running (tray-like behavior).
  // The global hotkey will re-create the window.
});
