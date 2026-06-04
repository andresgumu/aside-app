const { app, BrowserWindow, globalShortcut, screen, ipcMain, dialog } = require('electron');
const path = require('path');
const database = require('./database');
const ipc = require('./ipc');
const notes = require('./notes');
const settings = require('./settings');

// Single-instance lock: a second launch should surface the existing window
// rather than spin up a second process (and a second DB connection).
const gotInstanceLock = app.requestSingleInstanceLock();
if (!gotInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showWindow();
  });
}

let mainWindow = null;
let pinned = false;
// Tracks logical visibility. We never hide()/show() after first launch (see
// showWindow/hideWindow), so BrowserWindow.isVisible() stays true even when the
// window is parked off-screen — this flag is the source of truth instead.
let windowVisible = false;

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
  },
  'left-third': (sw, sh, bp) => {
    const ww = Math.floor(sw / 3);
    const wh = sh - 25 - bp;
    return { width: ww, height: wh, x: 25, y: 25 };
  },
  'right-third': (sw, sh, bp) => {
    const ww = Math.floor(sw / 3);
    const wh = sh - 25 - bp;
    return { width: ww, height: wh, x: sw - ww - 25, y: 25 };
  }
};

function computeWindowBounds() {
  let wa;
  try {
    wa = screen.getPrimaryDisplay().workArea;
  } catch {
    // No display available (e.g. headless or display mid-disconnect) — fall back.
    wa = { x: 0, y: 0, width: 1280, height: 800 };
  }
  const taskbarPad = settings.getSetting('taskbar_padding');
  const bottomPad = (taskbarPad === false) ? 25 : 60;
  const posKey = settings.getSetting('window_position') || 'bottom-right';
  const calcPos = POSITION_MAP[posKey] || POSITION_MAP['bottom-right'];
  const b = calcPos(wa.width, wa.height, bottomPad);
  // POSITION_MAP computes relative to a (0,0) origin; offset into the actual work
  // area so a side/top taskbar or non-primary origin doesn't push us off-screen.
  b.x += wa.x;
  b.y += wa.y;
  // Clamp so the window stays fully on-screen.
  b.width = Math.min(b.width, wa.width);
  b.height = Math.min(b.height, wa.height);
  b.x = Math.min(Math.max(b.x, wa.x), wa.x + wa.width - b.width);
  b.y = Math.min(Math.max(b.y, wa.y), wa.y + wa.height - b.height);
  return b;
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
    // Apply the saved opacity before the first paint so the window doesn't flash
    // at full opacity before the renderer's init() re-applies it.
    const op = settings.getSetting('opacity');
    const opacityPct = (typeof op === 'number') ? op : 85;
    mainWindow.setOpacity(pinned ? 1.0 : opacityPct / 100);
    windowVisible = true;
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('blur', () => {
    if (windowVisible && !pinned) {
      hideWindow();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    windowVisible = false;
  });
}

// Toggle visibility by parking the window off-screen instead of hide()/show().
// On Windows a transparent window's layered surface is destroyed on hide() and
// rebuilt on show(), which flashes the desktop through for a frame or two — the
// "blink" on open. Moving it off-screen keeps the surface alive, so bringing it
// back is instant and flicker-free.
const OFFSCREEN_POS = { x: -32000, y: -32000 };

function showWindow() {
  if (!mainWindow) return;
  mainWindow.setBounds(computeWindowBounds());
  windowVisible = true;
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function hideWindow() {
  if (!mainWindow || !windowVisible) return;
  windowVisible = false;
  const { width, height } = mainWindow.getBounds();
  mainWindow.setBounds({ ...OFFSCREEN_POS, width, height });
  // Release focus so keystrokes don't go to the now-invisible window. This fires
  // the blur handler again, but windowVisible is already false so it no-ops.
  mainWindow.blur();
}

function toggleWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }

  if (windowVisible) {
    hideWindow();
  } else {
    showWindow();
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
          if (!windowVisible) {
            showWindow();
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
          if (!windowVisible) {
            showWindow();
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
    if (!windowVisible) {
      showWindow();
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
  try {
    database.init();
    notes.ensureAtLeastOneNote();
  } catch (err) {
    dialog.showErrorBox(
      'Aside — Database Error',
      `Aside could not open its database and has to close.\n\n${err && err.message ? err.message : err}`
    );
    app.quit();
    return;
  }
  ipc.register();

  // Register the app to launch on system startup, unless the user disabled it.
  const launchOnStartup = settings.getSetting('launch_on_startup');
  app.setLoginItemSettings({
    openAtLogin: launchOnStartup !== false,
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
    if (!mainWindow || !windowVisible) return;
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
    showWindow();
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
