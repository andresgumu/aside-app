import katex from 'katex';

const { notes: notesApi, settings: settingsApi } = window.aside;

// ── SVG icons ────────────────────────────

const ICON_CLOSE = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
  <line class="x-line-1" x1="2" y1="2" x2="12" y2="12"/>
  <line class="x-line-2" x1="12" y1="2" x2="2" y2="12"/>
</svg>`;

const ICON_SUN = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
  <circle cx="8" cy="8" r="3"/>
  <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54
  11.54l1.41 1.41M3.05 12.95l1.41-1.41M11.54 4.46l1.41-1.41"/></svg>`;

const ICON_MOON = `<svg width="16" height="16" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M14 8.5A6.5 6.5 0 0 1 7.5 2 6.5 6.5 0 1 0 14 8.5z"/></svg>`;

const ICON_PIN = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5.5 1h5v2.5L9 5v3.5h2.5L12 10H4l.5-1.5H7V5L5.5 3.5V1z"/>
  <path d="M8 10v5"/></svg>`;

const ICON_GEAR = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.4" stroke-linejoin="round">
  <path d="m6.7.8h2.6l.2 2a5 5 0 011.3.8l1.7-.9 1.3 2.2-1.5 1.2a5 5 0 010 1.8l1.5 1.2-1.3 2.2-1.7-.9a5 5 0 01-1.3.8l-.2 2H6.7l-.2-2a5 5 0 01-1.3-.8l-1.7.9-1.3-2.2 1.5-1.2a5 5 0 010-1.8L2.2 5.9l1.3-2.2 1.7.9a5 5 0 011.3-.8z"/>
  <circle cx="8" cy="8" r="2"/></svg>`;

const ICON_MENU = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
  <line class="menu-line-1" x1="2" y1="4" x2="14" y2="4"/>
  <line class="menu-line-2" x1="2" y1="8" x2="14" y2="8"/>
  <line class="menu-line-3" x1="2" y1="12" x2="14" y2="12"/>
</svg>`;

const ICON_PALETTE = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M8 15.5c-4.14 0-7.5-3.36-7.5-7.5S3.86.5 8 .5s7.5 3.36 7.5 7.5c0 1.93-1.57 3.5-3.5 3.5h-1c-.55 0-1 .45-1 1 0 .28.11.53.29.71.18.18.29.43.29.71 0 .83-.67 1.5-1.5 1.5z"/>
  <circle class="dot-1" cx="4.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
  <circle class="dot-2" cx="7.5" cy="4" r="1" fill="currentColor" stroke="none"/>
  <circle class="dot-3" cx="11.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>
</svg>`;

// ── State ────────────────────────────────

let notes = [];
let currentIndex = 0;
let theme = 'dark';
let fontSize = 24;
let hotkey = 'Alt+A';
let windowPosition = 'bottom-right';
let presetHotkeys = {};
let pinned = false;
let taskbarPadding = true;
let appOpacity = 85;
let backgroundPattern = 'dots';
let settingsOpen = false;
let recordingHotkey = false;
let recordingPreset = null; // null if global, else the preset name
let animating = false;
let searchOpen = false;
let saveTimer = null;
let toastTimer = null;
let searchTimer = null;
let timerInterval = null;
let timerState = null;
let swipeAccumulator = 0;
let lastSwipeTime = 0;
let latexJustUnrendered = false;
let currentEditingLatexBlock = null;
let renderLatexTimer = null;

// ── DOM refs ─────────────────────────────

const searchOverlay = document.getElementById('search-overlay');
const searchContainer = document.getElementById('search-container');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');
const editorViewport = document.getElementById('editor-viewport');
const noteTimestamp = document.getElementById('note-timestamp');
const editor = document.getElementById('editor');
const deleteBtn = document.getElementById('delete-btn');
const themeSwitch = document.getElementById('theme-switch');
const pinBtn = document.getElementById('pin-btn');
const indicator = document.getElementById('indicator');
const timerUi = document.getElementById('timer-ui');
const controlsTrigger = document.getElementById('controls-trigger');
const toastEl = document.getElementById('toast');
const settingsOverlay = document.getElementById('settings-overlay');
const hotkeyBtn = document.getElementById('hotkey-btn');
const quickSettingsBtn = document.getElementById('quick-settings-hotkey-btn');
const quickPinBtn = document.getElementById('quick-pin-hotkey-btn');
const presetsList = document.getElementById('presets-list');
const fontSizeSlider = document.getElementById('font-size-slider');
const fontSizeValue = document.getElementById('font-size-value');
const opacitySlider = document.getElementById('opacity-slider');
const opacityValue = document.getElementById('opacity-value');
const patternSwitch = document.getElementById('pattern-switch');
const tintBtn = document.getElementById('tint-btn');
const tintPicker = document.getElementById('tint-picker');
const taskbarPadSwitch = document.getElementById('taskbar-pad-switch');

// ── Initialisation ───────────────────────

async function init() {
  const settings = await settingsApi.getAll();
  theme = settings.theme || 'dark';
  fontSize = settings.font_size || 24;
  hotkey = settings.global_hotkey || 'Alt+A';
  windowPosition = settings.window_position || 'bottom-right';
  presetHotkeys = settings.preset_hotkeys || {};
  appOpacity = settings.opacity !== undefined ? settings.opacity : 85;

  quickSettingsHotkey = settings.quick_settings_hotkey || '';
  quickPinHotkey = settings.quick_pin_hotkey || '';
  quickSettingsBtn.textContent = quickSettingsHotkey || '–';
  quickPinBtn.textContent = quickPinHotkey || '–';

  backgroundPattern = settings.background_pattern || 'dots';
  taskbarPadding = settings.taskbar_padding !== false;
  taskbarPadSwitch.classList.toggle('active', taskbarPadding);

  applyTheme();
  applyFontSize();
  applyBackgroundPattern();
  // Apply initial opacity based on pinned state
  document.body.classList.toggle('is-pinned', pinned);
  window.aside.window.setOpacity(pinned ? 1.0 : (appOpacity / 100));

  deleteBtn.innerHTML = ICON_CLOSE;
  pinBtn.innerHTML = ICON_PIN;
  controlsTrigger.innerHTML = ICON_MENU;
  if (tintBtn) tintBtn.innerHTML = ICON_PALETTE;

  notes = await notesApi.getAll();

  const lastId = settings.last_active_note_id;
  if (lastId) {
    const idx = notes.findIndex((n) => n.id === lastId);
    currentIndex = idx >= 0 ? idx : notes.length - 1;
  } else {
    currentIndex = notes.length - 1;
  }

  render();
  focusEditor();
  bindEvents();
}

// ── Theme ────────────────────────────────

function applyTheme() {
  document.documentElement.dataset.theme = theme;
  if (theme === 'light') {
    document.body.classList.add('light');
  } else {
    document.body.classList.remove('light');
  }
}

function toggleTheme() {
  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  settingsApi.set('theme', theme);
}

function applyFontSize() {
  document.documentElement.style.setProperty('--font-size', fontSize + 'px');
}

// ── Pin ──────────────────────────────────

function togglePin() {
  pinned = !pinned;
  pinBtn.classList.toggle('pinned', pinned);
  document.body.classList.toggle('is-pinned', pinned);
  pinBtn.title = pinned ? 'Unpin window' : 'Pin window';
  window.aside.window.setPinned(pinned);
  window.aside.window.setOpacity(pinned ? 1.0 : (appOpacity / 100));
}

// ── Settings overlay ─────────────────────

function openSettings() {
  settingsOpen = true;
  const isLargePosition = ['center', 'left-half', 'right-half'].includes(windowPosition);
  settingsOverlay.classList.toggle('two-col', isLargePosition);
  if (isLargePosition) {
    showSettingsCategory('appearance');
  }
  hotkeyBtn.textContent = hotkey;
  hotkeyBtn.classList.remove('recording');
  recordingPreset = null;
  renderPresetsList();
  fontSizeSlider.value = Math.min(Math.max(fontSize, 12), 20);
  fontSizeValue.textContent = fontSizeSlider.value + 'px';
  opacitySlider.value = appOpacity;
  opacityValue.textContent = appOpacity + '%';
  settingsOverlay.classList.add('visible');
}

function showSettingsCategory(cat) {
  document.querySelectorAll('.settings-sidebar-item').forEach(el => {
    el.classList.toggle('active', el.dataset.category === cat);
  });
  document.querySelectorAll('.settings-group').forEach(g => {
    g.classList.toggle('active-group', g.dataset.category === cat);
  });
}

function closeSettings() {
  settingsOpen = false;
  if (recordingHotkey) {
    cancelHotkeyRecording();
  }
  settingsOverlay.classList.remove('visible');
  focusEditor();
}

function cancelHotkeyRecording() {
  if (!recordingHotkey) return;
  recordingHotkey = false;
  window.aside.window.registerHotkeys();

  if (recordingPreset === 'quick_settings') {
    quickSettingsBtn.classList.remove('recording');
    quickSettingsBtn.textContent = quickSettingsHotkey || '–';
  } else if (recordingPreset === 'quick_pin') {
    quickPinBtn.classList.remove('recording');
    quickPinBtn.textContent = quickPinHotkey || '–';
  } else if (!recordingPreset) {
    hotkeyBtn.classList.remove('recording');
    hotkeyBtn.textContent = hotkey;
  } else {
    const btn = document.getElementById(`preset-hotkey-${recordingPreset}`);
    if (btn) {
      btn.classList.remove('recording');
      btn.textContent = presetHotkeys[recordingPreset] || '–';
    }
  }
  recordingPreset = null;
}

function startHotkeyRecording(preset = null) {
  recordingHotkey = true;
  recordingPreset = preset;
  window.aside.window.unregisterHotkeys();

  hotkeyBtn.classList.remove('recording');
  quickSettingsBtn.classList.remove('recording');
  quickPinBtn.classList.remove('recording');
  Array.from(presetsList.querySelectorAll('.preset-hotkey-btn')).forEach(btn => btn.classList.remove('recording'));

  if (preset === 'quick_settings') {
    quickSettingsBtn.textContent = 'press keys…';
    quickSettingsBtn.classList.add('recording');
  } else if (preset === 'quick_pin') {
    quickPinBtn.textContent = 'press keys…';
    quickPinBtn.classList.add('recording');
  } else if (!preset) {
    hotkeyBtn.textContent = 'press keys…';
    hotkeyBtn.classList.add('recording');
  } else {
    const btn = document.getElementById(`preset-hotkey-${preset}`);
    if (btn) {
      btn.textContent = 'press keys…';
      btn.classList.add('recording');
    }
  }
}

function keyEventToAccelerator(e) {
  const parts = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  const skip = new Set(['Control', 'Alt', 'Shift', 'Meta']);
  if (skip.has(e.key)) return null;

  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();

  if (!parts.length) return null;
  parts.push(key);
  return parts.join('+');
}

async function applyHotkey(accel, preset = null) {
  recordingHotkey = false;
  window.aside.window.registerHotkeys();

  if (!preset) {
    hotkeyBtn.classList.remove('recording');
    const result = await window.aside.window.setHotkey(accel);

    if (result.action === 'error') {
      hotkeyBtn.textContent = hotkey;
      showToast(result.message || 'invalid hotkey');
    } else if (result.action === 'noop') {
      hotkeyBtn.textContent = hotkey;
    } else {
      hotkey = result.hotkey;
      hotkeyBtn.textContent = hotkey;
      if (result.action === 'reassigned') {
        renderPresetsList(); // refresh to show old preset is cleared
        showToast(`Bound ${hotkey} to Global Toggle — removed from ${PRESET_LABELS[result.oldPreset]}`);
      } else {
        showToast(`Bound ${hotkey} to Global Toggle`);
      }
    }
  } else {
    if (accel === 'Delete' || accel === 'Backspace') accel = '';

    if (preset === 'quick_settings' || preset === 'quick_pin') {
      const result = await window.aside.window.setPresetHotkey(preset, accel);

      const label = preset === 'quick_settings' ? 'Quick Settings' : 'Quick Pin';
      if (result.action === 'error') {
        showToast(result.message || 'invalid hotkey');
      } else if (result.action === 'cleared') {
        if (preset === 'quick_settings') quickSettingsHotkey = '';
        else quickPinHotkey = '';
        showToast(`Cleared ${label}`);
      } else if (result.action === 'reassigned') {
        if (preset === 'quick_settings') quickSettingsHotkey = result.hotkey;
        else quickPinHotkey = result.hotkey;

        let oldLabel = result.oldPreset;
        if (PRESET_LABELS[oldLabel]) oldLabel = PRESET_LABELS[oldLabel];
        else if (oldLabel === 'quick_settings') oldLabel = 'Quick Settings';
        else if (oldLabel === 'quick_pin') oldLabel = 'Quick Pin';

        showToast(`Bound ${accel} to ${label} — removed from ${oldLabel}`);
      } else if (result.action === 'bound') {
        if (preset === 'quick_settings') quickSettingsHotkey = result.hotkey;
        else quickPinHotkey = result.hotkey;
        showToast(`Bound ${accel} to ${label}`);
      }

      quickSettingsBtn.textContent = quickSettingsHotkey || '–';
      quickPinBtn.textContent = quickPinHotkey || '–';

    } else {
      const result = await window.aside.window.setPresetHotkey(preset, accel);

      if (result.action === 'error') {
        showToast(result.message || 'invalid hotkey');
      } else if (result.action === 'cleared') {
        presetHotkeys[preset] = '';
      } else if (result.action === 'reassigned') {
        presetHotkeys[preset] = result.hotkey;
        presetHotkeys[result.oldPreset] = '';

        let oldLabel = result.oldPreset;
        if (PRESET_LABELS[oldLabel]) oldLabel = PRESET_LABELS[oldLabel];
        else if (oldLabel === 'quick_settings') oldLabel = 'Quick Settings';
        else if (oldLabel === 'quick_pin') oldLabel = 'Quick Pin';

        showToast(`Bound ${accel} to ${PRESET_LABELS[preset]} — removed from ${oldLabel}`);
      } else if (result.action === 'bound') {
        presetHotkeys[preset] = result.hotkey;
        showToast(`Bound ${accel} to ${PRESET_LABELS[preset]}`);
      }
    }

    renderPresetsList(); // fully rerender the list to clean inputs across all buttons
  }
}

const PRESET_LABELS = {
  'bottom-right': '↘ Bottom Right Corner',
  'bottom-left': '↙ Bottom Left Corner',
  'top-right': '↗ Top Right Corner',
  'top-left': '↖ Top Left Corner',
  'center': '⊡ Center Screen',
  'left-half': '◧ Left Half Screen',
  'right-half': '◨ Right Half Screen'
};

function renderPresetsList() {
  presetsList.innerHTML = '';

  for (const [key, label] of Object.entries(PRESET_LABELS)) {
    const row = document.createElement('div');
    row.className = 'preset-row' + (windowPosition === key ? ' active' : '');
    row.onclick = (e) => {
      // Don't trigger if clicking the hotkey button
      if (e.target.closest('button')) return;
      applyPosition(key);
      Array.from(presetsList.querySelectorAll('.preset-row')).forEach(r => r.classList.remove('active'));
      row.classList.add('active');
    };

    const labelSpan = document.createElement('span');
    labelSpan.className = 'preset-label';
    labelSpan.textContent = label;

    const hkBtn = document.createElement('button');
    hkBtn.id = `preset-hotkey-${key}`;
    hkBtn.className = 'preset-hotkey-btn';
    hkBtn.textContent = presetHotkeys[key] || '–';
    hkBtn.title = 'Set preset shortcut';
    hkBtn.onclick = (e) => {
      e.stopPropagation();
      startHotkeyRecording(key);
    };

    row.appendChild(labelSpan);
    row.appendChild(hkBtn);
    presetsList.appendChild(row);
  }
}

async function applyPosition(pos) {
  windowPosition = pos;
  await settingsApi.set('window_position', pos);
  window.aside.window.reposition(true);
  
  // Live re-evaluate layout if settings is currently open
  if (settingsOpen) {
    const isLargePosition = ['center', 'left-half', 'right-half'].includes(windowPosition);
    settingsOverlay.classList.toggle('two-col', isLargePosition);
    if (isLargePosition) {
      showSettingsCategory('appearance');
    }
  }
}

function applyFontSizeFromSlider(val) {
  fontSize = val;
  applyFontSize();
  fontSizeValue.textContent = val + 'px';
  settingsApi.set('font_size', val);
}

function applyOpacityFromSlider(val) {
  appOpacity = val;
  opacityValue.textContent = val + '%';
  settingsApi.set('opacity', val);
  if (!pinned) {
    window.aside.window.setOpacity(val / 100);
  }
}

function applyBackgroundPattern() {
  editorViewport.dataset.pattern = backgroundPattern;
  if (patternSwitch) {
    const thumb = patternSwitch.querySelector('.pattern-thumb');
    Array.from(patternSwitch.querySelectorAll('.pattern-segment')).forEach((segment, index) => {
      const active = segment.dataset.pattern === backgroundPattern;
      segment.classList.toggle('active', active);
      if (active && thumb) {
        thumb.style.transform = `translateX(${index * 100}%)`;
      }
    });
  }
}

// ── Note Tints ───────────────────────────

function applyTint(tint) {
  document.body.className = document.body.className.replace(/\beditor-tint-\S+/g, '').trim();
  if (tint && tint !== 'none') {
    document.body.classList.add(`editor-tint-${tint}`);
  }

  if (tintPicker) {
    Array.from(tintPicker.querySelectorAll('.tint-circle')).forEach(circle => {
      circle.classList.toggle('active', circle.dataset.tint === (tint || 'none'));
    });
  }
}

// ── Search ───────────────────────────────

function openSearch() {
  searchOpen = true;
  searchInput.value = '';
  searchResults.innerHTML = '';
  // JS-based responsive mode: check actual window width
  if (window.innerWidth > 500) {
    searchContainer.classList.remove('compact');
  } else {
    searchContainer.classList.add('compact');
  }
  searchOverlay.classList.add('visible');
  searchInput.focus();
}

function closeSearch() {
  searchOpen = false;
  searchOverlay.classList.remove('visible');
  searchInput.value = '';
  searchResults.innerHTML = '';
  focusEditor();
}

function stripHtml(html) {
  if (!html) return '';
  return html
    .replace(/<div[^>]*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\u200B/g, '')
    .replace(/^\n/, '');
}

function runSearch(query) {
  searchResults.innerHTML = '';
  if (!query || query.length < 1) return;

  const lower = query.toLowerCase();
  const results = [];

  for (let i = 0; i < notes.length; i++) {
    const plainText = stripHtml(notes[i].content);
    const lowerContent = plainText.toLowerCase();
    let pos = 0;

    while ((pos = lowerContent.indexOf(lower, pos)) !== -1) {
      const matchText = plainText.substring(pos, pos + query.length);
      const ctx = extractContext(plainText, pos, query.length);
      results.push({ noteIndex: i, matchText, ...ctx });
      pos += query.length;
      if (results.length >= 50) break;
    }
    if (results.length >= 50) break;
  }

  for (const r of results) {
    const item = document.createElement('div');
    item.className = 'search-result';

    const badge = document.createElement('span');
    badge.className = 'search-note-badge';
    badge.textContent = r.noteIndex + 1;

    const before = document.createElement('span');
    before.className = 'search-context';
    before.textContent = r.before ? r.before + ' ' : '';

    const match = document.createElement('span');
    match.className = 'search-match';
    match.textContent = r.matchText;

    const after = document.createElement('span');
    after.className = 'search-context';
    after.textContent = r.after ? ' ' + r.after : '';

    item.append(badge, before, match, after);
    item.addEventListener('click', () => navigateToResult(r));
    searchResults.appendChild(item);
  }
}

function extractContext(content, matchStart, matchLength) {
  const raw = content.replace(/\n/g, ' ');
  const bText = raw.substring(0, matchStart).trimEnd();
  const aText = raw.substring(matchStart + matchLength).trimStart();

  const bWords = bText.split(/\s+/).filter(Boolean);
  const aWords = aText.split(/\s+/).filter(Boolean);

  return {
    before: bWords.slice(-2).join(' '),
    after: aWords.slice(0, 2).join(' '),
  };
}

function navigateToResult(result) {
  const targetIndex = result.noteIndex;
  closeSearch();

  if (targetIndex !== currentIndex) {
    clearTimeout(saveTimer);
    saveCurrentNote();
    currentIndex = targetIndex;
    render();
    saveLastActive();
  }

  highlightTextInEditor(result.matchText);
}

function highlightTextInEditor(text) {
  const lowerText = text.toLowerCase();
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let node;

  while ((node = walker.nextNode())) {
    const idx = node.textContent.toLowerCase().indexOf(lowerText);
    if (idx === -1) continue;

    const range = document.createRange();
    range.setStart(node, idx);
    range.setEnd(node, idx + text.length);

    const mark = document.createElement('mark');
    mark.className = 'search-highlight';
    range.surroundContents(mark);
    mark.scrollIntoView({ block: 'center' });

    setTimeout(() => {
      if (!mark.parentNode) return;
      const parent = mark.parentNode;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parent.normalize();
    }, 2000);

    return;
  }
}

// ── Rendering ────────────────────────────

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const now = new Date();
  const diffMs = now - d;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function render() {
  if (!notes.length) {
    editor.innerHTML = '';
    noteTimestamp.textContent = '';
    indicator.textContent = '0 / 0';
    applyTint(null);
    return;
  }
  const note = notes[currentIndex];
  if (note.content && note.content.includes('<div class="line"')) {
    editor.innerHTML = note.content;
  } else {
    editor.innerHTML = contentToHtml(note.content);
    note.content = editor.innerHTML;
    notesApi.updateContent(note.id, note.content);
  }
  noteTimestamp.textContent = formatRelativeTime(note.created_at);
  updateIndicator(currentIndex);
  applyTint(note.tint || null);
}

function updateIndicator(index) {
  indicator.textContent = `${index + 1} / ${notes.length}`;
}

// ── HTML escape ───────────────────────────

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Cursor offset helpers ─────────────────

function getCursorOffset() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return 0;
  const range = sel.getRangeAt(0);
  const marker = document.createTextNode('\uE000');
  range.insertNode(marker);

  const content = htmlToContent();
  const offset = content.indexOf('\uE000');

  marker.parentNode.removeChild(marker);
  editor.normalize();

  return offset !== -1 ? offset : 0;
}

function setCursorOffset(target) {
  let outLen = 0;
  let lastChar = '';
  let rangeInfo = null;

  function walk(node) {
    if (rangeInfo) return;
    for (const child of Array.from(node.childNodes)) {
      if (rangeInfo) return;
      if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('math-result')) continue;

      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent;
        for (let i = 0; i < text.length; i++) {
          if (outLen === target) {
            rangeInfo = { node: child, offset: i };
            return;
          }
          if (text[i] !== '\u200B') {
            outLen++;
            lastChar = text[i];
          }
        }
        if (outLen >= target && !rangeInfo) {
          rangeInfo = { node: child, offset: text.length };
          return;
        }

      } else if (child.nodeName === 'BR') {
        if (outLen === target) {
          rangeInfo = { node: child.parentNode, offset: Array.from(child.parentNode.childNodes).indexOf(child) };
          return;
        }
        outLen += 1;
        lastChar = '\n';

      } else if (child.classList && child.classList.contains('cb')) {
        const len = 3;
        if (outLen + len >= target) {
          rangeInfo = { node: child.parentNode, offset: Array.from(child.parentNode.childNodes).indexOf(child) + 1 };
          return;
        }
        outLen += len;
        lastChar = ']';

      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isBlock = /^(DIV|P)$/.test(child.nodeName);
        let prefix = '';
        if (child.classList.contains('heading-1')) prefix = '# ';
        else if (child.classList.contains('heading-2')) prefix = '## ';

        if (prefix) {
          if (outLen + prefix.length >= target) {
            rangeInfo = { node: child, offset: 0 };
            return;
          }
          outLen += prefix.length;
          lastChar = ' ';
        }

        walk(child);
        if (rangeInfo) return;

        if (isBlock && outLen > 0 && lastChar !== '\n') {
          if (outLen === target) {
            rangeInfo = { node: child, offset: child.childNodes.length };
            return;
          }
          outLen += 1;
          lastChar = '\n';
        }
      }
    }
  }

  walk(editor);

  const sel = window.getSelection();
  sel.removeAllRanges();
  const range = document.createRange();
  if (rangeInfo) {
    range.setStart(rangeInfo.node, rangeInfo.offset);
  } else {
    range.setStart(editor, editor.childNodes.length);
  }
  range.collapse(true);
  sel.addRange(range);
}

function handleLineFormatting() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return;

  let block = sel.anchorNode;
  if (block.nodeType === Node.TEXT_NODE) block = block.parentElement;
  block = block.closest('.line, DIV, P');

  if (!block || block === editor) return;

  const textNode = getFirstTextNode(block);
  if (!textNode) return;

  const text = textNode.textContent;
  
  // Exclusivity: Only one formatting type per line
  const isHeading1 = text.match(/^[\u200B\s]*#\s/);
  const isHeading2 = text.match(/^[\u200B\s]*##\s/);
  const isBullet = text.match(/^[\u200B]*(\s*)-\s+/);

  if (isHeading2) {
    if (!block.classList.contains('heading-2')) {
      block.className = 'line heading-2';
      removePrefixSafely(textNode, isHeading2[0]);
    }
  } else if (isHeading1) {
    if (!block.classList.contains('heading-1')) {
      block.className = 'line heading-1';
      removePrefixSafely(textNode, isHeading1[0]);
    }
  } else if (isBullet) {
    if (!block.classList.contains('bullet')) {
      const spaces = isBullet[1].length;
      let level = 1;
      if (spaces >= 4) level = 3;
      else if (spaces >= 2) level = 2;
      
      block.className = `line bullet bullet-${level}`;
      removePrefixSafely(textNode, isBullet[0]);
    }
  }
  
  console.log('editor contenteditable:', editor.contentEditable, 'focused:', document.activeElement === editor);
}

function getFirstTextNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return node;
  for (const child of node.childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('cb')) continue;
    // skip math
    if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('math-result')) continue;
    const found = getFirstTextNode(child);
    if (found) return found;
  }
  return null;
}

function removePrefixSafely(textNode, prefixMatch) {
  const sel = window.getSelection();
  const isAnchor = sel.anchorNode === textNode;
  const oldOffset = sel.anchorOffset;

  textNode.textContent = textNode.textContent.replace(prefixMatch, '') || '\u200B';

  if (isAnchor) {
    const newOffset = Math.max(0, oldOffset - prefixMatch.length);
    const range = document.createRange();
    range.setStart(textNode, Math.min(newOffset, textNode.textContent.length));
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

// ── Content ↔ HTML serialisation ─────────

function renderInlineSpans(line) {
  let i = 0;
  let html = '';
  while (i < line.length) {
    // Checkbox [ ] or [x]
    if (line[i] === '[' && i + 2 < line.length && line[i + 2] === ']') {
      if (line[i + 1] === ' ') {
        html += '<span class="cb" contenteditable="false"></span>';
        i += 3; continue;
      }
      if (line[i + 1] === 'x') {
        html += '<span class="cb checked" contenteditable="false"></span>';
        i += 3; continue;
      }
    }
    // Inline code `...`
    if (line[i] === '`') {
      const end = line.indexOf('`', i + 1);
      if (end !== -1) {
        const inner = esc(line.slice(i + 1, end));
        html += `<code class="md-code"><span class="md-marker">\`</span>${inner}<span class="md-marker">\`</span></code>`;
        i = end + 1; continue;
      }
    }
    // Inline LaTeX $...$ (not $$)
    if (line[i] === '$' && line[i + 1] !== '$') {
      const end = line.indexOf('$', i + 1);
      if (end !== -1 && end > i + 1) {
        const tex = line.slice(i + 1, end);
        const raw = line.slice(i, end + 1);
        try {
          const rendered = katex.renderToString(tex, { throwOnError: true, displayMode: false });
          html += `<span class="katex-rendered" data-latex="${esc(raw)}" contenteditable="false">${rendered}</span>`;
        } catch (e) {
          // Parse error: show raw with error markers
          html += `<span class="latex-error"><span class="md-marker">$</span>${esc(tex)}<span class="md-marker">$</span></span>`;
        }
        i = end + 1; continue;
      }
    }
    // Literal bold and italic tags from database
    const tagMatch = line.slice(i).match(/^(<\/?(?:b|strong|i|em)>)/i);
    if (tagMatch) {
      html += tagMatch[1];
      i += tagMatch[1].length; continue;
    }
    // Bold ** or __
    if ((line[i] === '*' && line[i + 1] === '*') || (line[i] === '_' && line[i + 1] === '_')) {
      const mk = line.slice(i, i + 2);
      const end = line.indexOf(mk, i + 2);
      if (end !== -1 && end > i + 2) {
        const mkEsc = esc(mk);
        const inner = esc(line.slice(i + 2, end));
        html += `<strong><span class="md-marker">${mkEsc}</span>${inner}<span class="md-marker">${mkEsc}</span></strong>`;
        i = end + 2; continue;
      }
    }
    // Italic * or _ (require non-space adjacent to marker)
    if (line[i] === '*' || line[i] === '_') {
      const mk = line[i];
      const end = line.indexOf(mk, i + 1);
      if (end !== -1 && end > i + 1 && line[i + 1] !== ' ' && line[end - 1] !== ' ') {
        const inner = esc(line.slice(i + 1, end));
        html += `<em><span class="md-marker">${esc(mk)}</span>${inner}<span class="md-marker">${esc(mk)}</span></em>`;
        i = end + 1; continue;
      }
    }
    html += esc(line[i]);
    i++;
  }
  return html;
}

function evaluateExpression(expr, vars = {}) {
  const tokens = expr.match(/\d+\.\d+|\d+|[a-zA-Z_][a-zA-Z0-9_]*|[+\-*/%()]/g);
  if (!tokens || tokens.join('').length !== expr.replace(/\s+/g, '').length) return null;

  let pos = 0;

  function parsePrimary() {
    if (pos >= tokens.length) throw new Error('EOF');
    let sign = 1;
    while (pos < tokens.length && (tokens[pos] === '-' || tokens[pos] === '+')) {
      if (tokens[pos] === '-') sign *= -1;
      pos++;
    }

    if (pos >= tokens.length) throw new Error('EOF');
    const token = tokens[pos++];
    if (token === '(') {
      const val = parseExpression();
      if (pos >= tokens.length || tokens[pos++] !== ')') throw new Error('Missing )');
      return sign * val;
    }

    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(token)) {
      if (token in vars) return sign * vars[token];
      throw new Error('Undefined var');
    }

    const num = parseFloat(token);
    if (isNaN(num)) throw new Error('NaN');
    return sign * num;
  }

  function parseMultiplicative() {
    let left = parsePrimary();
    while (pos < tokens.length && ['*', '/', '%'].includes(tokens[pos])) {
      const op = tokens[pos++];
      const right = parsePrimary();
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else if (op === '%') left %= right;
    }
    return left;
  }

  function parseExpression() {
    let left = parseMultiplicative();
    while (pos < tokens.length && ['+', '-'].includes(tokens[pos])) {
      const op = tokens[pos++];
      const right = parseMultiplicative();
      if (op === '+') left += right;
      else if (op === '-') left -= right;
    }
    return left;
  }

  try {
    const result = parseExpression();
    if (pos < tokens.length) return null;
    if (!isFinite(result)) return null;
    return Number.isInteger(result) ? result : parseFloat(result.toFixed(4));
  } catch (e) {
    return null;
  }
}

function evaluateLineMath(line, vars) {
  const trimmed = line.trim();
  if (trimmed.startsWith('- ')) return null;
  if (/^(\s*(?:-\s+)?\[[ x]\]\s*)/.test(line)) return null;
  if (trimmed.includes('`')) return null;
  if (/\*[^*]+\*/.test(line) || /_[^_]+_/.test(line)) return null;
  if (trimmed.startsWith('timer ')) return null;
  if (/\$.+?\$/.test(trimmed)) return null; // LaTeX owns lines with $ delimiters

  let expr = trimmed;
  let varName = null;
  const eqIndex = trimmed.indexOf('=');

  if (eqIndex !== -1 && eqIndex === trimmed.lastIndexOf('=')) {
    const left = trimmed.substring(0, eqIndex).trim();
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(left)) {
      varName = left;
      expr = trimmed.substring(eqIndex + 1).trim();
    }
  }

  const noSpace = expr.replace(/\s+/g, '');
  if (!noSpace) return null;

  if (!varName && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(noSpace)) return null;

  const result = evaluateExpression(expr, vars);
  if (result !== null) {
    if (varName) vars[varName] = result;
    return result;
  }
  return null;
}

function contentToHtml(text) {
  if (!text) return '<div class="line"><br></div>';
  const vars = {};
  return text.split('\n').map(line => {
    let out = '';
    const trimmed = line.trim();
    let divClass = 'line';

    const bulletMatch = line.match(/^(\s*)-\s+/);

    // Block LaTeX: entire line is $$...$$
    const blockLatexMatch = trimmed.match(/^\$\$(.+)\$\$$/);

    if (blockLatexMatch) {
      const tex = blockLatexMatch[1];
      try {
        const rendered = katex.renderToString(tex, { throwOnError: true, displayMode: true });
        return `<div class="katex-rendered katex-block" data-latex="${esc(trimmed)}" contenteditable="false">${rendered}</div>`;
      } catch (e) {
        // Parse error: show raw with error markers
        out = `<span class="latex-error"><span class="md-marker">$$</span>${esc(tex)}<span class="md-marker">$$</span></span>`;
        if (!out) out = '<br>';
        return `<div class="${divClass}">${out}</div>`;
      }
    } else if (trimmed.match(/^timer (study|read|stop|pause|resume)$/)) {
      out = `<span class="timer-command">${esc(line)}</span>`;
    } else if (line.startsWith('# ')) {
      divClass = 'line heading-1';
      out = renderInlineSpans(line.slice(2));
    } else if (line.startsWith('## ')) {
      divClass = 'line heading-2';
      out = renderInlineSpans(line.slice(3));
    } else if (bulletMatch) {
      const spaces = bulletMatch[1].length;
      let level = 1;
      if (spaces >= 4) level = 3;
      else if (spaces >= 2) level = 2;
      
      divClass = `line bullet bullet-${level}`;
      const prefix = bulletMatch[0];
      out = renderInlineSpans(line.slice(prefix.length));
    } else {
      out = renderInlineSpans(line);
    }

    const mathResult = evaluateLineMath(line, vars);
    if (mathResult !== null) {
      out += `<span class="math-result" contenteditable="false">→ ${mathResult}</span>`;
    }

    if (!out) out = '<br>';
    return `<div class="${divClass}">${out}</div>`;
  }).join('');
}

// ── Markdown re-render on input ───────────

function updateMathInPlace() {
  let vars = {};
  const blocks = Array.from(editor.children);
  for (const block of blocks) {
    if (block === editor) continue;

    // Gather text content excluding existing math spans and katex
    let lineText = '';
    for (const child of block.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && child.classList && child.classList.contains('math-result')) continue;
      if (child.nodeType === Node.ELEMENT_NODE && child.classList && child.classList.contains('katex-rendered')) continue;
      lineText += child.textContent;
    }

    // Skip lines with LaTeX delimiters
    if (/\$.+?\$/.test(lineText)) {
      // Remove existing math result if present
      const existingMath = block.querySelector('.math-result');
      if (existingMath) block.removeChild(existingMath);
      continue;
    }

    // Find existing math-result span in this block
    let existingMath = null;
    for (const child of block.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && child.classList && child.classList.contains('math-result')) {
        existingMath = child;
        break;
      }
    }

    const res = evaluateLineMath(lineText, vars);

    if (res !== null) {
      const resultText = '\u2192 ' + res;
      if (existingMath) {
        if (existingMath.textContent !== resultText) {
          existingMath.textContent = resultText;
        }
      } else {
        const mathSpan = document.createElement('span');
        mathSpan.className = 'math-result';
        mathSpan.contentEditable = 'false';
        mathSpan.textContent = resultText;
        block.appendChild(mathSpan);
      }
    } else {
      if (existingMath) {
        block.removeChild(existingMath);
      }
    }
  }
}

// ── LaTeX live rendering ─────────────────

function renderLatexInPlace() {
  if (latexJustUnrendered) {
    latexJustUnrendered = false;
    return;
  }

  const sel = window.getSelection();
  if (!sel.rangeCount) return;

  let cursorBlock = sel.focusNode;
  if (cursorBlock && cursorBlock.nodeType === Node.TEXT_NODE) cursorBlock = cursorBlock.parentElement;
  if (cursorBlock) cursorBlock = cursorBlock.closest('.line, DIV, P');

  const blocks = Array.from(editor.children);
  for (const block of blocks) {
    if (block === editor) continue;
    const isCursorBlock = (block === cursorBlock);

    // --- Handle already-rendered .katex-rendered elements ---
    if (isCursorBlock) {
      const renderedEls = block.querySelectorAll('.katex-rendered');
      for (const el of renderedEls) {
        if (isSelectionInsideOrAdjacent(sel, el)) {
          unrenderLatexElement(el);
        }
      }
      currentEditingLatexBlock = block;
      continue; // Don't render LaTeX in the block we're currently editing
    }

    // --- Render raw LaTeX text in blocks the cursor is NOT in ---
    renderRawLatexInBlock(block);
  }
}

function isSelectionInsideOrAdjacent(sel, el) {
  if (!sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  try {
    return el.contains(range.startContainer) || el.contains(range.endContainer);
  } catch (e) {
    return false;
  }
}

function renderRawLatexInBlock(block) {
  // Collect text nodes (excluding math-result, katex-rendered)
  const textParts = [];
  function collectText(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && child.classList) {
        if (child.classList.contains('math-result') || child.classList.contains('katex-rendered')) continue;
      }
      if (child.nodeType === Node.TEXT_NODE) {
        textParts.push(child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        collectText(child);
      }
    }
  }
  collectText(block);

  // Build full text from text nodes to find LaTeX patterns
  let fullText = '';
  const nodeMap = [];
  for (const tn of textParts) {
    const start = fullText.length;
    fullText += tn.textContent;
    nodeMap.push({ node: tn, startIdx: start, endIdx: fullText.length });
  }

  if (!fullText.includes('$')) return;

  // Match block $$...$$ first (only if entire text is $$...$$) 
  const blockMatch = fullText.trim().match(/^\$\$(.+)\$\$$/);
  if (blockMatch && fullText.trim() === fullText.replace(/[\u200B]/g, '').trim()) {
    const tex = blockMatch[1];
    try {
      const rendered = katex.renderToString(tex, { throwOnError: true, displayMode: true });
      const el = document.createElement('div');
      el.className = 'katex-rendered katex-block';
      el.setAttribute('data-latex', fullText.trim());
      el.contentEditable = 'false';
      el.innerHTML = rendered;
      // Replace entire block content
      block.innerHTML = '';
      block.appendChild(el);
      return;
    } catch (e) {
      // Parse error — leave raw
      return;
    }
  }

  // Match inline $...$ (not $$)
  const inlineRegex = /(?<!\$)\$(?!\$)(.+?)(?<!\$)\$(?!\$)/g;
  let match;
  const replacements = [];
  while ((match = inlineRegex.exec(fullText)) !== null) {
    replacements.push({ start: match.index, end: match.index + match[0].length, tex: match[1], raw: match[0] });
  }

  if (replacements.length === 0) return;

  // Sort descending by start to replace without shifting offsets
  replacements.sort((a, b) => b.start - a.start);

  for (const rep of replacements) {
    try {
      const rendered = katex.renderToString(rep.tex, { throwOnError: true, displayMode: false });
      const el = document.createElement('span');
      el.className = 'katex-rendered';
      el.setAttribute('data-latex', rep.raw);
      el.contentEditable = 'false';
      el.innerHTML = rendered;
      replaceTextRange(block, nodeMap, rep.start, rep.end, el);
    } catch (e) {
      // Parse error — leave as raw text
    }
  }
}

function replaceTextRange(block, nodeMap, start, end, newEl) {
  let startNode = null, startOffset = 0;
  let endNode = null, endOffset = 0;

  for (const entry of nodeMap) {
    if (!startNode && entry.endIdx > start) {
      startNode = entry.node;
      startOffset = start - entry.startIdx;
    }
    if (entry.endIdx >= end) {
      endNode = entry.node;
      endOffset = end - entry.startIdx;
      break;
    }
  }

  if (!startNode || !endNode) return;

  if (startNode === endNode) {
    const before = startNode.textContent.substring(0, startOffset);
    const after = startNode.textContent.substring(endOffset);
    const parent = startNode.parentNode;

    if (after) parent.insertBefore(document.createTextNode(after), startNode.nextSibling);
    parent.insertBefore(newEl, startNode.nextSibling);
    if (before) {
      startNode.textContent = before;
    } else {
      parent.removeChild(startNode);
    }
  } else {
    const parent = startNode.parentNode;
    const before = startNode.textContent.substring(0, startOffset);
    const after = endNode.textContent.substring(endOffset);

    let current = startNode.nextSibling;
    while (current && current !== endNode) {
      const next = current.nextSibling;
      parent.removeChild(current);
      current = next;
    }

    if (after) parent.insertBefore(document.createTextNode(after), endNode.nextSibling);
    parent.insertBefore(newEl, endNode.nextSibling || null);
    parent.removeChild(endNode);

    if (before) {
      startNode.textContent = before;
    } else {
      parent.removeChild(startNode);
    }
  }
}

function unrenderLatexElement(el) {
  const rawLatex = el.getAttribute('data-latex') || '';
  const parent = el.parentNode;

  let openDelim, closeDelim, innerTex;
  if (rawLatex.startsWith('$$') && rawLatex.endsWith('$$')) {
    openDelim = '$$';
    closeDelim = '$$';
    innerTex = rawLatex.slice(2, -2);
  } else if (rawLatex.startsWith('$') && rawLatex.endsWith('$')) {
    openDelim = '$';
    closeDelim = '$';
    innerTex = rawLatex.slice(1, -1);
  } else {
    const textNode = document.createTextNode(rawLatex);
    parent.replaceChild(textNode, el);
    return;
  }

  const openSpan = document.createElement('span');
  openSpan.className = 'md-marker';
  openSpan.textContent = openDelim;

  const texNode = document.createTextNode(innerTex);

  const closeSpan = document.createElement('span');
  closeSpan.className = 'md-marker';
  closeSpan.textContent = closeDelim;

  parent.insertBefore(openSpan, el);
  parent.insertBefore(texNode, el);
  parent.insertBefore(closeSpan, el);
  parent.removeChild(el);

  // Place cursor inside the inner text
  const sel = window.getSelection();
  const range = document.createRange();
  range.setStart(texNode, innerTex.length);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function handleLatexClick(e) {
  const rendered = e.target.closest('.katex-rendered');
  if (!rendered || !editor.contains(rendered)) return;

  e.preventDefault();
  e.stopPropagation();

  latexJustUnrendered = true;
  unrenderLatexElement(rendered);
  debouncedSave();
}

function htmlToContent() {
  let out = '';

  function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('math-result')) {
        continue;
      }
      // KaTeX rendered element: extract raw LaTeX from data-latex
      if (child.nodeType === Node.ELEMENT_NODE && child.classList && child.classList.contains('katex-rendered')) {
        const rawLatex = child.getAttribute('data-latex') || '';
        out += rawLatex;
        // If it's a block element, add newline
        if (child.classList.contains('katex-block') && out.length > 0 && !out.endsWith('\n')) {
          out += '\n';
        }
        continue;
      }
      if (child.nodeType === Node.TEXT_NODE) {
        // preserve \uE000 marker
        out += child.textContent.replace(/\u200B/g, '');
      } else if (child.nodeName === 'BR') {
        out += '\n';
      } else if (child.classList && child.classList.contains('cb')) {
        out += child.classList.contains('checked') ? '[x]' : '[ ]';
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isBlock = /^(DIV|P)$/.test(child.nodeName);
        let prefix = '';
        if (child.classList.contains('heading-1')) prefix = '# ';
        else if (child.classList.contains('heading-2')) prefix = '## ';
        else if (child.classList.contains('bullet-1')) prefix = '- ';
        else if (child.classList.contains('bullet-2')) prefix = '  - ';
        else if (child.classList.contains('bullet-3')) prefix = '    - ';

        if (prefix) out += prefix;

        const isFmt = /^(B|STRONG|I|EM)$/.test(child.nodeName);
        if (isFmt) out += `<${child.nodeName.toLowerCase()}>`;

        walk(child);

        if (isFmt) out += `</${child.nodeName.toLowerCase()}>`;

        if (isBlock && out.length > 0 && !out.endsWith('\n')) {
          out += '\n';
        }
      }
    }
  }

  walk(editor);
  if (out.endsWith('\n')) {
    out = out.slice(0, -1);
  }
  return out;
}

// ── Checkbox handling ────────────────────

function createCheckboxSpan(checked) {
  const span = document.createElement('span');
  span.className = checked ? 'cb checked' : 'cb';
  span.contentEditable = 'false';
  return span;
}

function handleCheckboxTyping() {
  let replaced = true;
  let lastAfterNode = null;

  while (replaced) {
    replaced = false;
    const walker = document.createTreeWalker(
      editor,
      NodeFilter.SHOW_TEXT,
      null
    );
    let node;
    while ((node = walker.nextNode())) {
      const idx = node.textContent.indexOf('[]');
      if (idx === -1) continue;

      replaced = true;
      const before = node.textContent.substring(0, idx);
      const after = node.textContent.substring(idx + 2);
      const parent = node.parentNode;

      if (before) parent.insertBefore(document.createTextNode(before), node);
      parent.insertBefore(createCheckboxSpan(false), node);

      if (after) {
        const afterText = document.createTextNode(after);
        parent.insertBefore(afterText, node);
        lastAfterNode = afterText;
      } else {
        const spacer = document.createTextNode('\u200B');
        parent.insertBefore(spacer, node);
        lastAfterNode = spacer;
      }

      parent.removeChild(node);
      break;
    }
  }

  if (lastAfterNode) {
    const sel = window.getSelection();
    const range = document.createRange();
    range.setStart(lastAfterNode, 0);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

function handleCheckboxClick(e) {
  const span = e.target.closest('.cb');
  if (!span || !editor.contains(span)) return;
  span.classList.toggle('checked');
  debouncedSave();
}

// ── Save / persistence ───────────────────

function saveCurrentNote() {
  if (!notes.length) return;
  const note = notes[currentIndex];
  const content = editor.innerHTML;
  note.content = content;
  notesApi.updateContent(note.id, content);
}

function debouncedSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveCurrentNote, 300);
}

function saveLastActive() {
  if (notes.length) {
    settingsApi.set('last_active_note_id', notes[currentIndex].id);
  }
}

// ── CRUD ─────────────────────────────────

async function createNote() {
  clearTimeout(saveTimer);
  saveCurrentNote();

  const result = await notesApi.create();
  if (result.error) {
    showToast(result.error);
    return;
  }

  notes.push(result.note);
  currentIndex = notes.length - 1;
  render();
  focusEditor();
  saveLastActive();
}

async function deleteCurrentNote() {
  if (notes.length <= 1) {
    showToast('cannot delete the last note');
    return;
  }

  clearTimeout(saveTimer);
  const note = notes[currentIndex];
  const result = await notesApi.delete(note.id);
  if (result.error) return;

  notes.splice(currentIndex, 1);
  currentIndex = Math.max(0, currentIndex - 1);
  render();
  focusEditor();
  saveLastActive();
}

// ── Navigation ───────────────────────────

async function navigate(direction) {
  if (animating) return;
  const target = currentIndex + direction;
  if (target < 0 || target >= notes.length) return;

  clearTimeout(saveTimer);

  const current = notes[currentIndex];
  const content = htmlToContent();

  let newIndex;
  if (content.trim() === '' && notes.length > 1) {
    await notesApi.delete(current.id);
    notes.splice(currentIndex, 1);
    showToast('empty note deleted');

    if (direction === -1) {
      newIndex = Math.max(0, currentIndex - 1);
    } else {
      newIndex = Math.min(currentIndex, notes.length - 1);
    }
  } else {
    current.content = content;
    notesApi.updateContent(current.id, content);
    newIndex = target;
  }

  const newNote = notes[newIndex];
  const newHtml = contentToHtml(newNote.content);

  updateIndicator(newIndex);

  animateSlide(direction, newHtml, () => {
    currentIndex = newIndex;
    render();
    focusEditor();
    saveLastActive();
  });
}

function animateSlide(direction, newHtml, onComplete) {
  animating = true;

  const incoming = document.createElement('div');
  incoming.className = 'editor-incoming';
  incoming.innerHTML = newHtml;

  const enterFrom = direction === 1 ? '100%' : '-100%';
  const exitTo = direction === 1 ? '-100%' : '100%';

  incoming.style.transform = `translateX(${enterFrom})`;
  editorViewport.appendChild(incoming);

  // Force reflow so initial transform is applied before transition starts
  incoming.offsetHeight;

  editor.classList.add('sliding');
  editor.style.transform = `translateX(${exitTo})`;
  incoming.style.transform = 'translateX(0)';

  let done = false;
  function cleanup() {
    if (done) return;
    done = true;
    editor.classList.remove('sliding');
    editor.style.transform = '';
    incoming.remove();
    animating = false;
    onComplete();
  }

  incoming.addEventListener('transitionend', cleanup, { once: true });
  setTimeout(cleanup, 225);
}

// ── Toast ────────────────────────────────

function showToast(message, action = null) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = '';
  toastEl.appendChild(document.createTextNode(message));
  if (action) {
    const btn = document.createElement('button');
    btn.textContent = action.text;
    btn.onclick = () => {
      toastEl.classList.remove('visible');
      action.onClick();
    };
    toastEl.appendChild(btn);
  }
  toastEl.classList.add('visible');
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), action && action.duration ? action.duration : 2000);
}

// ── Pomodoro Timer ───────────────────────

function pulseBorder() {
  window.aside.window.show();
  const appEl = document.getElementById('app');
  appEl.classList.remove('timer-pulse');
  void appEl.offsetWidth; // force reflow
  appEl.classList.add('timer-pulse');
  setTimeout(() => appEl.classList.remove('timer-pulse'), 1500);
}

function updateTimerUI() {
  const footerCenter = document.getElementById('footer-center');
  if (!timerState) {
    footerCenter.classList.remove('timer-active');
    timerUi.textContent = '';
    return;
  }

  footerCenter.classList.add('timer-active');

  if (timerState.paused) timerUi.classList.add('paused');
  else timerUi.classList.remove('paused');

  const m = Math.floor(timerState.remaining / 60);
  let s = timerState.remaining % 60;
  if (s < 10) s = '0' + s;

  timerUi.textContent = `${m}:${s}`;
}

function startTimer(mode) {
  if (timerState && !timerState.paused && timerInterval) return;
  if (timerInterval) clearInterval(timerInterval);

  const totalSecs = mode === 'study' ? 55 * 60 : 30 * 60;

  timerState = {
    mode,
    phase: mode === 'study' ? 'work' : 'read',
    total: totalSecs,
    remaining: totalSecs,
    paused: false
  };

  updateTimerUI();
  timerInterval = setInterval(timerTick, 1000);
}

function stopTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
  timerState = null;
  updateTimerUI();
}

function pauseTimer() {
  if (timerState && !timerState.paused) {
    timerState.paused = true;
    updateTimerUI();
  }
}

function resumeTimer() {
  if (timerState && timerState.paused) {
    timerState.paused = false;
    updateTimerUI();
  }
}

function timerTick() {
  if (!timerState || timerState.paused) return;
  timerState.remaining--;
  updateTimerUI();

  if (timerState.remaining <= 0) {
    if (timerState.mode === 'study') {
      if (timerState.phase === 'work') {
        pulseBorder();
        showToast('break started');
        timerState.phase = 'break';
        timerState.total = 5 * 60;
        timerState.remaining = 5 * 60;
        updateTimerUI();
      } else if (timerState.phase === 'break') {
        pulseBorder();
        stopTimer();
        showToast('break over — start another session?', {
          text: 'Start',
          onClick: () => startTimer('study'),
          duration: 10000
        });
      }
    } else if (timerState.mode === 'read') {
      pulseBorder();
      stopTimer();
    }
  }
}

function handleTimerCommand(cmd) {
  if (cmd === 'timer study') {
    if (!timerState) startTimer('study');
  } else if (cmd === 'timer read') {
    if (!timerState) startTimer('read');
  } else if (cmd === 'timer stop') {
    stopTimer();
  } else if (cmd === 'timer pause') {
    pauseTimer();
  } else if (cmd === 'timer resume') {
    resumeTimer();
  }
}

// ── Focus helper ─────────────────────────

function focusEditor() {
  editor.focus();
  const sel = window.getSelection();
  sel.selectAllChildren(editor);
  sel.collapseToEnd();
}

function ensureCursorVisible() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return;

  const range = sel.getRangeAt(0).cloneRange();
  range.collapse(false);

  let rect = range.getBoundingClientRect();
  if (rect.x === 0 && rect.y === 0 && rect.width === 0 && rect.height === 0) {
    const span = document.createElement('span');
    span.textContent = '\u200B';
    range.insertNode(span);
    rect = span.getBoundingClientRect();
    const parent = span.parentNode;
    parent.removeChild(span);
    parent.normalize();
  }

  const editorRect = editor.getBoundingClientRect();

  const cursorTop = rect.top - editorRect.top + editor.scrollTop;
  const cursorBottom = cursorTop + rect.height;

  const viewportHeight = editor.clientHeight;
  const currentScroll = editor.scrollTop;

  const pad = 24;

  if (cursorBottom > currentScroll + viewportHeight - pad) {
    editor.scrollTop = cursorBottom - viewportHeight + pad;
  } else if (cursorTop < currentScroll + pad) {
    editor.scrollTop = cursorTop - pad;
  }
}

// ── Event binding ────────────────────────

function bindEvents() {
  deleteBtn.addEventListener('click', deleteCurrentNote);
  themeSwitch.addEventListener('click', toggleTheme);
  pinBtn.addEventListener('click', togglePin);
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettings();
  });
  hotkeyBtn.addEventListener('click', () => startHotkeyRecording(null));
  quickSettingsBtn.addEventListener('click', () => startHotkeyRecording('quick_settings'));
  quickPinBtn.addEventListener('click', () => startHotkeyRecording('quick_pin'));

  const groupHeaders = document.querySelectorAll('.settings-group-header');
  groupHeaders.forEach(header => {
    header.addEventListener('click', () => {
      header.parentElement.classList.toggle('expanded');
    });
  });

  const settingsSidebar = document.querySelector('.settings-sidebar');
  if (settingsSidebar) {
    settingsSidebar.addEventListener('click', (e) => {
      const item = e.target.closest('.settings-sidebar-item');
      if (item) showSettingsCategory(item.dataset.category);
    });
  }

  fontSizeSlider.addEventListener('input', () => {
    applyFontSizeFromSlider(parseInt(fontSizeSlider.value, 10));
  });
  opacitySlider.addEventListener('input', () => {
    applyOpacityFromSlider(parseInt(opacitySlider.value, 10));
  });

  taskbarPadSwitch.addEventListener('click', () => {
    taskbarPadding = !taskbarPadding;
    taskbarPadSwitch.classList.toggle('active', taskbarPadding);
    settingsApi.set('taskbar_padding', taskbarPadding);
    window.aside.window.reposition(true);
  });
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch(searchInput.value), 80);
  });

  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
    }
  });

  searchOverlay.addEventListener('click', (e) => {
    if (e.target === searchOverlay) {
      closeSearch();
    }
  });

  editor.addEventListener('click', handleCheckboxClick);

  editor.addEventListener('input', () => {
    handleLineFormatting();
    handleCheckboxTyping();
    updateMathInPlace();
    renderLatexInPlace();
    debouncedSave();
    ensureCursorVisible();
  });

  editor.addEventListener('click', handleLatexClick);

  document.addEventListener('selectionchange', () => {
    clearTimeout(renderLatexTimer);
    renderLatexTimer = setTimeout(renderLatexInPlace, 50);
  });



  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const sel = window.getSelection();
      if (!sel.rangeCount || !sel.isCollapsed) return;

      let blockContext = sel.focusNode;
      if (blockContext && blockContext.nodeType === Node.TEXT_NODE) blockContext = blockContext.parentElement;
      const block = blockContext ? blockContext.closest('.line, DIV, P') : null;
      if (!block || block === editor) return;

      if (block.classList.contains('bullet')) {
        e.preventDefault();

        let level = 1;
        if (block.classList.contains('bullet-2')) level = 2;
        if (block.classList.contains('bullet-3')) level = 3;

        if (e.shiftKey) {
          if (level > 1) {
            level--;
            block.className = `line bullet bullet-${level}`;
            debouncedSave();
          }
        } else {
          if (level < 3) {
            level++;
            block.className = `line bullet bullet-${level}`;
            debouncedSave();
          }
        }
        return;
      }
      
      // Allow default tab behavior otherwise
    }

    if (e.key === 'Backspace') {
      const sel = window.getSelection();
      if (!sel.isCollapsed) return;

      const range = sel.getRangeAt(0);
      let container = range.startContainer;
      let offset = range.startOffset;

      let blockContext = container;
      if (blockContext.nodeType === Node.TEXT_NODE) blockContext = blockContext.parentElement;
      const block = blockContext ? blockContext.closest('.line, DIV, P') : null;
      
      if (block && block !== editor && (block.classList.contains('heading-1') || block.classList.contains('heading-2') || block.classList.contains('bullet'))) {
        const preCaretRange = range.cloneRange();
        preCaretRange.selectNodeContents(block);
        preCaretRange.setEnd(container, offset);
        if (preCaretRange.toString().length === 0) {
          e.preventDefault();
          block.className = 'line';
          if (!block.textContent) block.innerHTML = '<br>';
          debouncedSave();
          return;
        }
      }

      if (container.nodeType === Node.TEXT_NODE) {
        const textBefore = container.textContent.substring(0, offset);
        if (/^[\u200B]*$/.test(textBefore)) {
          let prev = container.previousSibling;
          if (prev && prev.nodeType === Node.ELEMENT_NODE && prev.classList.contains('cb')) {
            e.preventDefault();
            prev.remove();
            updateMathInPlace();
            debouncedSave();
            return;
          }
        }
      } else if (container.nodeType === Node.ELEMENT_NODE) {
        let nodeBefore = container.childNodes[offset - 1];
        if (nodeBefore && nodeBefore.nodeType === Node.TEXT_NODE && /^[\u200B]*$/.test(nodeBefore.textContent)) {
          nodeBefore = nodeBefore.previousSibling;
        }
        if (nodeBefore && nodeBefore.nodeType === Node.ELEMENT_NODE && nodeBefore.classList.contains('cb')) {
          e.preventDefault();
          nodeBefore.remove();
          updateMathInPlace();
          debouncedSave();
          return;
        }
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const sel = window.getSelection();
      if (!sel.rangeCount) return;

      let blockContext = sel.focusNode;
      if (blockContext && blockContext.nodeType === Node.TEXT_NODE) blockContext = blockContext.parentElement;
      const block = blockContext ? blockContext.closest('.line, DIV, P') : null;
      if (!block || block === editor) {
        // Fallback: create first line
        const newDiv = document.createElement('div');
        newDiv.className = 'line';
        newDiv.innerHTML = '<br>';
        editor.appendChild(newDiv);
        const r = document.createRange();
        r.setStart(newDiv, 0);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
        ensureCursorVisible();
        debouncedSave();
        return;
      }

      // Get text content of block for pattern matching
      const blockText = block.textContent;

      // Timer command check
      const timerMatch = blockText.trim().match(/^timer (study|read|stop|pause|resume)$/);
      if (timerMatch) {
        const cmd = timerMatch[0];
        block.innerHTML = '<br>';
        const r = document.createRange();
        r.setStart(block, 0);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
        ensureCursorVisible();
        debouncedSave();
        handleTimerCommand(cmd);
        return;
      }

      // Heading lines: break out of heading, new line is plain
      if (block.classList.contains('heading-1') || block.classList.contains('heading-2')) {
        const range = sel.getRangeAt(0);
        const afterRange = document.createRange();
        afterRange.setStart(range.endContainer, range.endOffset);
        afterRange.setEnd(block, block.childNodes.length);
        const extracted = afterRange.extractContents();

        const newDiv = document.createElement('div');
        newDiv.className = 'line';
        if (extracted.textContent.length === 0) {
          newDiv.innerHTML = '<br>';
        } else {
          newDiv.appendChild(extracted);
        }

        block.after(newDiv);

        const newRange = document.createRange();
        newRange.setStart(newDiv, 0);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);

        ensureCursorVisible();
        debouncedSave();
        return;
      }

      // Checkbox auto-continue
      const cbMatch = blockText.match(/^(\s*(?:-\s+)?\[[ x]\]\s*)/);
      if (cbMatch) {
        const prefix = cbMatch[1];
        if (blockText.trim() === prefix.trim()) {
          // Empty checkbox line — clear it
          block.innerHTML = '<br>';
          const r = document.createRange();
          r.setStart(block, 0);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        } else {
          // Split at cursor, new line gets checkbox prefix
          const range = sel.getRangeAt(0);
          const afterRange = document.createRange();
          afterRange.setStart(range.endContainer, range.endOffset);
          afterRange.setEnd(block, block.childNodes.length);
          const extracted = afterRange.extractContents();

          const newDiv = document.createElement('div');
          newDiv.className = 'line';
          const newPrefix = prefix.replace(/\[x\]/, '[ ]');
          const prefixText = document.createTextNode(newPrefix);
          newDiv.appendChild(prefixText);
          if (extracted.textContent.length > 0) {
            newDiv.appendChild(extracted);
          }

          block.after(newDiv);

          const newRange = document.createRange();
          newRange.setStart(prefixText, prefixText.length);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
        ensureCursorVisible();
        debouncedSave();
        return;
      }

      // Bullet auto-continue
      if (block.classList.contains('bullet')) {
        if (block.textContent.replace(/[\u200B]/g, '').trim() === '') {
          // Empty bullet line — clear it
          block.innerHTML = '<br>';
          block.className = 'line';
          const r = document.createRange();
          r.setStart(block, 0);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        } else {
          // Split at cursor, new line gets same bullet class
          const range = sel.getRangeAt(0);
          const afterRange = document.createRange();
          afterRange.setStart(range.endContainer, range.endOffset);
          afterRange.setEnd(block, block.childNodes.length);
          const extracted = afterRange.extractContents();

          const newDiv = document.createElement('div');
          newDiv.className = block.className;
          if (extracted.textContent.length === 0) {
            newDiv.innerHTML = '<br>';
          } else {
            newDiv.appendChild(extracted);
          }

          block.after(newDiv);

          const newRange = document.createRange();
          newRange.setStart(newDiv, 0);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
        ensureCursorVisible();
        debouncedSave();
        return;
      }

      // Math line: add extra blank line
      const getBlockTextNoMath = (el) => {
        let t = '';
        for (const child of el.childNodes) {
          if (child.nodeType === Node.ELEMENT_NODE && child.classList && child.classList.contains('math-result')) continue;
          t += child.textContent;
        }
        return t;
      };

      const mathBlockText = getBlockTextNoMath(block);
      console.log('Enter handler fired, line content:', mathBlockText);

      const isMathLine = (() => {
        let vars = {};
        let curr = block.previousElementSibling;
        const prevTexts = [];
        while (curr) {
          if (curr !== editor) prevTexts.unshift(getBlockTextNoMath(curr));
          curr = curr.previousElementSibling;
        }
        for (const l of prevTexts) evaluateLineMath(l, vars);
        return evaluateLineMath(mathBlockText, vars) !== null;
      })();

      if (isMathLine) {
        const newDiv1 = document.createElement('div');
        newDiv1.className = 'line';
        newDiv1.innerHTML = '<br>';
        const newDiv2 = document.createElement('div');
        newDiv2.className = 'line';
        newDiv2.innerHTML = '<br>';
        block.after(newDiv1);
        newDiv1.after(newDiv2);

        const newRange = document.createRange();
        newRange.setStart(newDiv2, 0);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);
        updateMathInPlace();
        ensureCursorVisible();
        debouncedSave();
        return;
      }

      // Default: split line at cursor, content after cursor goes to new div
      const range = sel.getRangeAt(0);
      const afterRange = document.createRange();
      afterRange.setStart(range.endContainer, range.endOffset);
      afterRange.setEnd(block, block.childNodes.length);
      const extracted = afterRange.extractContents();

      const newDiv = document.createElement('div');
      newDiv.className = 'line';
      if (extracted.textContent.length === 0) {
        newDiv.innerHTML = '<br>';
      } else {
        newDiv.appendChild(extracted);
      }

      block.after(newDiv);

      // If the current block is now empty, add a <br>
      if (block.textContent.length === 0 && !block.querySelector('br')) {
        block.innerHTML = '<br>';
      }

      const newRange = document.createRange();
      newRange.setStart(newDiv, 0);
      newRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(newRange);

      ensureCursorVisible();
      debouncedSave();
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      document.execCommand('bold');
      debouncedSave();
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      document.execCommand('italic');
      debouncedSave();
      return;
    }
  });

  editor.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  });

  document.addEventListener('keydown', (e) => {
    if (settingsOpen) {
      if (recordingHotkey) {
        e.preventDefault();
        if (e.key === 'Escape') {
          cancelHotkeyRecording();
          return;
        }
        const accel = keyEventToAccelerator(e);
        if (accel) applyHotkey(accel, recordingPreset);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
      return;
    }

    if (searchOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
      }
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openSearch();
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      createNote();
    } else if (e.ctrlKey && !e.shiftKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      navigate(-1);
    } else if (e.ctrlKey && !e.shiftKey && e.key === 'ArrowRight') {
      e.preventDefault();
      navigate(1);
    }
  });

  if (patternSwitch) {
    patternSwitch.addEventListener('click', (e) => {
      const segment = e.target.closest('.pattern-segment');
      if (!segment) return;
      const newPattern = segment.dataset.pattern;
      if (newPattern && newPattern !== backgroundPattern) {
        backgroundPattern = newPattern;
        applyBackgroundPattern();
        settingsApi.set('background_pattern', backgroundPattern);
      }
    });
  }

  if (tintBtn) {
    tintBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tintPicker.classList.toggle('open');
    });
  }

  if (tintPicker) {
    tintPicker.addEventListener('click', (e) => {
      if (!notes.length) return;

      const circle = e.target.closest('.tint-circle');
      if (!circle) return;

      const newTint = circle.dataset.tint;
      const currentNote = notes[currentIndex];

      // 'none' strips entirely
      const finalTint = newTint === 'none' ? null : newTint;

      currentNote.tint = finalTint;
      applyTint(finalTint);
      notesApi.updateTint(currentNote.id, finalTint);
    });
  }

  document.addEventListener('click', (e) => {
    if (tintPicker && tintPicker.classList.contains('open') && !tintPicker.contains(e.target) && !tintBtn.contains(e.target)) {
      tintPicker.classList.remove('open');
    }
  });

  const controlsWrapper = document.getElementById('controls-wrapper');
  if (controlsWrapper && tintPicker) {
    controlsWrapper.addEventListener('mouseleave', () => {
      tintPicker.classList.remove('open');
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveCurrentNote();
  });

  window.addEventListener('focus', () => {
    focusEditor();
  });

  window.addEventListener('wheel', (e) => {
    if (settingsOpen || searchOpen || animating) return;

    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 0) {
      const now = Date.now();
      if (now - lastSwipeTime < 300) {
        swipeAccumulator = 0;
        return;
      }

      swipeAccumulator += e.deltaX;

      const swipeThreshold = 100;
      if (Math.abs(swipeAccumulator) > swipeThreshold) {
        if (swipeAccumulator > 0) {
          navigate(1);
        } else {
          navigate(-1);
        }
        swipeAccumulator = 0;
        lastSwipeTime = now;
      }
    } else {
      swipeAccumulator = 0;
    }
  });

  if (window.aside && window.aside.window) {
    if (window.aside.window.onOpenSettings) {
      window.aside.window.onOpenSettings(() => {
        if (!settingsOpen) openSettings();
      });
    }
    if (window.aside.window.onToggleSettings) {
      window.aside.window.onToggleSettings(() => {
        settingsOpen ? closeSettings() : openSettings();
      });
    }
    if (window.aside.window.onTogglePin) {
      window.aside.window.onTogglePin(() => {
        togglePin();
      });
    }
    if (window.aside.window.onPositionChanged) {
      window.aside.window.onPositionChanged((_event, pos) => {
        windowPosition = pos;
        if (settingsOpen) {
          const isLargePosition = ['center', 'left-half', 'right-half'].includes(windowPosition);
          settingsOverlay.classList.toggle('two-col', isLargePosition);
          if (isLargePosition) {
            showSettingsCategory('appearance');
          }
          renderPresetsList();
        }
      });
    }
  }
}

// ── Boot ─────────────────────────────────

init();
