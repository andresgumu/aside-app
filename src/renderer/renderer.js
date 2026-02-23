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

// ── State ────────────────────────────────

let notes = [];
let currentIndex = 0;
let theme = 'dark';
let fontSize = 14;
let saveTimer = null;
let toastTimer = null;

// ── DOM refs ─────────────────────────────

const editor = document.getElementById('editor');
const deleteBtn = document.getElementById('delete-btn');
const themeBtn = document.getElementById('theme-btn');
const indicator = document.getElementById('indicator');
const toastEl = document.getElementById('toast');

// ── Initialisation ───────────────────────

async function init() {
  const settings = await settingsApi.getAll();
  theme = settings.theme || 'dark';
  fontSize = settings.font_size || 14;

  applyTheme();
  applyFontSize();
  deleteBtn.innerHTML = ICON_CLOSE;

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
  if (notes.length <= 1) return;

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
