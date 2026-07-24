const { app, BrowserWindow, globalShortcut, screen, ipcMain, dialog, shell, Tray, Menu } = require('electron');
const path = require('path');
const database = require('./database');
const ipc = require('./ipc');
const notes = require('./notes');
const settings = require('./settings');
const focusReturn = require('./focusReturn');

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
let tray = null;
let pinned = false;
let userDragging = false;
let showCooldown = false;
let lastToggleTime = 0;
let windowVisible = false;
let blurHideTimer = null;
let hideFadeTimer = null;

// Must cover the renderer's dismissal fade (--dur-fast, 150ms in styles.css) plus
// a couple of frames of slack so the OS window isn't hidden mid-fade.
const HIDE_FADE_MS = 190;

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

  // A custom drag position (set by Ctrl+dragging the window) overrides the preset
  // origin; the size still comes from the active preset. Clamp it on-screen.
  const custom = settings.getSetting('custom_position');
  if (custom && typeof custom.x === 'number' && typeof custom.y === 'number') {
    b.x = Math.min(Math.max(custom.x, wa.x), wa.x + wa.width - b.width);
    b.y = Math.min(Math.max(custom.y, wa.y), wa.y + wa.height - b.height);
  }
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
    // WS_EX_TOOLWINDOW: Task View doesn't manage tool windows, so the note
    // stays visible across virtual desktops (setVisibleOnAllWorkspaces is a
    // no-op on Windows). Also drops the window from Alt+Tab — acceptable for
    // a hotkey-summoned overlay that already has no taskbar presence.
    type: 'toolbar',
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
    const op = settings.getSetting('opacity');
    const opacityPct = (typeof op === 'number') ? op : 97;
    mainWindow.setOpacity(pinned ? 1.0 : opacityPct / 100);
    showCooldown = true;
    setTimeout(() => { showCooldown = false; }, 500);
    windowVisible = true;
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('blur', () => {
    if (showCooldown) return;
    if (windowVisible && !pinned) {
      clearTimeout(blurHideTimer);
      blurHideTimer = setTimeout(() => {
        if (mainWindow && windowVisible && !pinned && !mainWindow.isFocused()) {
          hideWindow();
        }
      }, 200);
    }
  });

  mainWindow.on('focus', () => {
    clearTimeout(blurHideTimer);
  });

  mainWindow.on('moved', () => {
    // Persist only user-initiated Ctrl+drag moves; ignore our own setBounds() calls
    // for show/hide/preset positioning.
    if (!userDragging || !mainWindow) return;
    const [x, y] = mainWindow.getPosition();
    settings.setSetting('custom_position', { x, y });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    windowVisible = false;
  });
}

function showWindow() {
  if (!mainWindow) return;
  const wasVisible = windowVisible;
  userDragging = false;

  showCooldown = true;
  clearTimeout(blurHideTimer);
  setTimeout(() => { showCooldown = false; }, 500);

  const op = settings.getSetting('opacity');
  const targetOpacity = pinned ? 1.0 : ((typeof op === 'number' ? op : 97) / 100);

  mainWindow.setIgnoreMouseEvents(false);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.setBounds(computeWindowBounds());

  // Re-summoned while the dismissal fade is still in flight: the OS window never
  // hid, so just cancel the pending hide and fade back up from wherever the CSS
  // opacity currently is. No opacity-0 masking — that would blink a visible window.
  if (hideFadeTimer) {
    clearTimeout(hideFadeTimer);
    hideFadeTimer = null;
    windowVisible = true;
    mainWindow.setOpacity(targetOpacity);
    mainWindow.focus();
    mainWindow.webContents.send('window-shown');
    return;
  }

  if (wasVisible) {
    // Already on-screen (preset hotkey, second instance): just refocus. No opacity
    // round-trip — zeroing a visible window would blink it.
    mainWindow.setOpacity(targetOpacity);
    mainWindow.focus();
    return;
  }

  // Summon from hidden. The last frame Chromium composited before hide() is the
  // fully-visible app (hideWindow() hides before the renderer can paint the
  // .app-hidden frame), so showing at target opacity flashes that stale frame,
  // then blanks, then fades in — the summon stutter. Instead: show while the OS
  // window is fully transparent, wait for the renderer to composite fresh
  // (transparent, .app-hidden) frames, and only then lift the OS opacity and
  // start the CSS fade-in.
  // Remember the app the user is in right now, so dismissal can hand focus
  // back to it (see focusReturn.js).
  focusReturn.captureForegroundWindow();

  mainWindow.setOpacity(0);
  windowVisible = true;
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();

  const framePainted = mainWindow.webContents
    .executeJavaScript('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
    .catch(() => {});
  const fallback = new Promise((resolve) => setTimeout(resolve, 150));
  Promise.race([framePainted, fallback]).then(() => {
    if (!mainWindow || !windowVisible) return;
    mainWindow.setOpacity(targetOpacity);
    mainWindow.webContents.send('window-shown');
  });
}

function hideWindow() {
  if (!mainWindow || !windowVisible) return;
  clearTimeout(blurHideTimer);
  userDragging = false;
  windowVisible = false;
  // Hotkey dismiss: Aside still has focus, so hand it back to the app the user
  // was in before summoning. Blur dismiss: the user already focused something
  // else deliberately — leave it alone.
  const handOffFocus = mainWindow.isFocused();
  // Tell the renderer to fade out (.app-hidden, --dur-fast), then hide the OS
  // window once the fade has painted. Hiding immediately would cut the fade AND
  // leave a fully-visible stale frame as Chromium's last composite (the summon
  // stutter's root cause) — this way the last frame is transparent.
  mainWindow.webContents.send('window-hidden');
  mainWindow.setIgnoreMouseEvents(true);
  clearTimeout(hideFadeTimer);
  hideFadeTimer = setTimeout(() => {
    hideFadeTimer = null;
    if (!mainWindow || windowVisible) return;
    mainWindow.setOpacity(0);
    // Hand focus back BEFORE hide(), while Aside still owns foreground —
    // hide() alone leaves the hidden window holding foreground and the
    // user's caret goes nowhere. (Triggers our own blur handler, which is
    // harmless: windowVisible is already false.)
    if (handOffFocus) focusReturn.restoreForegroundWindow();
    mainWindow.hide();
  }, HIDE_FADE_MS);
}

function toggleWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }

  if (windowVisible) {
    if (showCooldown) return;
    hideWindow();
  } else {
    showWindow();
  }
}

function registerGlobalHotkeys() {
  const globalToggle = settings.getSetting('global_hotkey') || 'Alt+A';
  const presetHotkeys = settings.getSetting('preset_hotkeys') || {};

  if (tray) tray.setToolTip(`Aside — ${globalToggle} to toggle`);

  globalShortcut.unregisterAll();

  try {
    globalShortcut.register(globalToggle, () => {
      const now = Date.now();
      if (now - lastToggleTime < 300) return;
      lastToggleTime = now;
      toggleWindow();
    });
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

  const nextNoteHotkey = settings.getSetting('next_note_hotkey') || '';
  if (nextNoteHotkey) {
    try {
      globalShortcut.register(nextNoteHotkey, () => {
        if (mainWindow) {
          if (!windowVisible) {
            showWindow();
          }
          mainWindow.webContents.send('navigate-note', 1);
        }
      });
    } catch (err) {
      console.error('Failed to register next note hotkey:', nextNoteHotkey);
    }
  }

  const prevNoteHotkey = settings.getSetting('prev_note_hotkey') || '';
  if (prevNoteHotkey) {
    try {
      globalShortcut.register(prevNoteHotkey, () => {
        if (mainWindow) {
          if (!windowVisible) {
            showWindow();
          }
          mainWindow.webContents.send('navigate-note', -1);
        }
      });
    } catch (err) {
      console.error('Failed to register prev note hotkey:', prevNoteHotkey);
    }
  }
}

function applyPreset(preset) {
  settings.setSetting('window_position', preset);
  // Choosing a preset position clears any custom drag position.
  settings.setSetting('custom_position', null);
  if (mainWindow) {
    userDragging = false; // programmatic move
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

// ── System tray ──────────────────────────
// Aside has no taskbar presence (skipTaskbar) and hides rather than closes, so the
// tray is the one place to quit the app without Task Manager. Left-click toggles
// the window like Alt+A; right-click shows Open/Quit.
function createTray() {
  const iconPath = path.join(__dirname, '..', '..', 'build', 'icon.ico');
  try {
    tray = new Tray(iconPath);
  } catch (err) {
    // A missing/unreadable icon shouldn't take the app down — Alt+A still works.
    console.error('Failed to create tray icon:', err && err.message);
    return;
  }
  const hotkey = settings.getSetting('global_hotkey') || 'Alt+A';
  tray.setToolTip(`Aside — ${hotkey} to toggle`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Aside', click: () => showWindow() },
    { type: 'separator' },
    { label: 'Quit Aside', click: () => app.quit() },
  ]));
  tray.on('click', () => toggleWindow());
}

// ── Auto-update (packaged builds only) ───
// Feed: latest.yml on the public aside-releases repo (baked into the package
// as app-update.yml via build.publish). Updates download in the background;
// the renderer shows a toast and installing happens on user action.
function setupAutoUpdate() {
  if (!app.isPackaged) return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (err) {
    console.error('auto-update unavailable:', err && err.message);
    return;
  }
  autoUpdater.autoDownload = true;

  // Mirrored to the renderer as a bottom-edge progress bar. Cached because the
  // first check fires at launch and can beat the renderer's listeners — the UI
  // re-reads this on init so a download already in flight still shows up.
  let updateState = { status: 'idle', version: null, percent: 0 };

  autoUpdater.on('update-available', (info) => {
    updateState = { status: 'downloading', version: info.version, percent: 0 };
    if (mainWindow) mainWindow.webContents.send('update-downloading', info.version);
  });
  autoUpdater.on('download-progress', (p) => {
    const percent = Math.round(p.percent);
    if (percent === updateState.percent) return; // fires per chunk — forward whole steps only
    updateState.percent = percent;
    if (mainWindow) mainWindow.webContents.send('update-progress', percent);
  });
  autoUpdater.on('update-downloaded', (info) => {
    updateState = { status: 'ready', version: info.version, percent: 100 };
    if (mainWindow) mainWindow.webContents.send('update-ready', info.version);
  });
  autoUpdater.on('error', (err) => {
    // Offline or rate-limited checks are normal — never surface them. A download
    // that dies mid-flight still has to clear its bar, or it sticks forever.
    if (updateState.status === 'downloading') {
      updateState = { status: 'idle', version: null, percent: 0 };
      if (mainWindow) mainWindow.webContents.send('update-failed');
    }
    console.error('auto-update:', err && err.message);
  });
  ipcMain.handle('update:getState', () => updateState);
  ipcMain.handle('update:install', () => {
    autoUpdater.quitAndInstall(true, true); // silent NSIS install, relaunch after
  });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 4 * 60 * 60 * 1000); // the app runs for days — re-check periodically
}

// ── Launch on startup (packaged builds only) ───
// Electron writes the Run registry value unquoted on Windows, so a space in
// the install path ("C:\Users\Andres Gumucio\...") breaks the launch command.
// Pre-quoting the path ourselves is the documented workaround.
function applyLoginItemSettings(openAtLogin) {
  if (!app.isPackaged) return; // never register the dev electron.exe
  app.setLoginItemSettings({
    openAtLogin,
    path: `"${process.execPath}"`
  });
}

app.whenReady().then(() => {
  try {
    database.init();
    notes.purgeOldDeletedNotes();
    notes.seedWelcomeNote();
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
  setupAutoUpdate();

  // Register the app to launch on system startup, unless the user disabled it.
  const launchOnStartup = settings.getSetting('launch_on_startup');
  applyLoginItemSettings(launchOnStartup !== false);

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
    let qNext = settings.getSetting('next_note_hotkey') || '';
    let qPrev = settings.getSetting('prev_note_hotkey') || '';
    const presetHotkeys = settings.getSetting('preset_hotkeys') || {};
    let oldPreset = null;

    if (qSettings === hotkey) {
      oldPreset = 'quick_settings';
      settings.setSetting('quick_settings_hotkey', '');
    } else if (qPin === hotkey) {
      oldPreset = 'quick_pin';
      settings.setSetting('quick_pin_hotkey', '');
    } else if (qNext === hotkey) {
      oldPreset = 'next_note';
      settings.setSetting('next_note_hotkey', '');
    } else if (qPrev === hotkey) {
      oldPreset = 'prev_note';
      settings.setSetting('prev_note_hotkey', '');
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
    let qNext = settings.getSetting('next_note_hotkey') || '';
    let qPrev = settings.getSetting('prev_note_hotkey') || '';
    const presetHotkeys = settings.getSetting('preset_hotkeys') || {};

    if (!hotkey) {
      if (preset === 'quick_settings') {
        settings.setSetting('quick_settings_hotkey', '');
      } else if (preset === 'quick_pin') {
        settings.setSetting('quick_pin_hotkey', '');
      } else if (preset === 'next_note') {
        settings.setSetting('next_note_hotkey', '');
      } else if (preset === 'prev_note') {
        settings.setSetting('prev_note_hotkey', '');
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
    } else if (qNext === hotkey) {
      if (preset === 'next_note') return { action: 'noop' };
      oldPreset = 'next_note';
      settings.setSetting('next_note_hotkey', '');
    } else if (qPrev === hotkey) {
      if (preset === 'prev_note') return { action: 'noop' };
      oldPreset = 'prev_note';
      settings.setSetting('prev_note_hotkey', '');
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
    } else if (preset === 'next_note') {
      settings.setSetting('next_note_hotkey', hotkey);
    } else if (preset === 'prev_note') {
      settings.setSetting('prev_note_hotkey', hotkey);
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
    userDragging = false; // programmatic move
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

  // ── Custom window drag (Ctrl+drag) ──
  // The actual move is handled natively by the OS via a CSS app-region that the
  // renderer enables only while Ctrl is held (see styles.css / renderer). Native
  // moves avoid the transparent-window smearing that frame-by-frame setPosition
  // causes on Windows. This flag just gates which 'moved' events we persist.
  ipcMain.on('window:setDragActive', (_event, active) => {
    userDragging = !!active;
  });

  ipcMain.handle('window:clearCustomPosition', () => {
    settings.setSetting('custom_position', null);
  });

  ipcMain.handle('window:openExternal', (_event, url) => {
    // Only ever hand http(s) URLs to the OS — nothing else can leave the app.
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
  });

  ipcMain.handle('window:setLaunchOnStartup', (_event, enabled) => {
    const on = !!enabled;
    settings.setSetting('launch_on_startup', on);
    applyLoginItemSettings(on);
    return { enabled: on };
  });

  registerGlobalHotkeys();
  createWindow();
  createTray();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (tray) {
    tray.destroy();
    tray = null;
  }
  database.close();
});

app.on('window-all-closed', () => {
  // On Windows, keep the app running (tray-like behavior).
  // The global hotkey will re-create the window.
});
