const { notes: notesApi, settings: settingsApi } = window.aside;

// ── SVG icons ────────────────────────────

const ICON_CLOSE = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none"
  stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
  <path d="M2 2l10 10M12 2L2 12"/></svg>`;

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

// ── State ────────────────────────────────

let notes = [];
let currentIndex = 0;
let theme = 'dark';
let fontSize = 24;
let hotkey = 'Alt+A';
let windowPosition = 'bottom-right';
let pinned = false;
let settingsOpen = false;
let recordingHotkey = false;
let saveTimer = null;
let toastTimer = null;

// ── DOM refs ─────────────────────────────

const editor = document.getElementById('editor');
const deleteBtn = document.getElementById('delete-btn');
const themeBtn = document.getElementById('theme-btn');
const pinBtn = document.getElementById('pin-btn');
const settingsBtn = document.getElementById('settings-btn');
const indicator = document.getElementById('indicator');
const toastEl = document.getElementById('toast');
const settingsOverlay = document.getElementById('settings-overlay');
const hotkeyBtn = document.getElementById('hotkey-btn');
const positionSelect = document.getElementById('position-select');
const fontSizeSlider = document.getElementById('font-size-slider');
const fontSizeValue = document.getElementById('font-size-value');

// ── Initialisation ───────────────────────

async function init() {
  const settings = await settingsApi.getAll();
  theme = settings.theme || 'dark';
  fontSize = settings.font_size || 24;
  hotkey = settings.global_hotkey || 'Alt+A';
  windowPosition = settings.window_position || 'bottom-right';

  applyTheme();
  applyFontSize();
  deleteBtn.innerHTML = ICON_CLOSE;
  pinBtn.innerHTML = ICON_PIN;
  settingsBtn.innerHTML = ICON_GEAR;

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
  themeBtn.innerHTML = theme === 'dark' ? ICON_SUN : ICON_MOON;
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
  pinBtn.title = pinned ? 'Unpin window' : 'Pin window';
  window.aside.window.setPinned(pinned);
}

// ── Settings overlay ─────────────────────

function openSettings() {
  settingsOpen = true;
  hotkeyBtn.textContent = hotkey;
  hotkeyBtn.classList.remove('recording');
  positionSelect.value = windowPosition;
  fontSizeSlider.value = Math.min(Math.max(fontSize, 12), 20);
  fontSizeValue.textContent = fontSizeSlider.value + 'px';
  settingsOverlay.classList.add('visible');
}

function closeSettings() {
  settingsOpen = false;
  recordingHotkey = false;
  hotkeyBtn.classList.remove('recording');
  settingsOverlay.classList.remove('visible');
  focusEditor();
}

function startHotkeyRecording() {
  recordingHotkey = true;
  hotkeyBtn.textContent = 'press keys…';
  hotkeyBtn.classList.add('recording');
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

async function applyHotkey(accel) {
  recordingHotkey = false;
  hotkeyBtn.classList.remove('recording');
  const result = await window.aside.window.setHotkey(accel);
  if (result.error) {
    hotkeyBtn.textContent = hotkey;
    showToast(result.error);
  } else {
    hotkey = result.hotkey;
    hotkeyBtn.textContent = hotkey;
  }
}

async function applyPosition(pos) {
  windowPosition = pos;
  await settingsApi.set('window_position', pos);
  window.aside.window.reposition();
}

function applyFontSizeFromSlider(val) {
  fontSize = val;
  applyFontSize();
  fontSizeValue.textContent = val + 'px';
  settingsApi.set('font_size', val);
}

// ── Rendering ────────────────────────────

function render() {
  if (!notes.length) return;
  const note = notes[currentIndex];
  editor.innerHTML = contentToHtml(note.content);
  updateIndicator();
}

function updateIndicator() {
  indicator.textContent = `${currentIndex + 1} / ${notes.length}`;
}

// ── Content ↔ HTML serialisation ─────────

function contentToHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(
      /\[x\]/g,
      '<span class="cb checked" contenteditable="false"></span>'
    )
    .replace(
      /\[ \]/g,
      '<span class="cb" contenteditable="false"></span>'
    )
    .replace(/\n/g, '<br>');
}

function htmlToContent() {
  let out = '';

  function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        out += child.textContent.replace(/\u200B/g, '');
      } else if (child.nodeName === 'BR') {
        out += '\n';
      } else if (child.classList && child.classList.contains('cb')) {
        out += child.classList.contains('checked') ? '[x]' : '[ ]';
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isBlock = /^(DIV|P)$/.test(child.nodeName);
        if (isBlock && out.length > 0 && !out.endsWith('\n')) {
          out += '\n';
        }
        walk(child);
      }
    }
  }

  walk(editor);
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
  const content = htmlToContent();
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
  const target = currentIndex + direction;
  if (target < 0 || target >= notes.length) return;

  clearTimeout(saveTimer);

  const current = notes[currentIndex];
  const content = htmlToContent();

  if (content.trim() === '' && notes.length > 1) {
    await notesApi.delete(current.id);
    notes.splice(currentIndex, 1);
    showToast('empty note deleted');

    if (direction === -1) {
      currentIndex = Math.max(0, currentIndex - 1);
    } else {
      currentIndex = Math.min(currentIndex, notes.length - 1);
    }
  } else {
    current.content = content;
    notesApi.updateContent(current.id, content);
    currentIndex = target;
  }

  render();
  focusEditor();
  saveLastActive();
}

// ── Toast ────────────────────────────────

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 2000);
}

// ── Focus helper ─────────────────────────

function focusEditor() {
  editor.focus();
  const sel = window.getSelection();
  sel.selectAllChildren(editor);
  sel.collapseToEnd();
}

// ── Event binding ────────────────────────

function bindEvents() {
  deleteBtn.addEventListener('click', deleteCurrentNote);
  themeBtn.addEventListener('click', toggleTheme);
  pinBtn.addEventListener('click', togglePin);
  settingsBtn.addEventListener('click', () => {
    settingsOpen ? closeSettings() : openSettings();
  });
  settingsOverlay.addEventListener('click', (e) => {
    if (e.target === settingsOverlay) closeSettings();
  });
  hotkeyBtn.addEventListener('click', startHotkeyRecording);
  positionSelect.addEventListener('change', () => {
    applyPosition(positionSelect.value);
  });
  fontSizeSlider.addEventListener('input', () => {
    applyFontSizeFromSlider(parseInt(fontSizeSlider.value));
  });
  editor.addEventListener('click', handleCheckboxClick);

  editor.addEventListener('input', () => {
    handleCheckboxTyping();
    debouncedSave();
  });

  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.execCommand('insertLineBreak');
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
          recordingHotkey = false;
          hotkeyBtn.classList.remove('recording');
          hotkeyBtn.textContent = hotkey;
          return;
        }
        const accel = keyEventToAccelerator(e);
        if (accel) applyHotkey(accel);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSettings();
      }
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveCurrentNote();
  });

  window.addEventListener('focus', () => {
    focusEditor();
  });
}

// ── Boot ─────────────────────────────────

init();
