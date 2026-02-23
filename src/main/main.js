const { app, BrowserWindow, globalShortcut, screen } = require('electron');
const path = require('path');
const database = require('./database');
const ipc = require('./ipc');
const notes = require('./notes');
const settings = require('./settings');

let mainWindow = null;

const POSITION_MAP = {
  'bottom-right': (sw, sh, ww, wh) => ({ x: sw - ww, y: sh - wh }),
  'bottom-left': (_sw, sh, _ww, wh) => ({ x: 0, y: sh - wh }),
  'top-right': (sw, _sh, ww) => ({ x: sw - ww, y: 0 }),
  'top-left': () => ({ x: 0, y: 0 }),
};

function computeWindowBounds() {
  const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
  const ww = Math.floor(sw * 0.20);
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
    if (mainWindow && mainWindow.isVisible()) {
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
