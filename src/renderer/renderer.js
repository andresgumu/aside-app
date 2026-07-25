import changelog from './changelog.json';
import katex from 'katex';
import { tokenizeCodeLine, normalizeLang, detectLang, CODE_START_STATE } from './highlight.js';

const { notes: notesApi, settings: settingsApi } = window.aside;

// ── SVG icons ────────────────────────────

const ICON_CLOSE = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
  <line class="x-line-1" x1="2" y1="2" x2="12" y2="12"/>
  <line class="x-line-2" x1="12" y1="2" x2="2" y2="12"/>
</svg>`;

const ICON_PIN = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M5.5 1h5v2.5L9 5v3.5h2.5L12 10H4l.5-1.5H7V5L5.5 3.5V1z"/>
  <path d="M8 10v5"/></svg>`;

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

const ICON_KEYBOARD = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.2" stroke-linecap="round">
  <rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/>
  <circle class="kb-dot-1" cx="4.2" cy="6.8" r="0.7" fill="currentColor" stroke="none"/>
  <circle class="kb-dot-2" cx="6.8" cy="6.8" r="0.7" fill="currentColor" stroke="none"/>
  <circle class="kb-dot-3" cx="9.4" cy="6.8" r="0.7" fill="currentColor" stroke="none"/>
  <circle class="kb-dot-4" cx="12" cy="6.8" r="0.7" fill="currentColor" stroke="none"/>
  <path class="kb-space" d="M4.5 10.2h7"/>
</svg>`;

const ICON_PENCIL = `<svg width="12" height="12" viewBox="0 0 16 16" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M11.5 2.5l2 2L6 12l-2.5.5L4 10z"/>
  <path d="M10.5 3.5l2 2"/>
</svg>`;

// ── State ────────────────────────────────

let notes = [];
let currentIndex = 0;
let theme = 'dark';
let fontSize = 24;
let hotkey = 'Alt+A';
let windowPosition = 'bottom-right';
let presetHotkeys = {};
let quickSettingsHotkey = '';
let quickPinHotkey = '';
let nextNoteHotkey = '';
let prevNoteHotkey = '';
let pinned = false;
let taskbarPadding = true;
let launchOnStartup = true;
let appOpacity = 85;
let backgroundPattern = 'dots';
let settingsOpen = false;
let cheatsheetOpen = false;
let cheatsheetSheet = 'shortcuts'; // which tab of the cheat sheet is showing
let showWordCount = true;
let recordingHotkey = false;
let recordingPreset = null; // null if global, else the preset name
let animating = false;
let searchOpen = false;
let saveTimer = null;
let toastTimer = null;
let searchTimer = null;
let tocCloseTimer = null;
let tocEditing = false;
// Two-click delete confirmation for titled notes: holds the id awaiting a second
// click and the timer that clears that pending state.
let pendingDeleteId = null;
let pendingDeleteTimer = null;
// Same two-click pattern for permanently purging a recently-deleted note.
let pendingPurgeId = null;
let pendingPurgeTimer = null;
let timerInterval = null;
let timerState = null;
// Configurable timers (Timer Customization tab). Built-ins keep their command
// words and can't be removed, only re-timed; customs are user-added countdowns.
// breakMinutes 0 = no break; every timer carries the field so the settings
// row always shows an (optional, greyed while 0) break box.
const DEFAULT_TIMERS = [
  { cmd: 'study', minutes: 55, breakMinutes: 5, builtin: true },
  { cmd: 'read', minutes: 30, breakMinutes: 0, builtin: true },
];
const TIMER_RESERVED_WORDS = ['stop', 'pause', 'resume'];
let timers = DEFAULT_TIMERS.map((t) => ({ ...t }));
let swipeAccumulator = 0;
let lastSwipeTime = 0;
// Direction requested while a slide is mid-flight; processed when it completes so
// rapid navigation chains smoothly instead of being dropped.
let pendingNavDirection = 0;
// True when the current note had no content at the moment we navigated to it. Used
// so navigating away only auto-deletes notes that were already blank on arrival —
// never a note the user deliberately cleared this visit.
let currentNoteEmptyOnArrival = false;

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
const appEl = document.getElementById('app');
const pinBtn = document.getElementById('pin-btn');
const indicator = document.getElementById('indicator');
const tocOverlay = document.getElementById('toc-overlay');
const tocList = document.getElementById('toc-list');
const timerUi = document.getElementById('timer-ui');
const controlsTrigger = document.getElementById('controls-trigger');
const toastEl = document.getElementById('toast');
const settingsOverlay = document.getElementById('settings-overlay');
const hotkeyBtn = document.getElementById('hotkey-btn');
const quickSettingsBtn = document.getElementById('quick-settings-hotkey-btn');
const quickPinBtn = document.getElementById('quick-pin-hotkey-btn');
const nextNoteBtn = document.getElementById('next-note-hotkey-btn');
const prevNoteBtn = document.getElementById('prev-note-hotkey-btn');

// "Simple" presets are single global actions (as opposed to the window-position
// presets) — each maps to one settings key, one state var, and one button.
const SIMPLE_PRESETS = {
  quick_settings: 'Quick Settings',
  quick_pin: 'Quick Pin',
  next_note: 'Next Note',
  prev_note: 'Previous Note',
};

function simplePresetBtn(preset) {
  switch (preset) {
    case 'quick_settings': return quickSettingsBtn;
    case 'quick_pin': return quickPinBtn;
    case 'next_note': return nextNoteBtn;
    case 'prev_note': return prevNoteBtn;
    default: return null;
  }
}

function getSimplePresetHotkey(preset) {
  switch (preset) {
    case 'quick_settings': return quickSettingsHotkey;
    case 'quick_pin': return quickPinHotkey;
    case 'next_note': return nextNoteHotkey;
    case 'prev_note': return prevNoteHotkey;
    default: return '';
  }
}

function setSimplePresetHotkey(preset, val) {
  switch (preset) {
    case 'quick_settings': quickSettingsHotkey = val; break;
    case 'quick_pin': quickPinHotkey = val; break;
    case 'next_note': nextNoteHotkey = val; break;
    case 'prev_note': prevNoteHotkey = val; break;
  }
}

function refreshSimplePresetButtons() {
  for (const preset of Object.keys(SIMPLE_PRESETS)) {
    const bound = getSimplePresetHotkey(preset);
    simplePresetBtn(preset).textContent = bound || '–';
    const clearBtn = document.getElementById(`${preset.replace(/_/g, '-')}-clear-btn`);
    if (clearBtn) clearBtn.classList.toggle('hidden', !bound);
  }
}

// Remove a preset shortcut binding entirely (the × button next to a bound key).
// The global toggle hotkey deliberately has no clear button — it must always
// remain bound so the app can't be locked out.
async function clearHotkeyBinding(preset) {
  const result = await window.aside.window.setPresetHotkey(preset, '');
  if (result.action === 'error') {
    showToast(result.message || 'failed to clear shortcut');
    return;
  }
  if (SIMPLE_PRESETS[preset]) setSimplePresetHotkey(preset, '');
  else presetHotkeys[preset] = '';
  refreshSimplePresetButtons();
  renderPresetsList();
  showToast(`Cleared ${presetLabelFor(preset)} shortcut`);
}

// Human label for any preset key (window-position or simple), for toast messages.
function presetLabelFor(preset) {
  return PRESET_LABELS[preset] || SIMPLE_PRESETS[preset] || preset;
}

// Clear a preset's locally-cached hotkey after the main process reassigned it.
function clearPresetLocally(preset) {
  if (!preset) return;
  if (SIMPLE_PRESETS[preset]) setSimplePresetHotkey(preset, '');
  else presetHotkeys[preset] = '';
}
const presetsList = document.getElementById('presets-list');
const fontSizeSlider = document.getElementById('font-size-slider');
const fontSizeValue = document.getElementById('font-size-value');
const opacitySlider = document.getElementById('opacity-slider');
const opacityValue = document.getElementById('opacity-value');
const patternSwitch = document.getElementById('pattern-switch');
const tintBtn = document.getElementById('tint-btn');
const tintPicker = document.getElementById('tint-picker');
const taskbarPadSwitch = document.getElementById('taskbar-pad-switch');
const startupSwitch = document.getElementById('startup-switch');
const timersList = document.getElementById('timers-list');
const newTimerName = document.getElementById('new-timer-name');
const newTimerMins = document.getElementById('new-timer-mins');
const addTimerBtn = document.getElementById('add-timer-btn');
const exportNotesBtn = document.getElementById('export-notes-btn');
const deletedList = document.getElementById('deleted-list');
const wordCountEl = document.getElementById('word-count');
const wordCountSwitch = document.getElementById('word-count-switch');
const cheatsheetBtn = document.getElementById('cheatsheet-btn');
const cheatsheetOverlay = document.getElementById('cheatsheet-overlay');
const cheatsheetPanel = document.getElementById('cheatsheet-panel');
const cheatsheetTabs = document.getElementById('cheatsheet-tabs');
const cheatsheetBody = document.getElementById('cheatsheet-body');
const updateBar = document.getElementById('update-bar');
const updateBarFill = document.getElementById('update-bar-fill');
let updateBarResetTimer = null;
const releaseNotesOverlay = document.getElementById('release-notes-overlay');
const releaseNotesBody = document.getElementById('release-notes-body');
const releaseNotesDismiss = document.getElementById('release-notes-dismiss');
let releaseNotesOpen = false;
// Versions to announce once the moment is right, and the flag that decides when
// it isn't: the popup must never land on top of someone mid-sentence.
let pendingReleaseNotes = null;
let hasTypedThisSession = false;

// ── Initialisation ───────────────────────

async function init() {
  const settings = await settingsApi.getAll();
  theme = settings.theme || 'dark';
  fontSize = settings.font_size || 16;
  hotkey = settings.global_hotkey || 'Alt+A';
  windowPosition = settings.window_position || 'bottom-right';
  presetHotkeys = settings.preset_hotkeys || {};
  appOpacity = settings.opacity !== undefined ? settings.opacity : 97;

  quickSettingsHotkey = settings.quick_settings_hotkey || '';
  quickPinHotkey = settings.quick_pin_hotkey || '';
  nextNoteHotkey = settings.next_note_hotkey || '';
  prevNoteHotkey = settings.prev_note_hotkey || '';
  refreshSimplePresetButtons();

  backgroundPattern = settings.background_pattern || 'dots';
  taskbarPadding = settings.taskbar_padding === true;
  taskbarPadSwitch.classList.toggle('active', taskbarPadding);
  launchOnStartup = settings.launch_on_startup !== false;
  startupSwitch.classList.toggle('active', launchOnStartup);
  showWordCount = settings.show_word_count !== false;
  wordCountSwitch.classList.toggle('active', showWordCount);
  applyWordCountVisibility();
  timers = normalizeTimers(settings.timers);

  applyTheme();
  applyFontSize();
  applyBackgroundPattern();
  // Apply initial opacity based on pinned state
  document.body.classList.toggle('is-pinned', pinned);
  applyWindowOpacity();

  deleteBtn.innerHTML = ICON_CLOSE;
  pinBtn.innerHTML = ICON_PIN;
  controlsTrigger.innerHTML = ICON_MENU;
  if (tintBtn) tintBtn.innerHTML = ICON_PALETTE;
  if (cheatsheetBtn) cheatsheetBtn.innerHTML = ICON_KEYBOARD;

  notes = await notesApi.getAll();

  const lastId = settings.last_active_note_id;
  if (lastId) {
    const idx = notes.findIndex((n) => n.id === lastId);
    currentIndex = idx >= 0 ? idx : notes.length - 1;
  } else {
    currentIndex = notes.length - 1;
  }

  window.aside.app.getVersion().then((v) => {
    const el = document.getElementById('settings-version');
    if (el && typeof v === 'string') el.textContent = `Aside v${v}`;
  });

  render();
  focusEditor();
  bindEvents();
  checkReleaseNotes();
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

let themeSwitchTimer = null;

function toggleTheme() {
  // Cross-fade the whole UI in lockstep (see .theme-switching in styles.css).
  // The class must be on before the theme flips so the recalc sees both.
  const root = document.documentElement;
  root.classList.add('theme-switching');
  clearTimeout(themeSwitchTimer);
  themeSwitchTimer = setTimeout(() => root.classList.remove('theme-switching'), 300);

  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  settingsApi.set('theme', theme);
}

function applyFontSize() {
  document.documentElement.style.setProperty('--font-size', fontSize + 'px');
}

// ── Pin ──────────────────────────────────

// The native window opacity dims the whole window (it's an OS-level setting), so
// keep it fully opaque whenever the settings menu is open or the window is pinned —
// the chosen opacity should only affect the notes view, not the settings UI.
function applyWindowOpacity() {
  const opaque = pinned || settingsOpen;
  window.aside.window.setOpacity(opaque ? 1.0 : (appOpacity / 100));
}

function togglePin() {
  pinned = !pinned;
  pinBtn.classList.toggle('pinned', pinned);
  document.body.classList.toggle('is-pinned', pinned);
  pinBtn.title = pinned ? 'Unpin window' : 'Pin window';
  window.aside.window.setPinned(pinned);
  applyWindowOpacity();
}

// ── Settings overlay ─────────────────────

// Paint the track left of the thumb in the accent color (progress-bar look).
function updateSliderFill(slider) {
  const min = parseFloat(slider.min) || 0;
  const max = parseFloat(slider.max) || 100;
  const pct = ((slider.value - min) / (max - min)) * 100;
  slider.style.setProperty('--fill', pct + '%');
}

function openSettings() {
  settingsOpen = true;
  const isLargePosition = ['center', 'left-half', 'right-half'].includes(windowPosition);
  settingsOverlay.classList.toggle('two-col', isLargePosition);
  showSettingsCategory('appearance');
  hotkeyBtn.textContent = hotkey;
  hotkeyBtn.classList.remove('recording');
  recordingPreset = null;
  renderPresetsList();
  renderTimersList();
  renderDeletedList();
  fontSizeSlider.value = Math.min(Math.max(fontSize, 12), 20);
  fontSizeValue.textContent = fontSizeSlider.value + 'px';
  opacitySlider.value = 100 - appOpacity;
  opacityValue.textContent = (100 - appOpacity) + '%';
  updateSliderFill(fontSizeSlider);
  updateSliderFill(opacitySlider);
  settingsOverlay.classList.add('visible');
  applyWindowOpacity(); // settings is now open → make the whole window fully opaque
}

function showSettingsCategory(cat) {
  document.querySelectorAll('.settings-sidebar-item').forEach(el => {
    el.classList.toggle('active', el.dataset.category === cat);
  });
  document.querySelectorAll('.settings-tab').forEach(el => {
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
  applyWindowOpacity(); // settings closed → restore the notes-view opacity
  focusEditor();
}

// ── Shortcut cheat sheet ─────────────────
// Built fresh on every open so rebound hotkeys and custom timers are always current.

function buildCheatSheet() {
  const global = [['Summon / dismiss', hotkey]];
  if (quickSettingsHotkey) global.push(['Quick settings', quickSettingsHotkey]);
  if (quickPinHotkey) global.push(['Quick pin', quickPinHotkey]);
  if (prevNoteHotkey) global.push(['Previous note', prevNoteHotkey]);
  if (nextNoteHotkey) global.push(['Next note', nextNoteHotkey]);
  for (const [preset, hk] of Object.entries(presetHotkeys)) {
    if (hk) global.push([PRESET_LABELS[preset] || preset, hk]);
  }

  const timerRows = timers.map((t) => [
    `${t.minutes} min${t.breakMinutes ? ` + ${t.breakMinutes} min break` : ''}`,
    `timer ${t.cmd}`,
  ]);
  timerRows.push(['end · pause · resume', 'timer stop / pause / resume']);

  return [
    ['Global — anywhere in Windows', global],
    ['In the app', [
      ['Search notes', 'Ctrl+F'],
      ['Delete note', 'Ctrl+Shift+D'],
      ['Toggle theme', 'Ctrl+Shift+L'],
      ['Toggle pin', 'Ctrl+Shift+P'],
      ['Insert code block', 'Ctrl+Shift+K'],
      ['Indent / outdent bullet', 'Tab / Shift+Tab'],
      ['Move the window', 'Ctrl+drag'],
    ]],
    ['Timers — type in a note, press Enter', timerRows],
    ['Markdown', [
      ['Heading / subheading', '# / ##'],
      ['Bullet', '- + space'],
      ['Numbered list', '1. + space'],
      ['Checklist', '[] + space'],
      ['Bold / italic', '**text** / *text*'],
      ['Strikethrough', '~~text~~'],
      ['Inline code', '`text`'],
      ['Code block', '```cpp + Enter'],
      ['Math', '$x^2$'],
      ['Display math', '$$\\int_0^1$$'],
    ]],
  ];
}

// The LaTeX tab. Each row is [name, preview, commands]: the preview is typeset
// with the same KaTeX path the editor uses, so what you see here is exactly what
// the command produces in a note. Commands is a list because some symbols have
// more than one spelling (\le and \leq render identically).
const LATEX_SHEET = [
  ['Structure', [
    ['Fraction', '\\frac{a}{b}', ['\\frac{a}{b}']],
    ['Superscript (exponent)', 'a^b', ['a^b']],
    ['Subscript', 'a_b', ['a_b']],
    ['Square root', '\\sqrt{x}', ['\\sqrt{x}']],
    ['Nth root', '\\sqrt[n]{x}', ['\\sqrt[n]{x}']],
    ['Summation', '\\sum_{i=1}^{n}', ['\\sum_{i=1}^{n}']],
    ['Definite integral', '\\int_{a}^{b}', ['\\int_{a}^{b}']],
    ['Limit', '\\lim_{x \\to \\infty}', ['\\lim_{x \\to \\infty}']],
    ['Partial derivative', '\\partial', ['\\partial']],
  ]],
  ['Logic', [
    ['For all', '\\forall', ['\\forall']],
    ['There exists', '\\exists', ['\\exists']],
    ['Not', '\\neg', ['\\neg', '\\sim']],
    ['And', '\\land', ['\\land']],
    ['Or', '\\lor', ['\\lor']],
    ['Implies', '\\implies', ['\\implies']],
    ['If and only if', '\\iff', ['\\iff']],
  ]],
  ['Sets', [
    ['Element of', '\\in', ['\\in']],
    ['Not an element of', '\\notin', ['\\notin']],
    ['Proper subset', '\\subset', ['\\subset']],
    ['Subset or equal to', '\\subseteq', ['\\subseteq']],
    ['Union', '\\cup', ['\\cup']],
    ['Intersection', '\\cap', ['\\cap']],
    ['Empty set', '\\emptyset', ['\\emptyset']],
    ['Empty set (variant)', '\\varnothing', ['\\varnothing']],
  ]],
  ['Relations & operators', [
    ['Not equal to', '\\neq', ['\\neq']],
    ['Less than or equal to', '\\le', ['\\le', '\\leq']],
    ['Greater than or equal to', '\\ge', ['\\ge', '\\geq']],
    ['Approximately equal to', '\\approx', ['\\approx']],
    ['Identical / congruent', '\\equiv', ['\\equiv']],
    ['Multiplication cross', '\\times', ['\\times']],
    ['Division sign', '\\div', ['\\div']],
    ['Plus-minus', '\\pm', ['\\pm']],
    ['Minus-plus', '\\mp', ['\\mp']],
    ['Centered dot', '\\cdot', ['\\cdot']],
  ]],
  ['Greek — lowercase', [
    ['Alpha', '\\alpha', ['\\alpha']],
    ['Beta', '\\beta', ['\\beta']],
    ['Gamma', '\\gamma', ['\\gamma']],
    ['Delta', '\\delta', ['\\delta']],
    ['Epsilon', '\\epsilon', ['\\epsilon']],
    ['Epsilon (variant)', '\\varepsilon', ['\\varepsilon']],
    ['Theta', '\\theta', ['\\theta']],
    ['Theta (variant)', '\\vartheta', ['\\vartheta']],
    ['Lambda', '\\lambda', ['\\lambda']],
    ['Mu', '\\mu', ['\\mu']],
    ['Pi', '\\pi', ['\\pi']],
    ['Sigma', '\\sigma', ['\\sigma']],
    ['Omega', '\\omega', ['\\omega']],
  ]],
  ['Greek — uppercase', [
    ['Gamma', '\\Gamma', ['\\Gamma']],
    ['Delta', '\\Delta', ['\\Delta']],
    ['Theta', '\\Theta', ['\\Theta']],
    ['Lambda', '\\Lambda', ['\\Lambda']],
    ['Pi', '\\Pi', ['\\Pi']],
    ['Sigma', '\\Sigma', ['\\Sigma']],
    ['Omega', '\\Omega', ['\\Omega']],
  ]],
];

function csSection(title) {
  const sec = document.createElement('div');
  sec.className = 'cs-section';
  const heading = document.createElement('div');
  heading.className = 'cs-section-title';
  heading.textContent = title;
  sec.appendChild(heading);
  return sec;
}

function renderShortcutSheet() {
  for (const [title, rows] of buildCheatSheet()) {
    const sec = csSection(title);
    for (const [label, keys] of rows) {
      const row = document.createElement('div');
      row.className = 'cs-row';
      const l = document.createElement('span');
      l.className = 'cs-label';
      l.textContent = label;
      const k = document.createElement('span');
      k.className = 'cs-keys';
      k.textContent = keys;
      row.append(l, k);
      sec.appendChild(row);
    }
    cheatsheetBody.appendChild(sec);
  }
}

function renderLatexSheet() {
  for (const [title, rows] of LATEX_SHEET) {
    const sec = csSection(title);
    for (const [label, preview, commands] of rows) {
      const row = document.createElement('div');
      row.className = 'cs-row cs-tex-row';

      const sym = document.createElement('span');
      sym.className = 'cs-tex-symbol';
      const html = renderMath(preview, false);
      if (html) sym.innerHTML = html;
      else sym.textContent = preview; // same fallback the editor uses

      const l = document.createElement('span');
      l.className = 'cs-label';
      l.textContent = label;

      const cmds = document.createElement('span');
      cmds.className = 'cs-tex-cmds';
      for (const cmd of commands) {
        const c = document.createElement('span');
        c.className = 'cs-keys cs-tex-cmd';
        c.textContent = cmd;
        cmds.appendChild(c);
      }

      row.append(sym, l, cmds);
      sec.appendChild(row);
    }
    cheatsheetBody.appendChild(sec);
  }
}

function renderCheatSheet() {
  cheatsheetBody.innerHTML = '';
  for (const tab of cheatsheetTabs.children) {
    tab.classList.toggle('active', tab.dataset.sheet === cheatsheetSheet);
  }
  if (cheatsheetSheet === 'latex') renderLatexSheet();
  else renderShortcutSheet();
}

function showCheatSheet(sheet) {
  cheatsheetSheet = sheet;
  renderCheatSheet();
  cheatsheetPanel.scrollTop = 0; // each tab starts from its own top
}

function openCheatSheet() {
  cheatsheetOpen = true;
  // Always opens on Shortcuts: the footer button is the shortcuts button.
  showCheatSheet('shortcuts');
  cheatsheetOverlay.classList.add('visible');
}

function closeCheatSheet() {
  cheatsheetOpen = false;
  cheatsheetOverlay.classList.remove('visible');
  focusEditor();
}

function cancelHotkeyRecording() {
  if (!recordingHotkey) return;
  recordingHotkey = false;
  window.aside.window.registerHotkeys();

  if (recordingPreset && SIMPLE_PRESETS[recordingPreset]) {
    const btn = simplePresetBtn(recordingPreset);
    btn.classList.remove('recording');
    btn.textContent = getSimplePresetHotkey(recordingPreset) || '–';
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
  nextNoteBtn.classList.remove('recording');
  prevNoteBtn.classList.remove('recording');
  Array.from(presetsList.querySelectorAll('.preset-hotkey-btn')).forEach(btn => btn.classList.remove('recording'));

  if (preset && SIMPLE_PRESETS[preset]) {
    const btn = simplePresetBtn(preset);
    btn.textContent = 'press keys…';
    btn.classList.add('recording');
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
  // Map DOM arrow names to Electron accelerator names so arrow-based hotkeys
  // (e.g. the Next/Previous Note defaults) register correctly.
  else if (key === 'ArrowLeft') key = 'Left';
  else if (key === 'ArrowRight') key = 'Right';
  else if (key === 'ArrowUp') key = 'Up';
  else if (key === 'ArrowDown') key = 'Down';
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
        clearPresetLocally(result.oldPreset);
        renderPresetsList(); // refresh to show old preset is cleared
        refreshSimplePresetButtons();
        showToast(`Bound ${hotkey} to Global Toggle — removed from ${presetLabelFor(result.oldPreset)}`);
      } else {
        showToast(`Bound ${hotkey} to Global Toggle`);
      }
    }
  } else {
    if (accel === 'Delete' || accel === 'Backspace') accel = '';

    if (SIMPLE_PRESETS[preset]) {
      const result = await window.aside.window.setPresetHotkey(preset, accel);
      const label = SIMPLE_PRESETS[preset];

      if (result.action === 'error') {
        showToast(result.message || 'invalid hotkey');
      } else if (result.action === 'cleared') {
        setSimplePresetHotkey(preset, '');
        showToast(`Cleared ${label}`);
      } else if (result.action === 'reassigned') {
        setSimplePresetHotkey(preset, result.hotkey);
        clearPresetLocally(result.oldPreset);
        showToast(`Bound ${accel} to ${label} — removed from ${presetLabelFor(result.oldPreset)}`);
      } else if (result.action === 'bound') {
        setSimplePresetHotkey(preset, result.hotkey);
        showToast(`Bound ${accel} to ${label}`);
      }

    } else {
      const result = await window.aside.window.setPresetHotkey(preset, accel);

      if (result.action === 'error') {
        showToast(result.message || 'invalid hotkey');
      } else if (result.action === 'cleared') {
        presetHotkeys[preset] = '';
      } else if (result.action === 'reassigned') {
        presetHotkeys[preset] = result.hotkey;
        clearPresetLocally(result.oldPreset);
        showToast(`Bound ${accel} to ${presetLabelFor(preset)} — removed from ${presetLabelFor(result.oldPreset)}`);
      } else if (result.action === 'bound') {
        presetHotkeys[preset] = result.hotkey;
        showToast(`Bound ${accel} to ${presetLabelFor(preset)}`);
      }
    }

    refreshSimplePresetButtons();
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
  'right-half': '◨ Right Half Screen',
  'left-third': '▏ Left Third Screen',
  'right-third': '▕ Right Third Screen'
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

    // Box and × live in one right-aligned cell; the × is always present but
    // invisible (space-reserving) on unbound rows, so every hotkey box sits in
    // the same column right beside its ×.
    const cell = document.createElement('div');
    cell.className = 'hotkey-cell';
    cell.appendChild(hkBtn);

    const clearBtn = document.createElement('button');
    clearBtn.className = 'hotkey-clear-btn' + (presetHotkeys[key] ? '' : ' hidden');
    clearBtn.textContent = '×';
    clearBtn.title = 'Remove shortcut';
    clearBtn.onclick = (e) => {
      e.stopPropagation();
      if (presetHotkeys[key]) clearHotkeyBinding(key);
    };
    cell.appendChild(clearBtn);

    row.appendChild(labelSpan);
    row.appendChild(cell);
    presetsList.appendChild(row);
  }
}

async function applyPosition(pos) {
  windowPosition = pos;
  await settingsApi.set('window_position', pos);
  // A chosen preset overrides any custom drag position.
  await window.aside.window.clearCustomPosition();
  window.aside.window.reposition(true);
  
  // Live re-evaluate layout if settings is currently open; the active
  // category carries over between the tab strip and the sidebar.
  if (settingsOpen) {
    const isLargePosition = ['center', 'left-half', 'right-half'].includes(windowPosition);
    settingsOverlay.classList.toggle('two-col', isLargePosition);
  }
}

function applyFontSizeFromSlider(val) {
  fontSize = val;
  applyFontSize();
  fontSizeValue.textContent = val + 'px';
  settingsApi.set('font_size', val);
}

// The slider reads as transparency (0–50%); internally we keep opacity so the
// stored setting and the window-opacity plumbing stay unchanged.
function applyOpacityFromSlider(transparency) {
  appOpacity = 100 - transparency;
  opacityValue.textContent = transparency + '%';
  settingsApi.set('opacity', appOpacity);
  // While the settings menu is open the window stays fully opaque; the new value
  // takes effect on the notes view when settings closes. applyWindowOpacity()
  // handles both the pinned and settings-open cases.
  applyWindowOpacity();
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

  if (results.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    empty.textContent = 'No matches';
    searchResults.appendChild(empty);
    return;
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
  // Skip inside rendered formulas: their text nodes are KaTeX's positioned
  // glyphs, and wrapping one in a <mark> would break the layout — then
  // normalize() on cleanup would merge nodes KaTeX still expects to be separate.
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement && n.parentElement.closest('.md-math'))
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT,
  });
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
  if (!contentIsLegacyHtml(note.content) && note.content && note.content.includes('div class=')) {
    note.content = repairEscapedLegacy(note.content);
  }
  if (contentIsLegacyHtml(note.content)) {
    // Row written by an older version that stored raw editor HTML. Load it once,
    // convert to canonical text, persist, then re-render from the canonical form.
    editor.innerHTML = note.content;
    note.content = htmlToContent();
    notesApi.updateContent(note.id, note.content);
  }
  editor.innerHTML = contentToHtml(note.content);
  hydrateMath(editor);
  renderNoteTimestamp(note);
  updateIndicator(currentIndex);
  applyTint(note.tint || null);
  currentNoteEmptyOnArrival = !editor.textContent.trim();
  updateWordCount();
}

function updateIndicator(index) {
  indicator.textContent = `${index + 1} / ${notes.length}`;
}

// ── Word count ───────────────────────────

function updateWordCount() {
  if (!showWordCount) return;
  const words = (wordCountText().replace(/​/g, ' ').trim().match(/\S+/g) || []).length;
  wordCountEl.textContent = `${words} word${words === 1 ? '' : 's'}`;
}

// editor.textContent would count every glyph KaTeX lays out separately, so a
// single formula could read as a dozen words. Each rendered formula counts as one.
function wordCountText() {
  if (!editor.querySelector('.md-math')) return editor.textContent;
  let out = '';
  (function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) out += child.textContent;
      else if (child.nodeType !== Node.ELEMENT_NODE) continue;
      else if (child.classList.contains('md-math')) out += ' math ';
      else walk(child);
    }
  })(editor);
  return out;
}

function applyWordCountVisibility() {
  wordCountEl.classList.toggle('hidden', !showWordCount);
  if (showWordCount) updateWordCount();
}

// Render the top-right label: the note's title (if any) followed by relative time.
function renderNoteTimestamp(note) {
  noteTimestamp.innerHTML = '';
  if (note.title) {
    const titleSpan = document.createElement('span');
    titleSpan.className = 'note-title';
    titleSpan.textContent = note.title;
    noteTimestamp.appendChild(titleSpan);
  }
  const timeSpan = document.createElement('span');
  timeSpan.className = 'note-time';
  timeSpan.textContent = formatRelativeTime(note.created_at);
  noteTimestamp.appendChild(timeSpan);
}

// ── Table of contents overlay ────────────

function renderToc() {
  tocList.innerHTML = '';

  if (!notes.length) {
    const empty = document.createElement('div');
    empty.className = 'toc-empty';
    empty.textContent = 'No notes';
    tocList.appendChild(empty);
    return;
  }

  notes.forEach((note, i) => {
    const row = document.createElement('div');
    row.className = 'toc-row' + (i === currentIndex ? ' current' : '');

    const marker = document.createElement('span');
    marker.className = 'toc-marker';

    const index = document.createElement('span');
    index.className = 'toc-index';
    index.textContent = i + 1;

    const label = document.createElement('span');
    label.className = 'toc-row-label';
    if (note.title) {
      label.textContent = note.title;
    } else {
      label.classList.add('untitled');
      label.textContent = 'Untitled';
    }

    const time = document.createElement('span');
    time.className = 'toc-time';
    time.textContent = formatRelativeTime(note.created_at);

    const editBtn = document.createElement('button');
    editBtn.className = 'toc-edit-btn';
    editBtn.title = 'Rename note';
    editBtn.innerHTML = ICON_PENCIL;
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      beginTocRename(i, label);
    });

    row.append(marker, index, label, time, editBtn);
    row.addEventListener('click', () => jumpToNote(i));
    tocList.appendChild(row);
  });
}

function beginTocRename(i, label) {
  if (tocEditing) return;
  tocEditing = true;
  cancelTocClose();

  const note = notes[i];
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'toc-title-input';
  input.value = note.title || '';
  input.placeholder = 'Title…';
  input.maxLength = 60;
  input.spellcheck = false;

  let committed = false;
  const commit = (save) => {
    if (committed) return;
    committed = true;
    tocEditing = false;
    if (save) {
      const title = input.value.trim() || null;
      note.title = title;
      notesApi.updateTitle(note.id, title);
      if (i === currentIndex) renderNoteTimestamp(note);
    }
    renderToc();
  };

  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
  });
  input.addEventListener('blur', () => commit(true));

  label.replaceWith(input);
  input.focus();
  input.select();
}

function openToc() {
  cancelTocClose();
  if (tocOverlay.classList.contains('open')) return;
  renderToc();
  tocOverlay.classList.add('open');
}

function closeToc() {
  cancelTocClose();
  tocEditing = false;
  tocOverlay.classList.remove('open');
}

function scheduleTocClose() {
  cancelTocClose();
  // Grace delay so moving from the indicator up onto the overlay doesn't close it.
  tocCloseTimer = setTimeout(() => {
    if (!tocEditing) tocOverlay.classList.remove('open');
  }, 160);
}

function cancelTocClose() {
  if (tocCloseTimer) {
    clearTimeout(tocCloseTimer);
    tocCloseTimer = null;
  }
}

// Jump to an arbitrary note with the slide animation, in the direction of travel.
function jumpToNote(targetIndex) {
  closeToc();
  if (animating || targetIndex === currentIndex || targetIndex < 0 || targetIndex >= notes.length) {
    return;
  }

  clearTimeout(saveTimer);
  const current = notes[currentIndex];
  current.content = htmlToContent();
  notesApi.updateContent(current.id, current.content);

  const direction = targetIndex > currentIndex ? 1 : -1;
  const newNote = notes[targetIndex];
  const newHtml = contentToDisplayHtml(newNote.content);
  const oldTint = current.tint || null;
  const newTint = newNote.tint || null;

  updateIndicator(targetIndex);

  animateSlide(direction, newHtml, newTint, oldTint, () => {
    currentIndex = targetIndex;
    render();
    focusEditor();
    saveLastActive();
  });
}

// ── HTML escape ───────────────────────────

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escAttr(s) {
  return esc(s).replace(/"/g, '&quot;');
}

// ── LaTeX math ────────────────────────────
// Math is stored as plain "$tex$" / "$$tex$$" text like every other markdown
// construct, so notes stay portable and searchable. A formula the caret is not
// inside renders as one atomic contenteditable=false span carrying its source in
// data-tex (the same trick a.md-link uses for data-url); the caret steps over it
// in a single arrow press and the serializers rebuild the source from that
// attribute. See renderMathRegions() for the fold/unfold rule.

const mathCache = new Map();

// KaTeX HTML for one expression, or null if it doesn't typeset. Rendering is
// memoized because normalizeCurrentLine re-renders the caret's line on every
// keystroke — without this, KaTeX would re-run for every unchanged formula.
//
// output:'html' drops KaTeX's parallel MathML subtree. That matters beyond size:
// the MathML duplicates every symbol as text, which would double the word count
// and create phantom matches for the search highlighter.
function renderMath(tex, displayMode) {
  const key = `${displayMode ? 'B' : 'I'}|${tex}`;
  if (mathCache.has(key)) return mathCache.get(key);
  let html = null;
  try {
    html = katex.renderToString(tex, {
      displayMode,
      throwOnError: true,
      output: 'html',
      strict: false,
    });
  } catch {
    html = null; // invalid or half-typed — caller falls back to plain text
  }
  mathCache.set(key, html);
  return html;
}

// A folded formula: empty on purpose. renderLineFromText runs inside string
// building, but the KaTeX markup is only attached later by hydrateMath() — that
// split is what lets lineNeedsRender compare lines without diffing KaTeX's
// output against the browser's re-serialization of it.
function mathPlaceholder(tex, displayMode) {
  const cls = displayMode ? 'md-math md-math-block' : 'md-math';
  return `<span class="${cls}" data-tex="${escAttr(tex)}" contenteditable="false"></span>`;
}

// The editable form, shown while the caret is inside the formula. The delimiters
// are ordinary text in muted spans (not .md-marker spans) so they stay visible,
// stay editable, and need no special case in the serializers.
function mathSource(tex, displayMode) {
  const d = displayMode ? '$$' : '$';
  return `<span class="md-math-src"><span class="md-math-d">${d}</span>`
    + esc(tex) + `<span class="md-math-d">${d}</span></span>`;
}

// Canonical text for a folded formula. Both serializers route through this so a
// round-trip can never depend on what KaTeX happened to render.
function mathToText(el) {
  const tex = el.getAttribute('data-tex') || '';
  return el.classList.contains('md-math-block') ? `$$${tex}$$` : `$${tex}$`;
}

// Fill in every placeholder left by renderLineFromText. Falls back to the plain
// source text when KaTeX rejects the expression, so invalid math simply reads as
// what was typed instead of showing an error.
function hydrateMath(container) {
  if (!container) return;
  for (const el of container.querySelectorAll('.md-math')) {
    if (el.firstChild) continue;
    const tex = el.getAttribute('data-tex') || '';
    const block = el.classList.contains('md-math-block');
    const html = renderMath(tex, block);
    if (html !== null) {
      el.innerHTML = html;
    } else {
      const d = block ? '$$' : '$';
      el.textContent = d + tex + d;
      el.classList.add('md-math-raw');
    }
  }
}

// ── Cursor offset helpers ─────────────────

// Placed in the DOM to find where the caret lands in the serialized text, then
// removed. A private-use codepoint so it can never collide with note content.
const CARET_SENTINEL = '\uE000';

function getCursorOffset() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return 0;
  const range = sel.getRangeAt(0);
  const marker = document.createTextNode(CARET_SENTINEL);
  range.insertNode(marker);

  const content = htmlToContent();
  const offset = content.indexOf(CARET_SENTINEL);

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

      } else if (child.classList && child.classList.contains('ol-num')) {
        const len = child.textContent.length + 1; // "3." plus the canonical space
        if (outLen + len >= target) {
          rangeInfo = { node: child.parentNode, offset: Array.from(child.parentNode.childNodes).indexOf(child) + 1 };
          return;
        }
        outLen += len;
        lastChar = ' ';

      } else if (child.classList && child.classList.contains('md-marker')) {
        // Markers are atomic (contenteditable=false): a target inside one lands
        // just after it, so the caret never enters the non-editable span.
        const len = child.textContent.length;
        if (outLen + len > target) {
          rangeInfo = { node: child.parentNode, offset: Array.from(child.parentNode.childNodes).indexOf(child) + 1 };
          return;
        }
        outLen += len;
        if (len) lastChar = child.textContent[len - 1];

      } else if (child.classList && child.classList.contains('md-link')) {
        // Atomic like markers, but counts as its full URL in the text layer.
        const url = child.getAttribute('data-url') || '';
        if (outLen + url.length >= target) {
          rangeInfo = { node: child.parentNode, offset: Array.from(child.parentNode.childNodes).indexOf(child) + 1 };
          return;
        }
        outLen += url.length;
        if (url) lastChar = url[url.length - 1];

      } else if (child.classList && child.classList.contains('md-math')) {
        // A folded formula counts as its full "$tex$" source but is atomic, so a
        // target landing inside it resolves to just after the span. Positions
        // strictly inside only ever exist while it is unfolded, and an unfolded
        // formula is plain text handled by the branches above.
        const raw = mathToText(child);
        if (outLen + raw.length >= target) {
          rangeInfo = { node: child.parentNode, offset: Array.from(child.parentNode.childNodes).indexOf(child) + 1 };
          return;
        }
        outLen += raw.length;
        lastChar = '$';

      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isBlock = /^(DIV|P)$/.test(child.nodeName);
        let prefix = '';
        if (child.classList.contains('heading-1')) prefix = '# ';
        else if (child.classList.contains('heading-2')) prefix = '## ';
        else if (child.classList.contains('bullet-1')) prefix = '- ';
        else if (child.classList.contains('bullet-2')) prefix = '  - ';
        else if (child.classList.contains('bullet-3')) prefix = '    - ';
        else if (child.classList.contains('code-open') || child.classList.contains('code-close')) prefix = '```';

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

// On a freshly-focused empty note, contenteditable can drop the first typed
// character directly under #editor (a sibling of the line div) instead of inside
// it. When that happens line/heading/checklist formatting can't see it (block is
// #editor). Detect that stray text node, wrap it in a .line div, drop the leftover
// empty filler line, and keep the caret in place — so the first line behaves like
// any other.
function rescueStrayCaretText() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return;

  const node = sel.anchorNode;
  if (!node || node.nodeType !== Node.TEXT_NODE || node.parentNode !== editor) return;

  const caretOffset = sel.anchorOffset;
  const line = document.createElement('div');
  line.className = 'line';
  editor.insertBefore(line, node);
  line.appendChild(node);

  const isEmptyFiller = (el) =>
    el && el.nodeType === Node.ELEMENT_NODE && /^(DIV|P)$/.test(el.nodeName) &&
    !el.textContent.trim() && el.querySelector('br');
  if (isEmptyFiller(line.nextSibling)) line.nextSibling.remove();
  if (isEmptyFiller(line.previousSibling)) line.previousSibling.remove();

  const range = document.createRange();
  range.setStart(node, Math.min(caretOffset, node.textContent.length));
  range.collapse(true);
  sel.removeAllRanges();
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
}

function getFirstTextNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return node;
  for (const child of node.childNodes) {
    if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('cb')) continue;
    const found = getFirstTextNode(child);
    if (found) return found;
  }
  return null;
}

// Returns the checkbox span if `block` begins with one (i.e. it's a checklist
// line), ignoring leading whitespace / zero-width spacers and <br>. Otherwise null.
function leadingCheckbox(block) {
  for (const child of block.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (/^[​\s]*$/.test(child.textContent)) continue;
      return null; // real text precedes any checkbox
    }
    if (child.nodeName === 'BR') continue;
    if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('cb')) return child;
    return null;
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

// ── Code blocks ───────────────────────────
// A fenced block is N consecutive .line divs that only look like one block. The
// editor's whole model is "one canonical line = one direct child of #editor" —
// caret math, serialization and the slide animation all rely on it — so a
// wrapper element around the block would break more than it bought. The shared
// background, the rounded ends, the header chip and the fade are CSS on the
// individual lines.
//
// The fence lines keep their ``` out of the DOM and in the class, exactly like
// the "# " of a heading: blockPrefix() puts it back on serialization.

const CODE_FENCE_OPEN = /^```(\w*)\s*$/;
const CODE_FENCE_CLOSE = /^```\s*$/;

// Rows kept sharp before the fade, in a window too narrow to read code in.
const CODE_PREVIEW_ROWS = 5;

// Folding a block that would only lose a line or two is pure annoyance, so a
// block has to be meaningfully longer than the preview before it folds at all.
const CODE_FOLD_MIN_ROWS = CODE_PREVIEW_ROWS + 3;

// Below this width a code block cannot show a useful number of columns. Corner
// presets are 24% of the screen, so this folds on 1080p and 1440p but not on a
// 4K display, where that same preset is already ~920px wide.
const codeCompactQuery = window.matchMedia('(max-width: 640px)');
let compactCode = codeCompactQuery.matches;

// The open-fence element of the block holding the caret. That block always
// renders unfolded: blurring text while it is being edited is worse than not
// folding it at all.
let expandedCodeBlock = null;

function isCodeElement(el) {
  return !!el && (el.classList.contains('code-open')
    || el.classList.contains('code-body')
    || el.classList.contains('code-close'));
}

function editorHasCode() {
  return !!editor.querySelector('.code-open, .code-body, .code-close');
}

// The open fence of the block containing `block`, or null when it is not in one.
function openFenceFor(block) {
  if (!isCodeElement(block)) return null;
  if (block.classList.contains('code-open')) return block;
  for (let p = block.previousElementSibling; p; p = p.previousElementSibling) {
    if (p.classList.contains('code-open')) return p;
  }
  return null;
}

// Per-line code context for a whole note's lines; null for lines outside a
// block. Each body line carries the tokenizer state it starts in, which is what
// lets a /* … */ or a ''' … ''' span several lines that are rendered separately.
//
// An unterminated fence runs to the end of the note. That is what makes typing
// ``` and then code work before the closing fence exists.
function scanCodeBlocks(lines) {
  const codes = new Array(lines.length).fill(null);
  let i = 0;
  while (i < lines.length) {
    const open = lines[i].match(CODE_FENCE_OPEN);
    if (!open) { i++; continue; }

    let close = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (CODE_FENCE_CLOSE.test(lines[j])) { close = j; break; }
    }
    const bodyEnd = close === -1 ? lines.length : close;
    const body = lines.slice(i + 1, bodyEnd);
    const word = open[1];
    // A fence with no language still colors, from a conservative guess. The
    // guess never touches the text — only the class, so the note keeps exactly
    // the fence the user typed.
    const lang = normalizeLang(word) || (word ? '' : detectLang(body));
    const shared = { lang, word, rows: body.length, blockStart: i };

    codes[i] = { ...shared, role: 'open', row: -1 };
    let state = CODE_START_STATE;
    for (let k = i + 1; k < bodyEnd; k++) {
      codes[k] = { ...shared, role: 'body', row: k - i - 1, state };
      state = tokenizeCodeLine(lines[k], lang, state).state;
    }
    if (close !== -1) codes[close] = { ...shared, role: 'close', row: body.length };

    i = bodyEnd + 1;
  }
  return codes;
}

// Decide which blocks render folded. Split out from the scan because folding
// depends on the caret, which the string-only path (contentToHtml) cannot see.
function markCodeFolds(codes, blocks = null) {
  for (const ctx of codes) {
    if (!ctx) continue;
    const expanded = blocks ? blocks[ctx.blockStart] === expandedCodeBlock : false;
    ctx.folded = compactCode && !expanded && ctx.rows >= CODE_FOLD_MIN_ROWS;
  }
}

function codeFadeClass(row) {
  if (row < CODE_PREVIEW_ROWS) return '';
  if (row === CODE_PREVIEW_ROWS) return ' code-fade-1';
  if (row === CODE_PREVIEW_ROWS + 1) return ' code-fade-2';
  return ' code-hidden';
}

// One line of a code block → its class and markup. The copy button and the
// "open wider" pill are empty spans that draw themselves from CSS, so neither
// contributes a character to the canonical text.
function renderCodeLine(line, ctx) {
  const langClass = ` code-lang-${ctx.lang || 'none'}`;

  if (ctx.role === 'open') {
    const guessed = (!ctx.word && ctx.lang) ? ' code-guessed' : '';
    return {
      className: `line code-open${langClass}${guessed}`,
      html: `${esc(ctx.word) || '​'}<span class="code-copy" contenteditable="false" title="Copy code"></span>`,
    };
  }

  if (ctx.role === 'close') {
    if (!ctx.folded) return { className: `line code-close${langClass}`, html: '<br>' };
    return {
      className: `line code-close code-peek${langClass}`,
      html: `​<span class="code-peek-pill" contenteditable="false" data-rows="${ctx.rows}"></span>`,
    };
  }

  const { html } = tokenizeCodeLine(line, ctx.lang, ctx.state);
  return {
    className: `line code-body${langClass}${ctx.folded ? codeFadeClass(ctx.row) : ''}`,
    html: html || '<br>',
  };
}

// Re-render every line that is (or has stopped being) part of a code block.
// Blocks are kept consistent as a unit rather than line by line: adding a line
// shifts the fade rows, and deleting a fence turns the lines below back into
// prose. lineNeedsRender still skips whatever did not actually change.
function syncCodeBlocks() {
  const blocks = Array.from(editor.children);
  const lines = blocks.map(blockToText);
  const codes = scanCodeBlocks(lines);
  markCodeFolds(codes, blocks);

  const offset = getCursorOffset();
  let changed = false;
  for (let i = 0; i < blocks.length; i++) {
    if (!codes[i] && !isCodeElement(blocks[i])) continue;
    if (normalizeBlock(blocks[i], null, codes[i])) changed = true;
  }
  if (changed) setCursorOffset(offset);
  return changed;
}

// Expand the block the caret moves into, collapse the one it leaves. Same shape
// as updateMathFold: this is the pure caret-motion path, typing is covered by
// normalizeCurrentLine.
let inCodeFold = false;
function updateCodeFold() {
  if (inCodeFold) return;
  const block = caretBlock();
  if (editorHasCode()) resetCodeScroll(block);
  const open = compactCode ? openFenceFor(block) : null;
  if (open === expandedCodeBlock) return;
  inCodeFold = true;
  try {
    expandedCodeBlock = open;
    if (editorHasCode()) syncCodeBlocks();
  } finally {
    inCodeFold = false;
  }
}

// The scan result for one block, for the key handlers that need to know where in
// a code block the caret is. Null when the note has no code at all.
function codeContextAt(block) {
  const blocks = Array.from(editor.children);
  const index = blocks.indexOf(block);
  if (index === -1) return null;
  const codes = scanCodeBlocks(blocks.map(blockToText));
  return codes[index] ? { ctx: codes[index], codes, blocks, index } : null;
}

function caretToLineStart(line) {
  const sel = window.getSelection();
  const r = document.createRange();
  const first = line.firstChild;
  if (first && first.nodeType === Node.TEXT_NODE) r.setStart(first, first.length);
  else r.setStart(line, 0);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}

function newCodeLine(cls, lang) {
  const el = document.createElement('div');
  el.className = `line ${cls} code-lang-${lang || 'none'}`;
  el.innerHTML = '<br>';
  return el;
}

// How much whitespace the next line of code should start with: whatever this
// line has, plus a step after the token that opens a scope.
function nextIndentFor(text, lang) {
  const lead = (text.match(/^[ \t]*/) || [''])[0];
  const body = text.trim();
  const opens = lang === 'python'
    ? /:$/.test(body)
    : /[{(]$/.test(body) || /\bbegin$/.test(body);
  return lead + (opens ? '  ' : '');
}

// Enter inside a code block. Never falls through to the markdown, checklist or
// timer handling below it — in here Enter only ever makes another line of code.
function handleCodeEnter(block, info) {
  const { ctx, codes } = info;

  // On the closing fence, Enter leaves the block.
  if (ctx.role === 'close') {
    const after = document.createElement('div');
    after.className = 'line';
    after.innerHTML = '<br>';
    block.after(after);
    caretToLineStart(after);
    ensureCursorVisible();
    debouncedSave();
    return;
  }

  // On the opening fence, Enter drops into the block — and closes it first if
  // the fence is still unterminated. That is the whole "```cpp + Enter" gesture.
  if (ctx.role === 'open') {
    const hasClose = codes.some((c) => c && c.blockStart === ctx.blockStart && c.role === 'close');
    const body = newCodeLine('code-body', ctx.lang);
    block.after(body);
    if (!hasClose) body.after(newCodeLine('code-close', ctx.lang));
    caretToLineStart(body);
    syncCodeBlocks();
    ensureCursorVisible();
    debouncedSave();
    return;
  }

  // A body line: split at the caret and carry the indentation forward.
  const sel = window.getSelection();
  const range = sel.getRangeAt(0);
  const after = document.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(block, block.childNodes.length);
  const tail = after.extractContents();

  const line = newCodeLine('code-body', ctx.lang);
  const indent = nextIndentFor(blockToText(block), ctx.lang);
  line.innerHTML = '';
  const lead = document.createTextNode(indent);
  line.appendChild(lead);
  if (tail.textContent.length) line.appendChild(tail);
  block.after(line);

  const r = document.createRange();
  r.setStart(lead, lead.length);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);

  syncCodeBlocks();
  ensureCursorVisible();
  debouncedSave();
}

// Ctrl+Shift+K: the same three lines the "```lang + Enter" gesture produces, for
// when the caret is already where the block belongs. Lands on the header so the
// language can be typed straight away; Enter or Down moves into the body.
function insertCodeBlock() {
  const block = caretBlock();
  if (!block) return;

  const open = newCodeLine('code-open', '');
  open.innerHTML = '​<span class="code-copy" contenteditable="false" title="Copy code"></span>';
  const body = newCodeLine('code-body', '');
  const close = newCodeLine('code-close', '');

  // An empty line becomes the block; a line with text keeps its content and the
  // block goes below it.
  if (!blockToText(block).trim()) block.replaceWith(open);
  else block.after(open);
  open.after(body);
  body.after(close);

  caretToLineStart(open);
  syncCodeBlocks();
  ensureCursorVisible();
  debouncedSave();
}

// Typing the character that closes a scope on an otherwise blank line pulls that
// line back one step, so the brace lands under the line that opened it.
function dedentCodeLine() {
  const block = caretBlock();
  if (!block || !block.classList.contains('code-body')) return;
  const text = blockToText(block);
  if (!/^ {2,}[}\)\]]$/.test(text)) return;
  const offset = getCursorOffset();
  block.textContent = text.slice(2);
  syncCodeBlocks();
  setCursorOffset(Math.max(0, offset - 2));
  debouncedSave();
}

// Tab inside a code block indents by two spaces instead of stepping a bullet.
function handleCodeTab(block, shift) {
  const offset = getCursorOffset();
  const text = blockToText(block);
  if (!shift) {
    document.execCommand('insertText', false, '  ');
    return;
  }
  const strip = text.startsWith('  ') ? 2 : (text.startsWith(' ') ? 1 : 0);
  if (!strip) return;
  block.textContent = text.slice(strip);
  syncCodeBlocks();
  setCursorOffset(Math.max(0, offset - strip));
  debouncedSave();
}

// Typing past the right edge of a code line makes the browser scroll that line
// (each one is its own scroll container, there being no wrapper to scroll). Put
// every line the caret is not on back to column zero, so a block at rest always
// reads as one aligned surface. Lines shorter than the box cannot scroll at all,
// which is why mirroring the offset across the block is not an option.
function resetCodeScroll(active) {
  for (const line of editor.querySelectorAll('.code-body')) {
    if (line !== active && line.scrollLeft) line.scrollLeft = 0;
  }
}

// The canonical text of the block `el` belongs to, without its fences — what the
// copy button puts on the clipboard.
function codeBlockText(openEl) {
  const out = [];
  for (let p = openEl.nextElementSibling; p; p = p.nextElementSibling) {
    if (p.classList.contains('code-close')) break;
    if (!p.classList.contains('code-body')) break;
    out.push(blockToText(p));
  }
  return out.join('\n');
}

// ── Content ↔ HTML serialisation ─────────

// unfoldAt is the caret's offset within `line`, or null when the caret is not on
// this line (a freshly loaded note, the incoming note of a slide, …). A "$…$"
// region spanning [start, end) shows its editable source only while the caret is
// strictly inside it — resting at either delimiter keeps it typeset, so finishing
// the closing "$" folds the formula immediately and one arrow press reopens it.
function renderInlineSpans(line, unfoldAt = null) {
  let i = 0;
  let html = '';
  while (i < line.length) {
    // Escaped dollar: the backslash rides in a hidden marker span so the text
    // round-trips as "\$" while only the "$" shows, and the caret treats the
    // pair as one character (markers are already atomic in setCursorOffset).
    if (line[i] === '\\' && line[i + 1] === '$') {
      html += '<span class="md-esc"><span class="md-marker" contenteditable="false">\\</span>$</span>';
      i += 2; continue;
    }
    // Inline math $…$ — must be tested before strike/bold/italic below, or
    // subscripts and products ($a_1$, $a*b*c$) get eaten by those scanners.
    if (line[i] === '$') {
      const end = line.indexOf('$', i + 1);
      // Pandoc's rule: no space just inside either delimiter, content non-empty.
      // That is what keeps "I paid $5 and $10" plain text — the candidate content
      // "5 and " ends in a space, so it is not math. Use \$ for a literal dollar.
      if (end > i + 1 && line[i + 1] !== ' ' && line[end - 1] !== ' ') {
        const tex = line.slice(i + 1, end);
        const stop = end + 1;
        html += (unfoldAt !== null && unfoldAt > i && unfoldAt < stop)
          ? mathSource(tex, false)
          : mathPlaceholder(tex, false);
        i = stop; continue;
      }
    }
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
        // Empty pair gets a zero-width space between the markers so the caret has
        // an editable position inside the (always-hidden) backticks.
        html += `<code class="md-code"><span class="md-marker" contenteditable="false">\`</span>${inner || '\u200B'}<span class="md-marker" contenteditable="false">\`</span></code>`;
        i = end + 1; continue;
      }
    }
    // Bare URL → compact clickable chip labelled "link" (full URL kept in
    // data-url for storage/serialization; shown in the hover title)
    if ((line[i] === 'h' || line[i] === 'H') && /^https?:\/\//i.test(line.slice(i, i + 8))) {
      const m = line.slice(i).match(/^https?:\/\/[^\s]+/i);
      if (m) {
        const urlAttr = esc(m[0]).replace(/"/g, '&quot;');
        html += `<a class="md-link" data-url="${urlAttr}" title="${urlAttr}" contenteditable="false">link</a>`;
        i += m[0].length; continue;
      }
    }
    // Literal bold and italic tags from database
    const tagMatch = line.slice(i).match(/^(<\/?(?:b|strong|i|em|s|del)>)/i);
    if (tagMatch) {
      html += tagMatch[1];
      i += tagMatch[1].length; continue;
    }
    // Strikethrough ~~ (an empty ~~~~ pair renders with a zwsp landing spot,
    // matching inline code's behavior, so "type markers then fill in" works)
    if (line[i] === '~' && line[i + 1] === '~') {
      const end = line.indexOf('~~', i + 2);
      if (end !== -1 && end >= i + 2) {
        const inner = esc(line.slice(i + 2, end));
        html += `<s><span class="md-marker" contenteditable="false">~~</span>${inner || '​'}<span class="md-marker" contenteditable="false">~~</span></s>`;
        i = end + 2; continue;
      }
    }
    // Bold ** or __ (empty pairs render like code/strike above)
    if ((line[i] === '*' && line[i + 1] === '*') || (line[i] === '_' && line[i + 1] === '_')) {
      const mk = line.slice(i, i + 2);
      const end = line.indexOf(mk, i + 2);
      if (end !== -1 && end >= i + 2) {
        const mkEsc = esc(mk);
        const inner = esc(line.slice(i + 2, end));
        html += `<strong><span class="md-marker" contenteditable="false">${mkEsc}</span>${inner || '​'}<span class="md-marker" contenteditable="false">${mkEsc}</span></strong>`;
        i = end + 2; continue;
      }
    }
    // Italic * or _ (require non-space adjacent to marker)
    if (line[i] === '*' || line[i] === '_') {
      const mk = line[i];
      const end = line.indexOf(mk, i + 1);
      if (end !== -1 && end > i + 1 && line[i + 1] !== ' ' && line[end - 1] !== ' ') {
        const inner = esc(line.slice(i + 1, end));
        html += `<em><span class="md-marker" contenteditable="false">${esc(mk)}</span>${inner}<span class="md-marker" contenteditable="false">${esc(mk)}</span></em>`;
        i = end + 1; continue;
      }
    }
    html += esc(line[i]);
    i++;
  }
  return html;
}

// Render one line of canonical text to its display form. Shared by the full-note
// renderer (contentToHtml) and the live per-line normalizer so a line always looks
// the same whether it was just typed or loaded from the database.
function renderLineFromText(line, unfoldAt = null, code = null) {
  // Inside a code block nothing else applies: no markdown, no math, no timer
  // commands. The text is code and is shown as typed.
  if (code) return renderCodeLine(line, code);

  let out = '';
  const trimmed = line.trim();
  let divClass = 'line';

  const bulletMatch = line.match(/^(\s*)-\s+/);
  const olMatch = line.match(/^(\d{1,3})\.\s+/);
  const blockMathMatch = line.match(/^\$\$(.+)\$\$$/);

  // Caret offset relative to the inline content, once a line prefix is stripped.
  const rel = (prefixLen) => (unfoldAt === null ? null : unfoldAt - prefixLen);

  if (isTimerCommandLine(trimmed)) {
    out = `<span class="timer-command">${esc(line)}</span>`;
  } else if (blockMathMatch) {
    // Display math: a line that is nothing but $$…$$ renders centred, with the
    // larger operators and fraction sizing KaTeX reserves for display mode.
    divClass = 'line mathblock';
    const tex = blockMathMatch[1];
    out = (unfoldAt !== null && unfoldAt > 0 && unfoldAt < line.length)
      ? mathSource(tex, true)
      : mathPlaceholder(tex, true);
  } else if (line.startsWith('# ')) {
    divClass = 'line heading-1';
    out = renderInlineSpans(line.slice(2), rel(2));
  } else if (line.startsWith('## ')) {
    divClass = 'line heading-2';
    out = renderInlineSpans(line.slice(3), rel(3));
  } else if (bulletMatch) {
    const spaces = bulletMatch[1].length;
    let level = 1;
    if (spaces >= 4) level = 3;
    else if (spaces >= 2) level = 2;

    divClass = `line bullet bullet-${level}`;
    const prefix = bulletMatch[0];
    out = renderInlineSpans(line.slice(prefix.length), rel(prefix.length));
  } else if (olMatch) {
    // Numbered list: the "N." renders as an atomic marker span (like checkbox
    // boxes) followed by a zwsp landing spot for the caret.
    divClass = 'line olist';
    out = `<span class="ol-num" contenteditable="false">${olMatch[1]}.</span>​`
      + renderInlineSpans(line.slice(olMatch[0].length), rel(olMatch[0].length));
  } else {
    out = renderInlineSpans(line, unfoldAt);
  }

  if (!out) out = '<br>';
  // Lines that start/end with a formatted element get a zero-width landing spot so
  // the caret can sit outside the element on the same line (otherwise → at the end
  // of a trailing code span jumps to the next line).
  // Folded math is atomic in the same way, so it needs landing spots too —
  // without them the caret cannot rest after a formula that ends the line.
  if (/^<(strong|em|b|i|code|s|del)\b/.test(out) || /^<span class="md-math[" ]/.test(out)) out = '\u200B' + out;
  if (/<\/(strong|em|b|i|code|s|del)>$/.test(out) || /<span class="md-math[" ][^>]*><\/span>$/.test(out)) out += '\u200B';
  return { className: divClass, html: out };
}

function contentToHtml(text) {
  if (!text) return '<div class="line"><br></div>';
  const lines = text.split('\n');
  const codes = scanCodeBlocks(lines);
  markCodeFolds(codes);
  return lines.map((line, i) => {
    const { className, html } = renderLineFromText(line, null, codes[i]);
    return `<div class="${className}">${html}</div>`;
  }).join('');
}

// Notes are stored as canonical text, but rows written by older versions hold raw
// editor HTML. Render either correctly; render() migrates legacy rows on view.
function contentIsLegacyHtml(content) {
  // No trailing quote after "line": legacy rows whose lines all carry extra
  // classes (e.g. <div class="line heading-1">) must match too — missing them
  // was how heading-only notes got HTML-escaped into visible markup.
  return !!content && content.includes('<div class="line');
}

function contentToDisplayHtml(content) {
  return contentIsLegacyHtml(content) ? content : contentToHtml(content);
}

// Rows corrupted by the old save loop hold entity-escaped editor HTML
// ("&lt;div class=&quot;line…"), one escape level deeper per view. Peel escape
// levels until real line markup appears; return the input untouched if it never
// does (it was genuine text after all).
function repairEscapedLegacy(content) {
  let s = content;
  for (let guard = 0; guard < 10 && !contentIsLegacyHtml(s); guard++) {
    if (!/&(amp|lt|gt|quot);/.test(s)) break;
    s = s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
  }
  return contentIsLegacyHtml(s) ? s : content;
}

function htmlToContent() {
  let out = '';

  function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        // preserve \uE000 marker
        out += child.textContent.replace(/\u200B/g, '');
      } else if (child.nodeName === 'BR') {
        out += '\n';
      } else if (child.classList && child.classList.contains('cb')) {
        out += child.classList.contains('checked') ? '[x]' : '[ ]';
      } else if (child.classList && child.classList.contains('ol-num')) {
        out += child.textContent + ' '; // "3." + the canonical space
      } else if (child.classList && child.classList.contains('md-link')) {
        // Link chips display "link" but serialize as their full URL.
        out += child.getAttribute('data-url') || '';
      } else if (child.classList && child.classList.contains('md-math')) {
        // Must come before the generic element case below: that one recurses,
        // and walking KaTeX's glyph spans would write their rendered text to the
        // database instead of the source. Rebuild "$tex$" from data-tex only.
        out += mathToText(child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isBlock = /^(DIV|P)$/.test(child.nodeName);
        let prefix = '';
        if (child.classList.contains('heading-1')) prefix = '# ';
        else if (child.classList.contains('heading-2')) prefix = '## ';
        else if (child.classList.contains('bullet-1')) prefix = '- ';
        else if (child.classList.contains('bullet-2')) prefix = '  - ';
        else if (child.classList.contains('bullet-3')) prefix = '    - ';
        else if (child.classList.contains('code-open') || child.classList.contains('code-close')) prefix = '```';

        if (prefix) out += prefix;

        // Bold/italic rendered from markdown carry their own ** / * markers as text
        // inside (md-marker spans), so walking the children already reproduces them.
        // Emitting the tag too would double up and accumulate nested tags on every
        // round-trip. Only emit a literal tag for a bare element that has no markers
        // (legacy content authored with raw <b>/<strong> tags).
        const isFmt = /^(B|STRONG|I|EM|S|DEL)$/.test(child.nodeName);
        const emitTag = isFmt && !(child.querySelector && child.querySelector('.md-marker'));
        if (emitTag) out += `<${child.nodeName.toLowerCase()}>`;

        walk(child);

        if (emitTag) out += `</${child.nodeName.toLowerCase()}>`;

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

// ── Live inline markdown ─────────────────

// Serialize a single line block back to canonical text (the inverse of
// renderLineFromText): class-based prefixes plus inline content, with checkbox
// spans as [ ]/[x] and marker-span text kept verbatim.
function blockPrefix(block) {
  const cl = block.classList;
  if (cl.contains('heading-1')) return '# ';
  if (cl.contains('heading-2')) return '## ';
  if (cl.contains('bullet-1')) return '- ';
  if (cl.contains('bullet-2')) return '  - ';
  if (cl.contains('bullet-3')) return '    - ';
  if (cl.contains('code-open') || cl.contains('code-close')) return '```';
  return '';
}

function blockToText(block) {
  let prefix = '';
  const cl = block.classList;
  if (cl.contains('heading-1')) prefix = '# ';
  else if (cl.contains('heading-2')) prefix = '## ';
  else if (cl.contains('bullet-1')) prefix = '- ';
  else if (cl.contains('bullet-2')) prefix = '  - ';
  else if (cl.contains('bullet-3')) prefix = '    - ';
  else if (cl.contains('code-open') || cl.contains('code-close')) prefix = '```';

  let s = '';
  (function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        s += child.textContent.replace(/\u200B/g, '');
      } else if (child.nodeName === 'BR') {
        // filler <br> on an empty line — contributes no text
      } else if (child.classList && child.classList.contains('cb')) {
        s += child.classList.contains('checked') ? '[x]' : '[ ]';
      } else if (child.classList && child.classList.contains('ol-num')) {
        s += child.textContent + ' ';
      } else if (child.classList && child.classList.contains('md-link')) {
        s += child.getAttribute('data-url') || '';
      } else if (child.classList && child.classList.contains('md-math')) {
        s += mathToText(child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isFmt = /^(B|STRONG|I|EM|S|DEL)$/.test(child.nodeName);
        const emitTag = isFmt && !(child.querySelector && child.querySelector('.md-marker'));
        if (emitTag) s += `<${child.nodeName.toLowerCase()}>`;
        walk(child);
        if (emitTag) s += `</${child.nodeName.toLowerCase()}>`;
      }
    }
  })(block);
  return prefix + s;
}

// Compare a block's current DOM against its canonical rendering, ignoring
// presentation-only noise: zero-width spacers, &nbsp; encoding differences, and
// the transient caret-in marker-reveal class.
function lineNeedsRender(block, className, html) {
  const canon = (s) => s
    .replace(/\u200B/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/ class="caret-in"/g, '');
  return block.className !== className || lineSignature(block, canon) !== canon(html);
}

// The block's markup with every formula emptied, matching the placeholders that
// renderLineFromText emits. Comparing hydrated KaTeX markup directly would never
// match — the browser re-serializes it differently than katex.renderToString
// produced it — so the line would be torn down and rebuilt on every keystroke.
function lineSignature(block, canon) {
  if (!block.querySelector('.md-math')) return canon(block.innerHTML);
  const clone = block.cloneNode(true);
  for (const el of clone.querySelectorAll('.md-math')) {
    el.innerHTML = '';
    el.classList.remove('md-math-raw');
  }
  return canon(clone.innerHTML);
}

function normalizeBlock(block, unfoldAt = null, code = null) {
  const { className, html } = renderLineFromText(blockToText(block), unfoldAt, code);
  if (!lineNeedsRender(block, className, html)) return false;
  block.className = className;
  block.innerHTML = html;
  hydrateMath(block);
  return true;
}

// The caret's offset within one line's canonical text, or null if the caret is not
// in this block. Tells renderLineFromText which formula, if any, to leave unfolded.
//
// Deliberately read-only, unlike getCursorOffset's sentinel trick: this runs on
// every caret move, and selectionchange is dispatched asynchronously, so a version
// that touched the DOM would keep re-triggering itself. Counts the same units
// blockToText emits, so the two always agree.
function caretOffsetInBlock(block) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const cNode = range.startContainer;
  const cOff = range.startOffset;
  if (cNode !== block && !block.contains(cNode)) return null;

  let len = blockPrefix(block).length;
  let found = null;

  (function walk(node) {
    if (found !== null) return;
    const kids = Array.from(node.childNodes);
    for (let i = 0; i < kids.length; i++) {
      if (found !== null) return;
      // Caret expressed as an index between children of this element.
      if (node === cNode && cOff === i) { found = len; return; }

      const child = kids[i];
      if (child.nodeType === Node.TEXT_NODE && child === cNode) {
        found = len + child.textContent.slice(0, cOff).replace(/​/g, '').length;
        return;
      }
      if (child.nodeType === Node.ELEMENT_NODE && !isAtomicNode(child) && child.contains(cNode)) {
        walk(child);
        continue;
      }
      len += nodeTextLength(child);
    }
    if (found === null && node === cNode && cOff === kids.length) found = len;
  })(block);

  return found;
}

// Nodes the caret can never sit inside: they serialize as a fixed string.
function isAtomicNode(node) {
  return !!(node.classList && (
    node.classList.contains('cb') ||
    node.classList.contains('ol-num') ||
    node.classList.contains('md-link') ||
    node.classList.contains('md-math')
  ));
}

// Canonical text length of one node, counting the same units blockToText emits.
function nodeTextLength(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent.replace(/​/g, '').length;
  }
  if (node.nodeName === 'BR') return 0;
  if (node.classList && node.classList.contains('cb')) return 3;
  if (node.classList && node.classList.contains('ol-num')) return node.textContent.length + 1;
  if (node.classList && node.classList.contains('md-link')) {
    return (node.getAttribute('data-url') || '').length;
  }
  if (node.classList && node.classList.contains('md-math')) return mathToText(node).length;
  if (node.nodeType === Node.ELEMENT_NODE) {
    let n = 0;
    for (const c of node.childNodes) n += nodeTextLength(c);
    return n;
  }
  return 0;
}

// Offset of a line's first character within the whole-note canonical text, so a
// per-line offset can be handed to the editor-wide setCursorOffset.
function blockStartOffset(block) {
  let n = 0;
  for (const b of editor.children) {
    if (b === block) return n;
    n += blockToText(b).length + 1; // + the newline between lines
  }
  return n;
}

// The block under the caret, or null.
function caretBlock() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return null;
  let block = sel.anchorNode;
  if (!block) return null;
  if (block.nodeType === Node.TEXT_NODE) block = block.parentElement;
  if (!block || block === editor || !editor.contains(block)) return null;
  while (block.parentElement && block.parentElement !== editor) {
    block = block.parentElement;
  }
  if (block === editor || block.nodeType !== Node.ELEMENT_NODE) return null;
  return block;
}

// Re-render the line under the caret if its text now parses differently (a marker
// pair was completed or broken, a timer command matched, …), keeping the caret in
// place. Runs on every input but bails on a cheap string compare when idle.
function normalizeCurrentLine() {
  const block = caretBlock();
  if (!block) return;

  // Code lines are rendered as part of their block, not on their own: one
  // keystroke can change the language, the row count, or (by completing a
  // fence) whether the lines below are code at all.
  //
  // The class is what makes this cheap. It is still on the line when a fence is
  // being deleted (it is only rewritten by the re-render below), so leaving a
  // block is caught by the same test as being in one — and a line that is
  // neither pays nothing but a regex.
  if (isCodeElement(block) || CODE_FENCE_OPEN.test(blockToText(block))) {
    syncCodeBlocks();
    if (isCodeElement(caretBlock())) return;
  }

  // Resolve the unfold point before comparing: the DOM holds unfolded source
  // while the caret is inside a formula, so a folded rendering would always look
  // different and would fold the formula out from under the caret.
  const unfoldAt = caretOffsetInBlock(block);
  const { className, html } = renderLineFromText(blockToText(block), unfoldAt);
  if (!lineNeedsRender(block, className, html)) return;

  const offset = getCursorOffset();
  block.className = className;
  block.innerHTML = html;
  hydrateMath(block);
  setCursorOffset(offset);

  // A caret that landed just past an empty formatted pair (a fresh ``, ****,
  // or ~~~~) belongs inside it — that's where the user is about to type.
  const sel2 = window.getSelection();
  if (sel2.rangeCount) {
    const r2 = sel2.getRangeAt(0);
    let prevEl = null;
    if (r2.startContainer.nodeType === Node.TEXT_NODE) {
      if (r2.startContainer.textContent.slice(0, r2.startOffset).replace(/​/g, '') === '') {
        prevEl = r2.startContainer.previousSibling;
      }
    } else if (r2.startOffset > 0) {
      prevEl = r2.startContainer.childNodes[r2.startOffset - 1];
    }
    if (prevEl && prevEl.nodeType === Node.ELEMENT_NODE && prevEl.matches
        && prevEl.matches(FMT_SELECTOR) && fmtVisibleText(prevEl) === '') {
      // End position (after the inner zwsp): typing at offset 0 — before the
      // zwsp, adjacent to a display:none marker — makes Chromium insert the
      // character outside the element.
      const p = contentEndPosition(prevEl);
      setCaretAt(p.node, p.offset);
    }
  }
}

// Normalize every line (multi-line paste lands formatted immediately).
function normalizeAllLines() {
  const offset = getCursorOffset();
  const blocks = Array.from(editor.children);
  const codes = scanCodeBlocks(blocks.map(blockToText));
  markCodeFolds(codes, blocks);
  let changed = false;
  for (let i = 0; i < blocks.length; i++) {
    if (normalizeBlock(blocks[i], null, codes[i])) changed = true;
  }
  if (changed) setCursorOffset(offset);
}

// Reveal ** / * markers only while the caret sits inside the bold/italic element.
// Inline code markers are never revealed (the backticks stay hidden).
let caretFmtEl = null;
function updateCaretFormatReveal() {
  const sel = window.getSelection();
  let fmt = null;
  if (sel.rangeCount && sel.isCollapsed) {
    let n = sel.anchorNode;
    if (n && n.nodeType === Node.TEXT_NODE) n = n.parentElement;
    if (n && n !== editor && editor.contains(n)) {
      fmt = n.closest('strong, b, em, i, s, del');
      if (fmt && !editor.contains(fmt)) fmt = null;
    }
  }
  if (fmt === caretFmtEl) return;
  if (caretFmtEl) caretFmtEl.classList.remove('caret-in');
  if (fmt) fmt.classList.add('caret-in');
  caretFmtEl = fmt;
}

// ── Caret & formatting boundaries ────────
// Hidden markers (contenteditable=false, display:none) and zero-width landing
// spots create caret positions that look identical on screen. Chromium's native
// caret movement steps through them one node at a time (invisible "dead"
// keypresses — CDP-verified) and native backspace can swallow a hidden marker
// span whole. The code below makes arrows and backspace treat a formatted span
// as one coherent region: one Left enters it at the end of its content, one
// Right leaves it entirely, and backspace never eats a marker.

const FMT_SELECTOR = 'strong, b, em, i, s, del, code.md-code';
let lastCaretPos = null;

function setCaretAt(node, offset) {
  const sel = window.getSelection();
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function textNodeAfter(parent, refNode) {
  const nxt = refNode ? refNode.nextSibling : parent.firstChild;
  if (!nxt || nxt.nodeType !== Node.TEXT_NODE) {
    const t = document.createTextNode('\u200B');
    parent.insertBefore(t, refNode ? refNode.nextSibling : parent.firstChild);
    return t;
  }
  return nxt;
}

function textNodeBefore(parent, refNode) {
  const prev = refNode ? refNode.previousSibling : parent.lastChild;
  if (!prev || prev.nodeType !== Node.TEXT_NODE) {
    const t = document.createTextNode('\u200B');
    parent.insertBefore(t, refNode);
    return t;
  }
  return prev;
}

// Visible text of a formatted element: everything except marker spans and zwsp.
function fmtVisibleText(fmt) {
  let txt = '';
  (function walk(node) {
    for (const c of node.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) txt += c.textContent;
      else if (c.nodeType === Node.ELEMENT_NODE && !(c.classList && c.classList.contains('md-marker'))) walk(c);
    }
  })(fmt);
  return txt.replace(/\u200B/g, '');
}

function fmtMarkers(fmt) {
  return fmt.querySelectorAll(':scope > .md-marker');
}

// Editable position at the end of the content area (just before the closing marker).
function contentEndPosition(fmt) {
  const markers = fmtMarkers(fmt);
  const closing = markers.length ? markers[markers.length - 1] : null;
  const t = textNodeBefore(fmt, closing);
  return { node: t, offset: t.textContent.length };
}

// Editable position at the start of the content area (just after the opening marker).
function contentStartPosition(fmt) {
  const markers = fmtMarkers(fmt);
  const opening = markers.length ? markers[0] : null;
  const t = textNodeAfter(fmt, opening);
  return { node: t, offset: 0 };
}

// Land the caret outside the element, past any invisible zwsp run, so the next
// keypress acts on real content instead of stepping through invisible characters.
function placeCaretOutsideAfter(fmt) {
  let node = fmt.nextSibling;
  if (!node || node.nodeType !== Node.TEXT_NODE) {
    node = document.createTextNode('\u200B');
    fmt.parentNode.insertBefore(node, fmt.nextSibling);
  }
  let off = 0;
  while (off < node.textContent.length && node.textContent[off] === '\u200B') off++;
  setCaretAt(node, off);
}

function placeCaretOutsideBefore(fmt) {
  let node = fmt.previousSibling;
  if (!node || node.nodeType !== Node.TEXT_NODE) {
    node = document.createTextNode('\u200B');
    fmt.parentNode.insertBefore(node, fmt);
  }
  let off = node.textContent.length;
  while (off > 0 && node.textContent[off - 1] === '\u200B') off--;
  setCaretAt(node, off);
}

function onlyInvisibleOrMarkers(frag) {
  let ok = true;
  (function walk(node) {
    for (const c of node.childNodes) {
      if (!ok) return;
      if (c.nodeType === Node.TEXT_NODE) {
        if (c.textContent.replace(/\u200B/g, '') !== '') ok = false;
      } else if (c.nodeType === Node.ELEMENT_NODE) {
        if (!(c.classList && c.classList.contains('md-marker'))) ok = false;
      }
    }
  })(frag);
  return ok;
}

// True when only markers/zwsp separate the caret from the element edge on `dir`'s
// side — i.e. the caret sits at the boundary of the visible content.
function caretAtFmtEdge(fmt, container, offset, dir) {
  const range = document.createRange();
  try {
    if (dir > 0) {
      range.setStart(container, offset);
      range.setEnd(fmt, fmt.childNodes.length);
    } else {
      range.setStart(fmt, 0);
      range.setEnd(container, offset);
    }
  } catch {
    return false;
  }
  return onlyInvisibleOrMarkers(range.cloneContents());
}

// From a caret outside any formatted element, find a formatted sibling in `dir`
// separated only by invisible text — the target for boundary-crossing keys.
function scanForFmt(container, offset, dir) {
  let sib;
  if (container.nodeType === Node.TEXT_NODE) {
    const txt = container.textContent;
    const side = dir < 0 ? txt.slice(0, offset) : txt.slice(offset);
    if (side.replace(/\u200B/g, '') !== '') return null;
    sib = dir < 0 ? container.previousSibling : container.nextSibling;
  } else if (container.nodeType === Node.ELEMENT_NODE) {
    sib = dir < 0
      ? (offset > 0 ? container.childNodes[offset - 1] : null)
      : (offset < container.childNodes.length ? container.childNodes[offset] : null);
  } else {
    return null;
  }
  while (sib) {
    if (sib.nodeType === Node.TEXT_NODE) {
      if (sib.textContent.replace(/\u200B/g, '') !== '') return null;
    } else if (sib.nodeType === Node.ELEMENT_NODE) {
      if (sib.matches && sib.matches(FMT_SELECTOR)) return sib;
      return null;
    }
    sib = dir < 0 ? sib.previousSibling : sib.nextSibling;
  }
  return null;
}

// Remove a formatted element entirely (markers included), keeping the caret sane.
function dissolveFmt(el) {
  const sel = window.getSelection();
  const parent = el.parentNode;
  if (!parent) return;
  const hadCaret = sel.rangeCount && el.contains(sel.anchorNode);
  const idx = Array.prototype.indexOf.call(parent.childNodes, el);
  if (el === caretFmtEl) caretFmtEl = null;
  el.remove();
  if (hadCaret) {
    const range = document.createRange();
    range.setStart(parent, Math.min(idx, parent.childNodes.length));
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  }
  parent.normalize();
}

// Replace a formatted element with its plain visible text (backspace at the
// content start "deletes the formatting").
function unwrapFmt(fmt) {
  const text = fmtVisibleText(fmt);
  const parent = fmt.parentNode;
  if (!parent) return;
  const tn = document.createTextNode(text || '\u200B');
  if (fmt === caretFmtEl) caretFmtEl = null;
  parent.replaceChild(tn, fmt);
  setCaretAt(tn, 0);
  parent.normalize();
}

// Delete the last visible character inside the element; dissolve it if that
// empties the content. Used when backspace fires just outside / in the right
// dead zone, where native deletion would eat the hidden closing marker instead.
function deleteLastVisibleChar(fmt) {
  const walker = document.createTreeWalker(fmt, NodeFilter.SHOW_TEXT, {
    acceptNode: (t) => (t.parentElement && t.parentElement.closest('.md-marker'))
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT
  });
  let last = null;
  let n;
  while ((n = walker.nextNode())) {
    if (n.textContent.replace(/\u200B/g, '') !== '') last = n;
  }
  if (!last) {
    dissolveFmt(fmt);
    return;
  }
  const txt = last.textContent;
  let i = txt.length - 1;
  while (i >= 0 && txt[i] === '\u200B') i--;
  last.textContent = txt.slice(0, i) + txt.slice(i + 1);
  if (fmtVisibleText(fmt) === '') dissolveFmt(fmt);
}

// Click landings inside the invisible dead zones (before the opening / after the
// closing marker) get snapped to a real position. Arrow keys are intercepted in
// keydown before they ever land here.
function fixCaretDeadZone() {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return;
  const n = sel.anchorNode;
  if (!n) return;
  const el = n.nodeType === Node.TEXT_NODE ? n.parentElement : n;
  if (!el || !editor.contains(el)) return;
  const fmt = el.closest ? el.closest(FMT_SELECTOR) : null;
  if (!fmt || !editor.contains(fmt)) return;

  const r = sel.getRangeAt(0);
  const pastEnd = caretAtFmtEdge(fmt, r.startContainer, r.startOffset, 1);
  const beforeStart = caretAtFmtEdge(fmt, r.startContainer, r.startOffset, -1);
  // Both true → element is empty (that's fine, e.g. a fresh `` pair); both false
  // → caret is inside real content. Neither is a dead zone.
  if (pastEnd === beforeStart) return;
  // A caret at the edge of a non-empty text node is a legitimate content
  // position, not a dead zone next to a hidden span.
  const cont = r.startContainer;
  if (cont.nodeType === Node.TEXT_NODE && cont.textContent.replace(/\u200B/g, '') !== '') return;

  let movingLeft = false;
  if (lastCaretPos && lastCaretPos.node && lastCaretPos.node.isConnected) {
    try {
      const cur = document.createRange();
      cur.setStart(r.startContainer, r.startOffset);
      cur.collapse(true);
      movingLeft = cur.comparePoint(lastCaretPos.node, lastCaretPos.offset) === 1;
    } catch { /* different roots — treat as rightward */ }
  }

  if (pastEnd) {
    if (movingLeft) {
      const p = contentEndPosition(fmt);
      setCaretAt(p.node, p.offset);
    } else {
      placeCaretOutsideAfter(fmt);
    }
  } else {
    if (movingLeft) {
      placeCaretOutsideBefore(fmt);
    } else {
      const p = contentStartPosition(fmt);
      setCaretAt(p.node, p.offset);
    }
  }
}

// When the caret lands right after a formatted span but before its invisible
// landing zwsp, nudge it past the run — otherwise the next → is a dead keypress.
// Only applies directly after a formatted sibling so ordinary line starts (where
// stripped zwsp may linger in merged text) keep their leftmost position reachable.
function skipZwspForward() {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return;
  const n = sel.anchorNode;
  if (!n || n.nodeType !== Node.TEXT_NODE || !editor.contains(n)) return;
  const off = sel.anchorOffset;
  const txt = n.textContent;
  if (off >= txt.length || txt[off] !== '\u200B') return;
  if (txt.slice(0, off).replace(/\u200B/g, '') !== '') return;
  const prev = n.previousSibling;
  if (!prev || prev.nodeType !== Node.ELEMENT_NODE || !prev.matches || !prev.matches(FMT_SELECTOR)) return;
  let o = off;
  while (o < txt.length && txt[o] === '\u200B') o++;
  setCaretAt(n, o);
}

function handleSelectionChange() {
  fixCaretDeadZone();
  skipZwspForward();
  updateCaretFormatReveal();
  updateMathFold();
  updateCodeFold();
  const sel = window.getSelection();
  if (sel.rangeCount && sel.isCollapsed && editor.contains(sel.anchorNode)) {
    lastCaretPos = { node: sel.anchorNode, offset: sel.anchorOffset };
  }
}

// Fold and unfold formulas as the caret moves. Typing is already covered by
// normalizeCurrentLine on input; this is what handles pure caret motion — arrowing
// into a formula must open it, and arrowing out or leaving the line must close it.
let lastMathBlock = null;
let inMathFold = false;
function updateMathFold() {
  // getCursorOffset and normalizeBlock both mutate the DOM, which fires
  // selectionchange again — without this guard the first arrow press recurses.
  if (inMathFold) return;

  const block = caretBlock();
  if (block === lastMathBlock && !blockHasMath(block)) return;

  inMathFold = true;
  try {
    foldOtherMathBlock(block);
    if (block && blockHasMath(block)) normalizeCurrentLine();
    // Runs after folding: arrowing past a display formula's closing "$$" folds it
    // and leaves the caret on that line, which is exactly the position to bounce.
    if (redirectCaretOffMathBlock()) debouncedSave();
  } finally {
    lastMathBlock = caretBlock();
    inMathFold = false;
  }
}

// A display-math line is atomic. The only caret position it offers is inside the
// formula source while it is being edited — the rest of the line is the formula
// itself plus its padding, and text typed there would run into the "$$" and break
// the line back apart into inline math with stray delimiters. Bounce the caret to
// a neighbouring line instead, which is also what makes arrowing out of a display
// formula land on the next line ready to keep writing.
function redirectCaretOffMathBlock() {
  const block = caretBlock();
  if (!block || !block.classList.contains('mathblock')) return false;

  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return false;
  const n = sel.anchorNode;
  const el = n && n.nodeType === Node.TEXT_NODE ? n.parentElement : n;
  if (el && el.closest && el.closest('.md-math-src')) return false; // editing it

  const forward = caretMovingForward();
  const target = landingLineFor(block, forward);
  const base = blockStartOffset(target);
  setCursorOffset(forward ? base : base + blockToText(target).length);
  return true;
}

// True when the caret is travelling down/right. Compares the previous caret
// position against the current one — the same lastCaretPos signal, and the same
// comparePoint test, that fixCaretDeadZone uses to infer direction of travel.
// Comparing against the line instead would misread the common case of editing a
// formula and then arrowing out of it, where both positions are on that line.
function caretMovingForward() {
  const sel = window.getSelection();
  if (!sel.rangeCount) return true;
  if (!lastCaretPos || !lastCaretPos.node || !lastCaretPos.node.isConnected) return true;
  try {
    // 1 means the previous position is after the caret, i.e. moving backwards.
    return sel.getRangeAt(0).comparePoint(lastCaretPos.node, lastCaretPos.offset) !== 1;
  } catch {
    return true; // different roots — treat as moving forward
  }
}

// The ordinary line to put the caret on, creating one if the note has none there
// (a display formula at the very end, or two of them back to back).
function landingLineFor(block, forward) {
  const neighbour = forward ? block.nextElementSibling : block.previousElementSibling;
  if (neighbour && !neighbour.classList.contains('mathblock')) return neighbour;
  const line = document.createElement('div');
  line.className = 'line';
  line.appendChild(document.createElement('br'));
  editor.insertBefore(line, forward ? block.nextSibling : block);
  return line;
}

// Re-fold the last line that had a formula open, unless it is the one being moved
// to. Its subtree is not where the caret is going, so rewriting it cannot disturb
// the selection.
function foldOtherMathBlock(block) {
  const prev = lastMathBlock;
  if (!prev || prev === block) return;
  if (!prev.isConnected || !editor.contains(prev)) return;
  if (!blockHasMath(prev)) return;
  normalizeBlock(prev);
}

// Cheap gate so lines without math never pay for any of the above.
function blockHasMath(block) {
  if (!block) return false;
  if (block.querySelector('.md-math, .md-math-src')) return true;
  return block.textContent.includes('$');
}

// Where each folded formula sits in the line's canonical text.
function mathRegions(block) {
  const out = [];
  let n = blockPrefix(block).length;
  (function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && child.classList.contains('md-math')) {
        const len = mathToText(child).length;
        out.push({ start: n, end: n + len, el: child });
        n += len;
      } else if (child.nodeType === Node.ELEMENT_NODE && !isAtomicNode(child)) {
        walk(child);
      } else {
        n += nodeTextLength(child);
      }
    }
  })(block);
  return out;
}

// Re-render the line with the formula containing `inside` unfolded, and put the
// caret there. Shared by the arrow keys and the click handler.
function openMathAt(block, inside) {
  // Fold whatever was open on another line first. Clicking a formula does not
  // move the caret — it is contenteditable=false — so no selectionchange fires
  // and updateMathFold never gets a chance to close the line being left. Without
  // this, going straight from one formula to another leaves the first one open.
  foldOtherMathBlock(block);

  const start = blockStartOffset(block);
  const { className, html } = renderLineFromText(blockToText(block), inside);
  block.className = className;
  block.innerHTML = html;
  hydrateMath(block);
  setCursorOffset(start + inside);
  lastMathBlock = block;
}

// A folded formula has no caret positions inside it — setCursorOffset resolves
// anything within one to just after it, and Chromium steps over the whole atom in
// a single press. So arrowing into a formula has to be handled explicitly: one ←
// from its right edge opens it at the end of its source, one → from its left edge
// opens it at the start. Mirrors how the arrow keys enter a bold span.
function handleMathArrow(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return false;
  if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return false;

  const block = caretBlock();
  if (!block || !block.querySelector('.md-math')) return false;
  const off = caretOffsetInBlock(block);
  if (off === null) return false;

  const left = e.key === 'ArrowLeft';
  const region = mathRegions(block).find((r) => (left ? off === r.end : off === r.start));
  if (!region) return false;

  e.preventDefault();
  openMathAt(block, left ? region.end - 1 : region.start + 1);
  return true;
}

// Deleting the visible content of a bold/italic/code span leaves an empty shell
// whose hidden markers the selection never covered — dissolve it so `**` / `` ` ``
// don't survive a highlight-and-delete. Runs only on deletion inputs so a freshly
// typed empty pair (waiting for the user to arrow in) is left alone.
function cleanupEmptyFormats() {
  for (const el of Array.from(editor.querySelectorAll(FMT_SELECTOR))) {
    if (!el.isConnected) continue;
    if (fmtVisibleText(el) !== '') continue;
    dissolveFmt(el);
  }
}

// ── Checkbox handling ────────────────────

function createCheckboxSpan(checked) {
  const span = document.createElement('span');
  span.className = checked ? 'cb checked' : 'cb';
  span.contentEditable = 'false';
  return span;
}

function createOlNumSpan(n) {
  const span = document.createElement('span');
  span.className = 'ol-num';
  span.contentEditable = 'false';
  span.textContent = `${n}.`;
  return span;
}

function handleCheckboxTyping() {
  let replaced = true;
  let lastAfterNode = null;

  while (replaced) {
    replaced = false;
    // Skip rendered formulas: their text nodes are KaTeX's glyphs, and turning a
    // bracket pair inside one into a checkbox would corrupt the markup.
    const walker = document.createTreeWalker(
      editor,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (n) => (n.parentElement && n.parentElement.closest('.md-math'))
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
      }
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
  // Canonical storage format is text (same as navigation saves) — never raw
  // editor HTML, so transient DOM state (caret-reveal classes, browser quirks)
  // can't leak into the database.
  const content = htmlToContent();
  note.content = content;
  notesApi.updateContent(note.id, content);
}

function debouncedSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveCurrentNote, 300);
}

// Persist immediately, cancelling any pending debounce. Used when the window is
// about to hide or the app is closing so the last keystrokes aren't lost.
function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  saveCurrentNote();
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

  const note = notes[currentIndex];

  // Titled notes require a second click to confirm — they're harder to lose.
  if (note.title && pendingDeleteId !== note.id) {
    pendingDeleteId = note.id;
    clearTimeout(pendingDeleteTimer);
    pendingDeleteTimer = setTimeout(() => { pendingDeleteId = null; }, 3000);
    showToast(`"${note.title}" is titled — click delete again to confirm`);
    return;
  }

  clearTimeout(pendingDeleteTimer);
  pendingDeleteId = null;

  clearTimeout(saveTimer);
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
  if (animating) {
    pendingNavDirection = direction; // queue; processed when the current slide ends
    return;
  }
  const target = currentIndex + direction;
  if (target < 0 || target >= notes.length) return;

  clearTimeout(saveTimer);

  const current = notes[currentIndex];
  const content = htmlToContent();

  let newIndex;
  if (content.trim() === '' && currentNoteEmptyOnArrival && notes.length > 1 && !current.title) {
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
  const newHtml = contentToDisplayHtml(newNote.content);
  const oldTint = current.tint || null;
  const newTint = newNote.tint || null;

  updateIndicator(newIndex);

  animateSlide(direction, newHtml, newTint, oldTint, () => {
    currentIndex = newIndex;
    render();
    focusEditor();
    saveLastActive();
    if (pendingNavDirection) {
      const d = pendingNavDirection;
      pendingNavDirection = 0;
      navigate(d);
    }
  });
}

// Reveal #app when the window is summoned. The window is pre-hidden (.app-hidden,
// opacity 0) while parked off-screen — see the window blur handler — so removing
// the class here fades it up from nothing. Crucially #app is ALREADY transparent
// at the moment it's moved on-screen, so its content never flashes first.
function revealApp() {
  if (appEl) appEl.classList.remove('app-hidden');
}

function animateSlide(direction, newHtml, newTint, oldTint, onComplete) {
  animating = true;

  // Pin the outgoing note to its own tint via an inline colour so switching the
  // body tint (below) doesn't snap it to the new colour mid-slide.
  editor.style.backgroundColor = oldTint ? `var(--tint-${oldTint})` : 'var(--bg)';
  // Apply the incoming note's tint up front: the footer cross-fades to it and
  // the incoming editor slides in already wearing the right colour.
  applyTint(newTint);

  const incoming = document.createElement('div');
  incoming.className = 'editor-incoming';
  incoming.innerHTML = newHtml;
  hydrateMath(incoming);

  const enterFrom = direction === 1 ? '100%' : '-100%';
  const exitTo = direction === 1 ? '-100%' : '100%';

  incoming.style.transform = `translateX(${enterFrom})`;
  incoming.style.opacity = '0.4';
  editorViewport.appendChild(incoming);

  // Force reflow so the initial transform/opacity apply before the transition starts
  incoming.offsetHeight;

  editor.classList.add('sliding');
  editor.style.transform = `translateX(${exitTo})`;
  editor.style.opacity = '0.4';
  incoming.style.transform = 'translateX(0)';
  incoming.style.opacity = '1';

  let done = false;
  function cleanup() {
    if (done) return;
    done = true;
    editor.classList.remove('sliding');
    editor.style.transform = '';
    editor.style.opacity = '';
    // Release the pinned tint. The body already carries the new tint, so suppress
    // the editor's background transition for one frame to snap (not fade) it to
    // match the incoming note exactly as we hand off.
    editor.style.transition = 'none';
    editor.style.backgroundColor = '';
    editor.offsetHeight; // reflow to commit the change before restoring transition
    editor.style.transition = '';
    incoming.remove();
    animating = false;
    onComplete();
  }

  // transform + opacity finish together; first transitionend wins (once)
  incoming.addEventListener('transitionend', cleanup, { once: true });
  setTimeout(cleanup, 360);
}

// ── Toast ────────────────────────────────

// `action` accepts a single {text, onClick, duration?} or an array of them
// (e.g. the ✓/✕ repeat choice on timer completion).
function showToast(message, action = null, extraClass = null, duration = null) {
  clearTimeout(toastTimer);
  toastEl.innerHTML = '';
  toastEl.className = '';
  toastEl.appendChild(document.createTextNode(message));
  const actions = Array.isArray(action) ? action : (action ? [action] : []);
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.textContent = a.text;
    if (a.className) btn.classList.add(a.className);
    btn.onclick = () => {
      toastEl.classList.remove('visible');
      if (a.onClick) a.onClick();
    };
    toastEl.appendChild(btn);
  }
  if (extraClass) toastEl.classList.add(extraClass);
  toastEl.classList.add('visible');
  const ms = duration || (actions.length && actions[0].duration ? actions[0].duration : 2000);
  toastTimer = setTimeout(() => { toastEl.className = ''; }, ms);
}

// ── Release notes ────────────────────────
// The notes ship inside the build that introduces them, so a build always knows
// about every version up to its own — being several versions behind just means
// several sections. Nothing is fetched; changelog.json is inlined by esbuild.

const RELEASE_NOTES_MAX_VERSIONS = 5;

// Numeric semver compare so 0.3.10 sorts above 0.3.9 (a string compare doesn't).
function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff < 0 ? -1 : 1;
  }
  return 0;
}

// Every documented version in (previous, current], newest first.
function releaseNotesBetween(previous, current) {
  return Object.keys(changelog)
    .filter((v) => compareVersions(v, previous) > 0 && compareVersions(v, current) <= 0)
    .sort((a, b) => compareVersions(b, a));
}

function renderReleaseNotes(versions) {
  releaseNotesBody.innerHTML = '';
  const shown = versions.slice(0, RELEASE_NOTES_MAX_VERSIONS);

  for (const version of shown) {
    const entry = changelog[version] || {};
    const section = document.createElement('div');
    section.className = 'rn-version';

    const title = document.createElement('div');
    title.className = 'rn-version-title';
    title.textContent = `v${version}`;
    if (entry.date) {
      const date = document.createElement('span');
      date.className = 'rn-version-date';
      date.textContent = entry.date;
      title.appendChild(date);
    }
    section.appendChild(title);

    for (const [label, items] of [['New', entry.added], ['Fixed', entry.fixed]]) {
      if (!Array.isArray(items) || !items.length) continue;
      const group = document.createElement('div');
      group.className = 'rn-group';
      const groupLabel = document.createElement('div');
      groupLabel.className = 'rn-group-label';
      groupLabel.textContent = label;
      group.appendChild(groupLabel);
      for (const item of items) {
        const row = document.createElement('div');
        row.className = 'rn-item';
        row.appendChild(document.createElement('span')).textContent = item;
        group.appendChild(row);
      }
      section.appendChild(group);
    }

    releaseNotesBody.appendChild(section);
  }

  const hidden = versions.length - shown.length;
  if (hidden > 0) {
    const earlier = document.createElement('div');
    earlier.className = 'rn-earlier';
    earlier.textContent = `…plus ${hidden} earlier update${hidden === 1 ? '' : 's'}`;
    releaseNotesBody.appendChild(earlier);
  }
}

function openReleaseNotes(versions) {
  releaseNotesOpen = true;
  renderReleaseNotes(versions);
  releaseNotesOverlay.classList.add('visible');
  // Take the caret out of the note so keystrokes can't leak into it while an
  // overlay the user didn't ask for is up.
  releaseNotesDismiss.focus();
}

function closeReleaseNotes() {
  releaseNotesOpen = false;
  releaseNotesOverlay.classList.remove('visible');
  focusEditor();
}

// Fires on launch, or on the next summon if the window wasn't visible yet.
// Skipped once the user starts typing — they'll get it next time around.
function maybeShowReleaseNotes() {
  if (!pendingReleaseNotes || releaseNotesOpen) return;
  if (hasTypedThisSession) return;
  if (searchOpen || settingsOpen || cheatsheetOpen) return;
  if (document.hidden) return;
  const { versions, version } = pendingReleaseNotes;
  pendingReleaseNotes = null;
  // Recorded here rather than at check time: notes the user never actually saw
  // (because they were typing) have to survive until a session that shows them.
  settingsApi.set('last_seen_version', version);
  openReleaseNotes(versions);
}

async function checkReleaseNotes() {
  const [version, lastSeen] = await Promise.all([
    window.aside.app.getVersion(),
    settingsApi.get('last_seen_version'),
  ]);
  if (typeof version !== 'string') return;

  // No stored version means either a fresh install or an upgrade from before
  // this feature existed. Neither deserves a changelog — record and stay quiet.
  if (!lastSeen) {
    settingsApi.set('last_seen_version', version);
    return;
  }
  if (compareVersions(lastSeen, version) >= 0) return;

  const versions = releaseNotesBetween(lastSeen, version);
  if (!versions.length) {
    // Version bumped with nothing worth announcing — catch up silently.
    settingsApi.set('last_seen_version', version);
    return;
  }
  pendingReleaseNotes = { versions, version };
  maybeShowReleaseNotes();
}

// ── Update download progress ─────────────

function setUpdateProgress(percent) {
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  updateBar.classList.add('visible');
  updateBarFill.style.width = pct + '%';
}

function hideUpdateProgress() {
  clearTimeout(updateBarResetTimer);
  updateBar.classList.remove('visible');
  // Reset the fill only after the fade-out, so it never snaps back on screen.
  updateBarResetTimer = setTimeout(() => { updateBarFill.style.width = '0'; }, 300);
}

// ── Pomodoro Timer ───────────────────────

function playTimerRing() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const now = ctx.currentTime;
  function tone(time, freq) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 1.2);
    osc.start(time);
    osc.stop(time + 1.2);
  }
  tone(now, 880);
  tone(now + 0.2, 1108.73);
  setTimeout(() => ctx.close(), 2500);
}

// Summons the window if hidden — a finished timer always surfaces the app so
// the toast (with its repeat/restart actions) is actually seen.
function pulseBorder() {
  window.aside.window.show();
  const el = document.getElementById('app');
  el.classList.remove('timer-pulse');
  void el.offsetWidth; // force reflow
  el.classList.add('timer-pulse');
  setTimeout(() => el.classList.remove('timer-pulse'), 1500);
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

// A line is a recognized timer command when it's a control word or matches a
// configured timer. Drives both the green live styling and the Enter handler.
function isTimerCommandLine(trimmed) {
  if (trimmed === 'timer stop' || trimmed === 'timer pause' || trimmed === 'timer resume') return true;
  const m = trimmed.match(/^timer ([a-z0-9]+)$/);
  return !!m && timers.some((t) => t.cmd === m[1]);
}

// Merge stored timer config with the defaults: built-ins always exist (durations
// user-adjustable), stored customs are validated and appended.
function normalizeTimers(stored) {
  const out = DEFAULT_TIMERS.map((d) => ({ ...d }));
  if (!Array.isArray(stored)) return out;
  for (const t of stored) {
    if (!t || typeof t.cmd !== 'string') continue;
    const cmd = t.cmd.toLowerCase();
    const mins = Math.min(600, Math.max(1, parseInt(t.minutes, 10) || 0));
    const brk = t.breakMinutes != null
      ? Math.min(120, Math.max(0, parseInt(t.breakMinutes, 10) || 0))
      : null;
    const def = out.find((d) => d.cmd === cmd);
    if (def) {
      if (mins) def.minutes = mins;
      if (brk != null) def.breakMinutes = brk;
    } else if (/^[a-z0-9]+$/.test(cmd) && !TIMER_RESERVED_WORDS.includes(cmd) && mins) {
      out.push({ cmd, minutes: mins, breakMinutes: brk ?? 0 });
    }
  }
  return out;
}

function saveTimers() {
  settingsApi.set('timers', timers);
}

function makeTimerMinsInput(t, key, suffix) {
  const isBreak = suffix === 'break';
  const wrap = document.createElement('span');
  wrap.className = 'timer-mins';
  const input = document.createElement('input');
  input.type = 'number';
  input.min = isBreak ? '0' : '1';
  input.max = isBreak ? '120' : '600';
  input.value = t[key];
  input.title = isBreak ? 'Break length (minutes) — 0 for no break' : 'Duration (minutes)';
  const applyZeroDim = () => wrap.classList.toggle('zero', isBreak && !t[key]);
  applyZeroDim();
  input.addEventListener('change', () => {
    const raw = parseInt(input.value, 10);
    const v = isNaN(raw)
      ? t[key]
      : Math.min(isBreak ? 120 : 600, Math.max(isBreak ? 0 : 1, raw));
    input.value = v;
    t[key] = v;
    saveTimers();
    applyZeroDim();
  });
  const label = document.createElement('span');
  label.textContent = suffix;
  wrap.append(input, label);
  return wrap;
}

function renderTimersList() {
  timersList.innerHTML = '';

  for (const t of timers) {
    const row = document.createElement('div');
    row.className = 'timer-row';

    const label = document.createElement('span');
    label.className = 'timer-cmd';
    label.textContent = `timer ${t.cmd}`;

    const controls = document.createElement('div');
    controls.className = 'timer-controls';
    controls.appendChild(makeTimerMinsInput(t, 'minutes', 'min'));
    if (t.breakMinutes == null) t.breakMinutes = 0;
    controls.appendChild(makeTimerMinsInput(t, 'breakMinutes', 'break'));

    // Same alignment trick as the preset rows: the × is always in the layout,
    // invisible on built-ins, so the duration boxes line up in a column.
    const clearBtn = document.createElement('button');
    clearBtn.className = 'hotkey-clear-btn' + (t.builtin ? ' hidden' : '');
    clearBtn.textContent = '×';
    clearBtn.title = 'Remove timer';
    if (!t.builtin) {
      clearBtn.onclick = () => {
        timers = timers.filter((x) => x !== t);
        saveTimers();
        renderTimersList();
        showToast(`removed timer ${t.cmd}`);
      };
    }

    row.append(label, controls, clearBtn);
    timersList.appendChild(row);
  }
}

// ── Data tab (export / recently deleted) ──

function deletedNoteLabel(n) {
  if (n.title) return n.title;
  const first = (n.content || '').split('\n').find((l) => l.trim()) || '';
  return first.replace(/^#+\s*/, '').replace(/^\s*-\s+/, '').slice(0, 40) || 'empty note';
}

async function renderDeletedList() {
  const rows = await notesApi.getDeleted();
  clearTimeout(pendingPurgeTimer); // rebuilt rows lose any armed state
  pendingPurgeId = null;
  deletedList.innerHTML = '';
  if (!Array.isArray(rows) || !rows.length) {
    const empty = document.createElement('div');
    empty.className = 'deleted-empty';
    empty.textContent = 'deleted notes land here for recovery';
    deletedList.appendChild(empty);
    return;
  }
  for (const n of rows) {
    const row = document.createElement('div');
    row.className = 'deleted-row';
    const label = document.createElement('span');
    label.className = 'deleted-label';
    label.textContent = deletedNoteLabel(n);
    const age = document.createElement('span');
    age.className = 'deleted-age';
    age.textContent = formatRelativeTime(n.deleted_at);
    const btn = document.createElement('button');
    btn.className = 'restore-btn';
    btn.textContent = 'Restore';
    btn.onclick = async () => {
      const res = await notesApi.restore(n.id);
      if (res && res.error) {
        showToast(res.error);
        return;
      }
      notes = await notesApi.getAll(); // restored note appends; current index unchanged
      updateIndicator(currentIndex);
      renderDeletedList();
      showToast(`restored "${deletedNoteLabel(n)}"`);
    };
    // Permanent delete — irreversible, so it takes a second click to confirm,
    // same 3s window as the titled-note delete in the main view.
    const purge = document.createElement('button');
    purge.className = 'purge-btn';
    purge.textContent = '×';
    purge.title = 'Delete permanently';
    purge.onclick = async () => {
      if (pendingPurgeId !== n.id) {
        // Arming a different row disarms the previous one.
        clearTimeout(pendingPurgeTimer);
        deletedList.querySelectorAll('.purge-btn.armed')
          .forEach((b) => b.classList.remove('armed'));
        pendingPurgeId = n.id;
        purge.classList.add('armed');
        pendingPurgeTimer = setTimeout(() => {
          pendingPurgeId = null;
          purge.classList.remove('armed');
        }, 3000);
        showToast('click × again to delete permanently');
        return;
      }
      clearTimeout(pendingPurgeTimer);
      pendingPurgeId = null;
      const res = await notesApi.purge(n.id);
      if (res && res.error) {
        showToast(res.error);
        return;
      }
      renderDeletedList();
      showToast(`deleted "${deletedNoteLabel(n)}" for good`);
    };

    row.append(label, age, btn, purge);
    deletedList.appendChild(row);
  }
}

async function exportNotes() {
  const res = await notesApi.export();
  // The folder dialog blurs the window (which normally hides it) — resurface.
  window.aside.window.show();
  if (res && res.error) showToast(`export failed: ${res.error}`);
  else if (res && !res.canceled) showToast(`exported ${res.count} notes`);
}

function addCustomTimer() {
  const name = (newTimerName.value || '').trim().toLowerCase();
  const mins = parseInt(newTimerMins.value, 10);

  if (!/^[a-z0-9]+$/.test(name)) {
    showToast('timer name must be one word (letters/numbers)');
    return;
  }
  if (TIMER_RESERVED_WORDS.includes(name) || timers.some((t) => t.cmd === name)) {
    showToast(`"timer ${name}" already exists`);
    return;
  }
  if (!mins || mins < 1 || mins > 600) {
    showToast('duration must be 1–600 minutes');
    return;
  }

  timers.push({ cmd: name, minutes: mins, breakMinutes: 0 });
  saveTimers();
  renderTimersList();
  newTimerName.value = '';
  newTimerMins.value = '';
  showToast(`added — type "timer ${name}" in a note to start it`);
}

function startTimer(def) {
  if (timerState && !timerState.paused && timerInterval) return;
  if (timerInterval) clearInterval(timerInterval);

  const totalSecs = def.minutes * 60;

  timerState = {
    def,
    phase: 'work',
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
    const def = timerState.def;
    pulseBorder();
    playTimerRing();

    if (timerState.phase === 'work' && def.breakMinutes) {
      showToast(`${def.cmd} session ended — break started`, null, 'timer-alert', 4000);
      timerState.phase = 'break';
      timerState.total = def.breakMinutes * 60;
      timerState.remaining = def.breakMinutes * 60;
      updateTimerUI();
    } else if (timerState.phase === 'break') {
      stopTimer();
      showToast('break over — start another session?', {
        text: 'Start',
        onClick: () => startTimer(def),
        duration: 10000
      }, 'timer-alert');
    } else {
      stopTimer();
      showToast(`${def.cmd} session complete — repeat?`, [
        { text: '✓', className: 'toast-yes', onClick: () => startTimer(def) },
        { text: '✕', className: 'toast-no', onClick: () => {} },
      ], 'timer-alert', 5000);
    }
  }
}

function handleTimerCommand(cmd) {
  if (cmd === 'timer stop') {
    stopTimer();
  } else if (cmd === 'timer pause') {
    pauseTimer();
  } else if (cmd === 'timer resume') {
    resumeTimer();
  } else {
    const word = cmd.slice('timer '.length);
    const def = timers.find((t) => t.cmd === word);
    if (def && !timerState) startTimer(def);
  }
}

// ── Focus helper ─────────────────────────

function focusEditor() {
  editor.focus();
  const sel = window.getSelection();
  const last = editor.lastChild;
  if (!last) {
    sel.selectAllChildren(editor);
    sel.collapseToEnd();
    return;
  }
  // Place the caret at the end of the last line *inside* its div, not at the
  // editor root. Otherwise the first keystrokes (e.g. "# " for a heading, or
  // "[]" for a checklist) land as a direct child of #editor where line
  // formatting can't see them.
  const range = document.createRange();
  const tail = last.lastChild;
  if (tail && tail.nodeName === 'BR') {
    // Empty line: sit *before* the filler <br> (offset 0-ish) so typing replaces
    // it cleanly — same position new lines use, which is what makes them work.
    range.setStart(last, Array.from(last.childNodes).indexOf(tail));
    range.collapse(true);
  } else {
    range.selectNodeContents(last);
    range.collapse(false);
  }
  sel.removeAllRanges();
  sel.addRange(range);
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

  // Table-of-contents overlay: hover the indicator to open; a short grace delay on
  // leaving lets the mouse cross the gap onto the overlay without it closing.
  indicator.addEventListener('mouseenter', openToc);
  indicator.addEventListener('mouseleave', scheduleTocClose);
  tocOverlay.addEventListener('mouseenter', cancelTocClose);
  tocOverlay.addEventListener('mouseleave', scheduleTocClose);
  themeSwitch.addEventListener('click', toggleTheme);
  pinBtn.addEventListener('click', togglePin);
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettings();
  });
  hotkeyBtn.addEventListener('click', () => startHotkeyRecording(null));
  quickSettingsBtn.addEventListener('click', () => startHotkeyRecording('quick_settings'));
  quickPinBtn.addEventListener('click', () => startHotkeyRecording('quick_pin'));
  nextNoteBtn.addEventListener('click', () => startHotkeyRecording('next_note'));
  prevNoteBtn.addEventListener('click', () => startHotkeyRecording('prev_note'));

  const settingsTabs = document.getElementById('settings-tabs');
  if (settingsTabs) {
    settingsTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.settings-tab');
      if (tab) showSettingsCategory(tab.dataset.category);
    });
  }

  const settingsSidebar = document.querySelector('.settings-sidebar');
  if (settingsSidebar) {
    settingsSidebar.addEventListener('click', (e) => {
      const item = e.target.closest('.settings-sidebar-item');
      if (item) showSettingsCategory(item.dataset.category);
    });
  }

  document.querySelectorAll('#settings-legal a').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault(); // never navigate the app window; open the default browser
      window.aside.window.openExternal(link.href);
    });
  });

  fontSizeSlider.addEventListener('input', () => {
    updateSliderFill(fontSizeSlider);
    applyFontSizeFromSlider(parseInt(fontSizeSlider.value, 10));
  });
  opacitySlider.addEventListener('input', () => {
    updateSliderFill(opacitySlider);
    applyOpacityFromSlider(parseInt(opacitySlider.value, 10));
  });

  taskbarPadSwitch.addEventListener('click', () => {
    taskbarPadding = !taskbarPadding;
    taskbarPadSwitch.classList.toggle('active', taskbarPadding);
    settingsApi.set('taskbar_padding', taskbarPadding);
    window.aside.window.reposition(true);
  });

  startupSwitch.addEventListener('click', () => {
    launchOnStartup = !launchOnStartup;
    startupSwitch.classList.toggle('active', launchOnStartup);
    window.aside.window.setLaunchOnStartup(launchOnStartup);
  });

  wordCountSwitch.addEventListener('click', () => {
    showWordCount = !showWordCount;
    wordCountSwitch.classList.toggle('active', showWordCount);
    settingsApi.set('show_word_count', showWordCount);
    applyWordCountVisibility();
  });

  for (const preset of Object.keys(SIMPLE_PRESETS)) {
    const clearBtn = document.getElementById(`${preset.replace(/_/g, '-')}-clear-btn`);
    if (clearBtn) clearBtn.addEventListener('click', () => clearHotkeyBinding(preset));
  }

  addTimerBtn.addEventListener('click', addCustomTimer);
  exportNotesBtn.addEventListener('click', exportNotes);

  cheatsheetBtn.addEventListener('click', () => {
    cheatsheetOpen ? closeCheatSheet() : openCheatSheet();
  });
  releaseNotesDismiss.addEventListener('click', closeReleaseNotes);
  releaseNotesOverlay.addEventListener('click', (e) => {
    if (e.target === releaseNotesOverlay) closeReleaseNotes();
  });
  cheatsheetOverlay.addEventListener('click', (e) => {
    if (e.target === cheatsheetOverlay) closeCheatSheet();
  });
  cheatsheetTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.cheatsheet-tab');
    if (!tab || tab.dataset.sheet === cheatsheetSheet) return;
    showCheatSheet(tab.dataset.sheet);
  });
  for (const input of [newTimerName, newTimerMins]) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomTimer();
      }
    });
  }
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

  // Link chips open in the default browser via the main process — never
  // navigate the note window itself.
  editor.addEventListener('click', (e) => {
    const link = e.target.closest('a.md-link');
    if (link && editor.contains(link)) {
      e.preventDefault();
      const url = link.getAttribute('data-url');
      if (url) window.aside.window.openExternal(url);
    }
  });

  // Clicking a formula opens it for editing. Chromium parks the caret at the edge
  // of a contenteditable=false span, and an edge position deliberately keeps the
  // formula folded — so nudge one character in and let the normal fold rule run.
  editor.addEventListener('click', (e) => {
    const math = e.target.closest('.md-math');
    if (!math || !editor.contains(math)) return;
    const block = math.closest('.line');
    if (!block) return;
    e.preventDefault();

    const region = mathRegions(block).find((r) => r.el === math);
    if (!region) return;
    // One past the opening delimiter: strictly inside, so the formula unfolds.
    openMathAt(block, region.start + 1);
  });

  // Code block controls. Both are contenteditable=false spans that draw
  // themselves from CSS, so a click here never moves the caret into them.
  editor.addEventListener('click', (e) => {
    const copy = e.target.closest('.code-copy');
    if (copy) {
      e.preventDefault();
      const open = openFenceFor(copy.closest('.line'));
      if (open) {
        navigator.clipboard.writeText(codeBlockText(open))
          .then(() => showToast('code copied'))
          .catch(() => showToast('could not copy'));
      }
      return;
    }
    const pill = e.target.closest('.code-peek-pill');
    if (pill) {
      e.preventDefault();
      applyPosition('center'); // the widest preset that stays a note, not a window
    }
  });

  // A preset change resizes the window, which is the only thing that can move a
  // code block in or out of its folded form.
  codeCompactQuery.addEventListener('change', (e) => {
    compactCode = e.matches;
    if (editorHasCode()) syncCodeBlocks();
  });

  editor.addEventListener('input', (e) => {
    hasTypedThisSession = true; // suppresses the release-notes popup for this session
    if (e.isComposing) {
      debouncedSave();
      return;
    }
    if (e.inputType && e.inputType.startsWith('delete')) {
      cleanupEmptyFormats();
      // Backspacing at the start of a fence line merges it into the line above,
      // which leaves the caret on a plain line with an orphaned block below it.
      // That is the one edit the cheap test in normalizeCurrentLine cannot see.
      if (editorHasCode()) syncCodeBlocks();
    }
    rescueStrayCaretText();
    handleLineFormatting();
    handleCheckboxTyping();
    normalizeCurrentLine();
    if (e.data && '})]'.includes(e.data)) dedentCodeLine();
    updateWordCount();
    debouncedSave();
    ensureCursorVisible();
  });

  // Marker reveal + caret dead-zone snapping as the caret moves around.
  document.addEventListener('selectionchange', handleSelectionChange);

  // On focus loss, flush state and close overlays. Visibility is controlled solely
  // by the main process via 'window-shown' / 'window-hidden' IPC — the renderer
  // never independently toggles .app-hidden, which eliminates the blur/focus race
  // that caused the show-hide-show stutter on Windows transparent windows.
  window.addEventListener('blur', () => {
    flushSave();
    closeToc();
    setWindowDragArmed(false);
  });
  window.addEventListener('pagehide', flushSave);

  // Ctrl + drag anywhere repositions the whole window. While Ctrl is held we mark
  // the app as an OS drag region (CSS -webkit-app-region: drag) so Windows moves the
  // window natively — this avoids the transparent-window smearing that frame-by-frame
  // setPosition produces. The main process persists the final position on 'moved'.
  let windowDragArmed = false;
  function setWindowDragArmed(on) {
    if (windowDragArmed === on) return;
    windowDragArmed = on;
    document.body.classList.toggle('window-draggable', on);
    window.aside.window.setDragActive(on);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Control') setWindowDragArmed(true);
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Control') setWindowDragArmed(false);
  });

  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const sel = window.getSelection();
      if (!sel.rangeCount || !sel.isCollapsed) return;

      let blockContext = sel.focusNode;
      if (blockContext && blockContext.nodeType === Node.TEXT_NODE) blockContext = blockContext.parentElement;
      const block = blockContext ? blockContext.closest('.line, DIV, P') : null;
      if (!block || block === editor) return;

      if (isCodeElement(block) && !block.classList.contains('code-open')) {
        e.preventDefault();
        handleCodeTab(block, e.shiftKey);
        return;
      }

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

    // Arrowing into a folded formula opens it (see handleMathArrow). Checked
    // before the formatting-boundary logic below; the two never apply at once,
    // since math is not in FMT_SELECTOR.
    if (handleMathArrow(e)) return;

    // Arrow keys across formatting boundaries: native movement steps through the
    // invisible markers/zwsp one node at a time (dead keypresses). One ← from the
    // right enters the span at its content end; one → from inside leaves it fully.
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const sel = window.getSelection();
      if (sel.rangeCount && sel.isCollapsed) {
        const r = sel.getRangeAt(0);
        const host = r.startContainer.nodeType === Node.TEXT_NODE ? r.startContainer.parentElement : r.startContainer;
        if (host && editor.contains(host)) {
          const dir = e.key === 'ArrowRight' ? 1 : -1;
          const fmt = host.closest ? host.closest(FMT_SELECTOR) : null;
          if (fmt && editor.contains(fmt)) {
            if (caretAtFmtEdge(fmt, r.startContainer, r.startOffset, dir)) {
              e.preventDefault();
              if (dir > 0) placeCaretOutsideAfter(fmt);
              else placeCaretOutsideBefore(fmt);
              return;
            }
          } else if (!fmt) {
            const target = scanForFmt(r.startContainer, r.startOffset, dir);
            if (target) {
              if (dir < 0) {
                e.preventDefault();
                const p = contentEndPosition(target);
                setCaretAt(p.node, p.offset);
                return;
              }
              // → only needs interception for spans with no visible content
              // (native movement skips an empty span entirely).
              if (fmtVisibleText(target) === '') {
                e.preventDefault();
                const p = contentStartPosition(target);
                setCaretAt(p.node, p.offset);
                return;
              }
            }
          }
        }
      }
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
          if (prev && prev.nodeType === Node.ELEMENT_NODE &&
              (prev.classList.contains('cb') || prev.classList.contains('ol-num'))) {
            e.preventDefault();
            const host = prev.closest('.line');
            prev.remove();
            if (host && host.classList.contains('olist')) host.className = 'line';
            debouncedSave();
            return;
          }
        }
      } else if (container.nodeType === Node.ELEMENT_NODE) {
        let nodeBefore = container.childNodes[offset - 1];
        if (nodeBefore && nodeBefore.nodeType === Node.TEXT_NODE && /^[\u200B]*$/.test(nodeBefore.textContent)) {
          nodeBefore = nodeBefore.previousSibling;
        }
        if (nodeBefore && nodeBefore.nodeType === Node.ELEMENT_NODE &&
            (nodeBefore.classList.contains('cb') || nodeBefore.classList.contains('ol-num'))) {
          e.preventDefault();
          const host = nodeBefore.closest('.line');
          nodeBefore.remove();
          if (host && host.classList.contains('olist')) host.className = 'line';
          debouncedSave();
          return;
        }
      }

      // Formatted spans: never let native backspace swallow a hidden marker.
      const bsHost = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;
      const bsFmt = bsHost && bsHost.closest ? bsHost.closest(FMT_SELECTOR) : null;
      if (bsFmt && editor.contains(bsFmt)) {
        if (caretAtFmtEdge(bsFmt, container, offset, -1)) {
          // At the start of the content \u2014 backspace removes the formatting itself.
          e.preventDefault();
          unwrapFmt(bsFmt);
          debouncedSave();
          return;
        }
        if (caretAtFmtEdge(bsFmt, container, offset, 1)) {
          // Right dead zone (past the closing marker) \u2014 delete the last visible
          // character instead of the marker span.
          e.preventDefault();
          deleteLastVisibleChar(bsFmt);
          if (bsFmt.isConnected) {
            const p = contentEndPosition(bsFmt);
            setCaretAt(p.node, p.offset);
          }
          debouncedSave();
          return;
        }
      } else if (!bsFmt && editor.contains(bsHost || container)) {
        const target = scanForFmt(container, offset, -1);
        if (target) {
          e.preventDefault();
          deleteLastVisibleChar(target);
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

      // Get text content of block for pattern matching (zwsp spacers excluded)
      const blockText = block.textContent.replace(/\u200B/g, '');

      // Code blocks come first: a line of code that happens to read like a timer
      // command or a bullet is still a line of code.
      if (isCodeElement(block) || CODE_FENCE_OPEN.test(blockText)) {
        const info = codeContextAt(block);
        if (info) {
          handleCodeEnter(block, info);
          return;
        }
      }

      // Timer command check — commands come from the configurable timer list
      const trimmedCmd = blockText.trim();
      if (isTimerCommandLine(trimmedCmd)) {
        block.innerHTML = '<br>';
        const r = document.createRange();
        r.setStart(block, 0);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
        ensureCursorVisible();
        debouncedSave();
        handleTimerCommand(trimmedCmd);
        return;
      }

      // Looks like a timer command but isn't a valid one — give feedback instead
      // of silently treating it as a normal line.
      if (/^timer\s+\S/.test(trimmedCmd)) {
        showToast(`unknown timer command — try: ${timers.map((t) => t.cmd).join(', ')}, stop, pause, resume`);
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

      // Checklist auto-continue: lines that begin with a checkbox span keep the
      // checklist going on Enter. Pressing Enter on an empty checklist line (just
      // the box, no text) exits checklist mode — the "Enter twice to leave" gesture.
      const leadCb = leadingCheckbox(block);
      if (leadCb) {
        const hasText = block.textContent.replace(/[​\s]/g, '') !== '';
        if (!hasText) {
          // Empty checklist line — drop the box and fall back to a plain line.
          block.innerHTML = '<br>';
          block.className = 'line';
          const r = document.createRange();
          r.setStart(block, 0);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        } else {
          // Split at the cursor; the new line starts with a fresh unchecked box.
          const range = sel.getRangeAt(0);
          const afterRange = document.createRange();
          afterRange.setStart(range.endContainer, range.endOffset);
          afterRange.setEnd(block, block.childNodes.length);
          const extracted = afterRange.extractContents();

          const newDiv = document.createElement('div');
          newDiv.className = 'line';
          newDiv.appendChild(createCheckboxSpan(false));
          const spacer = document.createTextNode('\u200B');
          newDiv.appendChild(spacer);
          if (extracted.textContent.replace(/[​]/g, '').length > 0) {
            newDiv.appendChild(extracted);
          }

          block.after(newDiv);

          const newRange = document.createRange();
          newRange.setStart(spacer, spacer.length);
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

      // Numbered-list auto-continue: Enter keeps counting; Enter on an empty
      // numbered line ("3." with no text) exits the list.
      if (block.classList.contains('olist')) {
        const numSpan = block.querySelector(':scope > .ol-num');
        const curNum = parseInt(numSpan ? numSpan.textContent : '0', 10) || 0;
        const restText = blockText.replace(/^\d{1,3}\./, '').trim();
        if (!restText) {
          block.innerHTML = '<br>';
          block.className = 'line';
          const r = document.createRange();
          r.setStart(block, 0);
          r.collapse(true);
          sel.removeAllRanges();
          sel.addRange(r);
        } else {
          const range = sel.getRangeAt(0);
          const afterRange = document.createRange();
          afterRange.setStart(range.endContainer, range.endOffset);
          afterRange.setEnd(block, block.childNodes.length);
          const extracted = afterRange.extractContents();

          const newDiv = document.createElement('div');
          newDiv.className = 'line olist';
          newDiv.appendChild(createOlNumSpan(Math.min(curNum + 1, 999)));
          const spacer = document.createTextNode('​');
          newDiv.appendChild(spacer);
          if (extracted.textContent.replace(/[​]/g, '').length > 0) {
            newDiv.appendChild(extracted);
          }

          block.after(newDiv);

          const newRange = document.createRange();
          newRange.setStart(spacer, spacer.length);
          newRange.collapse(true);
          sel.removeAllRanges();
          sel.addRange(newRange);
        }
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
    // insertText only triggers per-caret-line normalization; format the rest of a
    // multi-line paste too.
    normalizeAllLines();
    debouncedSave();
    ensureCursorVisible();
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

    // Swallows every key while up — it opened on its own, so nothing typed at
    // that moment was meant for the note underneath.
    if (releaseNotesOpen) {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        closeReleaseNotes();
      }
      return;
    }

    if (cheatsheetOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCheatSheet();
      }
      return;
    }

    if (e.key === 'Escape' && tocOverlay.classList.contains('open')) {
      e.preventDefault();
      closeToc();
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openSearch();
      return;
    }

    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      deleteCurrentNote();
      return;
    }

    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      togglePin();
      return;
    }

    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      toggleTheme();
      return;
    }

    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      insertCodeBlock();
      return;
    }

    if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'n') {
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
    if (releaseNotesOpen) return; // the dismiss button owns focus while it's up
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
    if (window.aside.window.onShown) {
      window.aside.window.onShown(() => {
        revealApp();
        maybeShowReleaseNotes(); // window may have been hidden when the check ran
      });
    }
    if (window.aside.window.onHidden) {
      window.aside.window.onHidden(() => {
        if (appEl) appEl.classList.add('app-hidden');
      });
    }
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
    if (window.aside.window.onNavigateNote) {
      window.aside.window.onNavigateNote((_event, direction) => {
        if (settingsOpen || searchOpen) return;
        navigate(direction);
      });
    }
    if (window.aside.window.onPositionChanged) {
      window.aside.window.onPositionChanged((_event, pos) => {
        windowPosition = pos;
        if (settingsOpen) {
          const isLargePosition = ['center', 'left-half', 'right-half'].includes(windowPosition);
          settingsOverlay.classList.toggle('two-col', isLargePosition);
          renderPresetsList();
        }
      });
    }

    if (window.aside.updates && window.aside.updates.onReady) {
      window.aside.updates.onReady((_event, version) => {
        // Let the bar visibly land on 100% before it retracts.
        setUpdateProgress(100);
        setTimeout(hideUpdateProgress, 700);
        showToast(`Aside ${version} downloaded`, {
          text: 'restart to update',
          onClick: () => window.aside.updates.install(),
          duration: 15000,
        });
      });
    }
    if (window.aside.updates && window.aside.updates.onDownloading) {
      window.aside.updates.onDownloading((_event, version) => {
        setUpdateProgress(0);
        showToast(`downloading Aside ${version} — keep Aside open`, null, null, 6000);
      });
    }
    if (window.aside.updates && window.aside.updates.onProgress) {
      window.aside.updates.onProgress((_event, percent) => setUpdateProgress(percent));
    }
    if (window.aside.updates && window.aside.updates.onFailed) {
      // Silent, like every other update error — just retract the bar.
      window.aside.updates.onFailed(() => hideUpdateProgress());
    }
    if (window.aside.updates && window.aside.updates.getState) {
      // The launch check can start downloading before these listeners exist.
      window.aside.updates.getState()
        .then((state) => {
          if (state && state.status === 'downloading') setUpdateProgress(state.percent);
        })
        .catch(() => {}); // dev builds have no updater, so no handler
    }
  }
}

// ── Boot ─────────────────────────────────

init();
