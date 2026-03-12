const { app, BrowserWindow, globalShortcut, screen, ipcMain } = require('electron');
const path = require('path');
const database = require('./database');
const ipc = require('./ipc');
const notes = require('./notes');
const settings = require('./settings');

let mainWindow = null;
let pinned = false;

const POSITION_MAP = {
  'bottom-right': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.24);
    const wh = Math.floor(sh * 0.50);
    return { width: ww, height: wh, x: sw - ww - 25, y: sh - wh - bp };
  },
  'bottom-left': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.24);
    const wh = Math.floor(sh * 0.50);
    return { width: ww, height: wh, x: 25, y: sh - wh - bp };
  },
  'top-right': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.24);
    const wh = Math.floor(sh * 0.50);
    return { width: ww, height: wh, x: sw - ww - 25, y: 25 };
  },
  'top-left': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.24);
    const wh = Math.floor(sh * 0.50);
    return { width: ww, height: wh, x: 25, y: 25 };
  },
  'center': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.50);
    const wh = Math.floor(sh * 0.70);
    return { width: ww, height: wh, x: Math.floor((sw - ww) / 2), y: Math.floor((sh - wh) / 2) };
  },
  'left-half': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.50);
    const wh = sh - 25 - bp;
    return { width: ww, height: wh, x: 25, y: 25 };
  },
  'right-half': (sw, sh, bp) => {
    const ww = Math.floor(sw * 0.50);
    const wh = sh - 25 - bp;
    return { width: ww, height: wh, x: sw - ww - 25, y: 25 };
  }
};

function computeWindowBounds() {
  const { width: sw, height: sh } = screen.getPrimaryDisplay().workAreaSize;
  const taskbarPad = settings.getSetting('taskbar_padding');
  const bottomPad = (taskbarPad === false) ? 25 : 60;
  const posKey = settings.getSetting('window_position') || 'bottom-right';
  const calcPos = POSITION_MAP[posKey] || POSITION_MAP['bottom-right'];
  return calcPos(sw, sh, bottomPad);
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

function registerGlobalHotkeys() {
  const globalToggle = settings.getSetting('global_hotkey') || 'Alt+A';
  const presetHotkeys = settings.getSetting('preset_hotkeys') || {};

  globalShortcut.unregisterAll();

  try {
    globalShortcut.register(globalToggle, toggleWindow);
  } catch (err) {
    console.error('Failed to register global toggle hotkey:', globalToggle);
  }

  try {
    globalShortcut.register('CommandOrControl+Shift+I', () => {
      if (mainWindow) {
        mainWindow.webContents.toggleDevTools();
      }
    });
  } catch (err) {
    console.error('Failed to register DevTools hotkey: CommandOrControl+Shift+I');
  }

  for (const [preset, hotkey] of Object.entries(presetHotkeys)) {
    if (!hotkey) continue;
    try {
      globalShortcut.register(hotkey, () => {
        applyPreset(preset);
      });
    } catch (err) {
      console.error(`Failed to register preset hotkey for ${preset}:`, hotkey);
    }
  }

  const quickSettingsHotkey = settings.getSetting('quick_settings_hotkey') || '';
  if (quickSettingsHotkey) {
    try {
      globalShortcut.register(quickSettingsHotkey, () => {
        if (mainWindow) {
          if (!mainWindow.isVisible()) {
            const bounds = computeWindowBounds();
            mainWindow.setBounds(bounds);
            mainWindow.show();
            mainWindow.focus();
            mainWindow.webContents.send('open-settings');
          } else {
            mainWindow.webContents.send('toggle-settings');
          }
        }
      });
    } catch (err) {
      console.error('Failed to register quick settings hotkey:', quickSettingsHotkey);
    }
  }

  const quickPinHotkey = settings.getSetting('quick_pin_hotkey') || '';
  if (quickPinHotkey) {
    try {
      globalShortcut.register(quickPinHotkey, () => {
        if (mainWindow) {
          if (!mainWindow.isVisible()) {
            const bounds = computeWindowBounds();
            mainWindow.setBounds(bounds);
            mainWindow.show();
            mainWindow.focus();
          }
          mainWindow.webContents.send('toggle-pin');
        }
      });
    } catch (err) {
      console.error('Failed to register quick pin hotkey:', quickPinHotkey);
    }
  }
}

function applyPreset(preset) {
  settings.setSetting('window_position', preset);
  if (mainWindow) {
    if (!mainWindow.isVisible()) {
      const bounds = computeWindowBounds();
      mainWindow.setBounds(bounds);
      mainWindow.show();
      mainWindow.focus();
    } else {
      const bounds = computeWindowBounds();
      mainWindow.setBounds(bounds, { animate: true });
      mainWindow.focus();
    }
    mainWindow.webContents.send('position-changed', preset);
  } else {
    toggleWindow();
  }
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

  ipcMain.handle('window:unregisterHotkeys', () => {
    globalShortcut.unregisterAll();
  });

  ipcMain.handle('window:registerHotkeys', () => {
    registerGlobalHotkeys();
  });

  ipcMain.handle('window:setHotkey', (_event, hotkey) => {
    const globalToggle = settings.getSetting('global_hotkey') || 'Alt+A';
    if (!hotkey) {
      return { action: 'error', message: 'invalid hotkey' };
    }
    if (hotkey === globalToggle) {
      return { action: 'noop' };
    }

    let qSettings = settings.getSetting('quick_settings_hotkey') || '';
    let qPin = settings.getSetting('quick_pin_hotkey') || '';
    const presetHotkeys = settings.getSetting('preset_hotkeys') || {};
    let oldPreset = null;

    if (qSettings === hotkey) {
      oldPreset = 'quick_settings';
      settings.setSetting('quick_settings_hotkey', '');
    } else if (qPin === hotkey) {
      oldPreset = 'quick_pin';
      settings.setSetting('quick_pin_hotkey', '');
    } else {
      const conflict = Object.entries(presetHotkeys).find(([p, h]) => h === hotkey);
      if (conflict) {
        oldPreset = conflict[0];
        presetHotkeys[oldPreset] = '';
        settings.setSetting('preset_hotkeys', presetHotkeys);
      }
    }

    try {
      globalShortcut.unregisterAll();
      settings.setSetting('global_hotkey', hotkey);
      registerGlobalHotkeys();
      return { action: oldPreset ? 'reassigned' : 'bound', hotkey, oldPreset };
    } catch {
      registerGlobalHotkeys();
      return { action: 'error', message: 'invalid hotkey' };
    }
  });

  ipcMain.handle('window:setPresetHotkey', (_event, preset, hotkey) => {
    let qSettings = settings.getSetting('quick_settings_hotkey') || '';
    let qPin = settings.getSetting('quick_pin_hotkey') || '';
    const presetHotkeys = settings.getSetting('preset_hotkeys') || {};

    if (!hotkey) {
      if (preset === 'quick_settings') {
        settings.setSetting('quick_settings_hotkey', '');
      } else if (preset === 'quick_pin') {
        settings.setSetting('quick_pin_hotkey', '');
      } else {
        presetHotkeys[preset] = '';
        settings.setSetting('preset_hotkeys', presetHotkeys);
      }

      try {
        globalShortcut.unregisterAll();
        registerGlobalHotkeys();
        return { action: 'cleared' };
      } catch {
        registerGlobalHotkeys();
        return { action: 'error', message: 'failed to clear hotkey' };
      }
    }

    const globalToggle = settings.getSetting('global_hotkey') || 'Alt+A';
    if (hotkey === globalToggle) {
      return { action: 'error', message: 'Cannot use the global toggle hotkey' };
    }

    let oldPreset = null;

    if (qSettings === hotkey) {
      if (preset === 'quick_settings') return { action: 'noop' };
      oldPreset = 'quick_settings';
      settings.setSetting('quick_settings_hotkey', '');
    } else if (qPin === hotkey) {
      if (preset === 'quick_pin') return { action: 'noop' };
      oldPreset = 'quick_pin';
      settings.setSetting('quick_pin_hotkey', '');
    } else {
      for (const [p, h] of Object.entries(presetHotkeys)) {
        if (h === hotkey) {
          if (p === preset) return { action: 'noop' };
          oldPreset = p;
          presetHotkeys[p] = '';
          settings.setSetting('preset_hotkeys', presetHotkeys);
          break;
        }
      }
    }

    if (preset === 'quick_settings') {
      settings.setSetting('quick_settings_hotkey', hotkey);
    } else if (preset === 'quick_pin') {
      settings.setSetting('quick_pin_hotkey', hotkey);
    } else {
      presetHotkeys[preset] = hotkey;
      settings.setSetting('preset_hotkeys', presetHotkeys);
    }

    try {
      globalShortcut.unregisterAll();
      registerGlobalHotkeys();
      return { action: oldPreset ? 'reassigned' : 'bound', hotkey, oldPreset };
    } catch {
      registerGlobalHotkeys();
      return { action: 'error', message: 'invalid hotkey' };
    }
  });

  ipcMain.handle('window:reposition', (_event, animate = false) => {
    if (!mainWindow) return;
    const bounds = computeWindowBounds();
    mainWindow.setBounds(bounds, animate ? { animate: true } : undefined);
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

  registerGlobalHotkeys();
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
