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
let opacity = 85;
let pinned = false;
let settingsOpen = false;
let recordingHotkey = false;
let animating = false;
let searchOpen = false;
let saveTimer = null;
let toastTimer = null;
let searchTimer = null;

let timer = {
  mode: null,
  phase: null,
  running: false,
  paused: false,
  totalMs: 0,
  remainingMs: 0,
  intervalId: null,
  lastTick: 0,
};

// ── DOM refs ─────────────────────────────

const searchBackdrop = document.getElementById('search-backdrop');
const searchBar = document.getElementById('search-bar');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');
const editorViewport = document.getElementById('editor-viewport');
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
const opacitySlider = document.getElementById('opacity-slider');
const opacityValue = document.getElementById('opacity-value');
const timerCirclesEl = document.getElementById('timer-circles');
const toastText = document.getElementById('toast-text');
const toastBtn = document.getElementById('toast-btn');

// ── Initialisation ───────────────────────

async function init() {
  const settings = await settingsApi.getAll();
  theme = settings.theme || 'dark';
  fontSize = settings.font_size || 24;
  hotkey = settings.global_hotkey || 'Alt+A';
  windowPosition = settings.window_position || 'bottom-right';
  opacity = settings.window_opacity != null ? settings.window_opacity : 85;

  applyTheme();
  applyFontSize();
  applyOpacity();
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

function applyOpacity() {
  const value = pinned ? 100 : opacity;
  window.aside.window.setOpacity(value);
}

// ── Pin ──────────────────────────────────

function togglePin() {
  pinned = !pinned;
  pinBtn.classList.toggle('pinned', pinned);
  pinBtn.title = pinned ? 'Unpin window' : 'Pin window';
  window.aside.window.setPinned(pinned);
  applyOpacity();
}

// ── Settings overlay ─────────────────────

function openSettings() {
  settingsOpen = true;
  hotkeyBtn.textContent = hotkey;
  hotkeyBtn.classList.remove('recording');
  positionSelect.value = windowPosition;
  fontSizeSlider.value = Math.min(Math.max(fontSize, 12), 20);
  fontSizeValue.textContent = fontSizeSlider.value + 'px';
  opacitySlider.value = opacity;
  opacityValue.textContent = opacity + '%';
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

function applyOpacityFromSlider(val) {
  opacity = val;
  applyOpacity();
  opacityValue.textContent = val + '%';
  settingsApi.set('window_opacity', val);
}

// ── Search ───────────────────────────────

function openSearch() {
  searchOpen = true;
  searchInput.value = '';
  searchResults.innerHTML = '';
  searchBackdrop.classList.add('visible');
  searchBar.classList.add('visible');
  searchInput.focus();
}

function closeSearch() {
  searchOpen = false;
  searchBackdrop.classList.remove('visible');
  searchBar.classList.remove('visible');
  searchInput.value = '';
  searchResults.innerHTML = '';
  focusEditor();
}

function runSearch(query) {
  searchResults.innerHTML = '';
  if (!query || query.length < 1) return;

  const lower = query.toLowerCase();
  const results = [];

  for (let i = 0; i < notes.length; i++) {
    const content = notes[i].content;
    const lowerContent = content.toLowerCase();
    let pos = 0;

    while ((pos = lowerContent.indexOf(lower, pos)) !== -1) {
      const matchText = content.substring(pos, pos + query.length);
      const ctx = extractContext(content, pos, query.length);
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

// ── Math evaluator ───────────────────────

function mathTokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    if (/\s/.test(expr[i])) { i++; continue; }
    if (/[0-9]/.test(expr[i]) || (expr[i] === '.' && i + 1 < expr.length && /[0-9]/.test(expr[i + 1]))) {
      let num = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) num += expr[i++];
      const v = parseFloat(num);
      if (isNaN(v)) return null;
      tokens.push({ t: 'n', v });
    } else if (/[a-zA-Z_]/.test(expr[i])) {
      let name = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) name += expr[i++];
      tokens.push({ t: 'id', v: name });
    } else if ('+-*/%()'.includes(expr[i])) {
      tokens.push({ t: 'op', v: expr[i++] });
    } else {
      return null;
    }
  }
  return tokens;
}

function mathParseExpr(tk, p, vars) {
  let left = mathParseTerm(tk, p, vars);
  if (!left) return null;
  while (left.pos < tk.length && tk[left.pos].t === 'op' && '+-'.includes(tk[left.pos].v)) {
    const op = tk[left.pos].v;
    const right = mathParseTerm(tk, left.pos + 1, vars);
    if (!right) return null;
    left = { val: op === '+' ? left.val + right.val : left.val - right.val, pos: right.pos };
  }
  return left;
}

function mathParseTerm(tk, p, vars) {
  let left = mathParseUnary(tk, p, vars);
  if (!left) return null;
  while (left.pos < tk.length && tk[left.pos].t === 'op' && '*/%'.includes(tk[left.pos].v)) {
    const op = tk[left.pos].v;
    const right = mathParseUnary(tk, left.pos + 1, vars);
    if (!right) return null;
    if ((op === '/' || op === '%') && right.val === 0) return null;
    left = {
      val: op === '*' ? left.val * right.val : op === '/' ? left.val / right.val : left.val % right.val,
      pos: right.pos,
    };
  }
  return left;
}

function mathParseUnary(tk, p, vars) {
  if (p >= tk.length) return null;
  if (tk[p].t === 'op' && tk[p].v === '-') {
    const inner = mathParseUnary(tk, p + 1, vars);
    if (!inner) return null;
    return { val: -inner.val, pos: inner.pos };
  }
  return mathParseAtom(tk, p, vars);
}

function mathParseAtom(tk, p, vars) {
  if (p >= tk.length) return null;
  if (tk[p].t === 'n') return { val: tk[p].v, pos: p + 1 };
  if (tk[p].t === 'id') {
    if (tk[p].v in vars) return { val: vars[tk[p].v], pos: p + 1 };
    return null;
  }
  if (tk[p].t === 'op' && tk[p].v === '(') {
    const inner = mathParseExpr(tk, p + 1, vars);
    if (!inner || inner.pos >= tk.length || tk[inner.pos].v !== ')') return null;
    return { val: inner.val, pos: inner.pos + 1 };
  }
  return null;
}

function mathEvaluate(expr, vars) {
  const tokens = mathTokenize(expr);
  if (!tokens || !tokens.length) return null;
  try {
    const result = mathParseExpr(tokens, 0, vars);
    if (!result || result.pos !== tokens.length) return null;
    return result.val;
  } catch {
    return null;
  }
}

function formatNumber(n) {
  if (Number.isInteger(n)) return n.toString();
  return parseFloat(n.toFixed(6)).toString();
}

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ── Rendering ────────────────────────────

function render() {
  if (!notes.length) return;
  const note = notes[currentIndex];
  editor.innerHTML = contentToHtml(note.content);
  updateIndicator();
}

function updateIndicator(idx) {
  const i = idx != null ? idx : currentIndex;
  indicator.textContent = `${i + 1} / ${notes.length}`;
}

// ── Content ↔ HTML serialisation ─────────

function contentToHtml(text) {
  if (!text) return '';
  const lines = text.split('\n');
  const vars = {};
  const parts = [];

  for (let i = 0; i < lines.length; i++) {
    if (i > 0) parts.push('<br>');

    const raw = lines[i];
    let html = escapeHtml(raw)
      .replace(/\[x\]/g, '<span class="cb checked" contenteditable="false"></span>')
      .replace(/\[ \]/g, '<span class="cb" contenteditable="false"></span>')
      .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    if (/^timer\s+(study|read|stop|pause|resume)$/i.test(raw.trim())) {
      html = `<span class="timer-cmd">${escapeHtml(raw.trim())}</span>`;
    }
    parts.push(html);

    const trimmed = raw.trim();
    if (!trimmed || /^timer\s/i.test(trimmed)) continue;

    const assign = trimmed.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (assign) {
      const val = mathEvaluate(assign[2], vars);
      if (val !== null && isFinite(val)) {
        vars[assign[1]] = val;
        parts.push(`<br data-result><span class="result-line" contenteditable="false">→ ${formatNumber(val)}</span>`);
      }
      continue;
    }

    const hasOp = /[+\-*/%()]/.test(trimmed);
    const isVar = /^[a-zA-Z_]\w*$/.test(trimmed) && trimmed in vars;
    if (hasOp || isVar) {
      const val = mathEvaluate(trimmed, vars);
      if (val !== null && isFinite(val)) {
        const asNum = parseFloat(trimmed);
        if (isNaN(asNum) || val !== asNum) {
          parts.push(`<br data-result><span class="result-line" contenteditable="false">→ ${formatNumber(val)}</span>`);
        }
      }
    }
  }

  return parts.join('');
}

function htmlToContent() {
  let out = '';

  function walk(node) {
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        out += child.textContent.replace(/\u200B/g, '');
      } else if (child.nodeName === 'BR') {
        if (!child.hasAttribute('data-result')) out += '\n';
      } else if (child.classList && child.classList.contains('result-line')) {
        continue;
      } else if (child.classList && child.classList.contains('cb')) {
        out += child.classList.contains('checked') ? '[x]' : '[ ]';
      } else if (child.nodeName === 'CODE' && child.classList.contains('inline-code')) {
        out += '`';
        walk(child);
        out += '`';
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
      if (node.parentElement && node.parentElement.classList.contains('result-line')) continue;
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

function showToast(message, duration) {
  clearTimeout(toastTimer);
  toastText.textContent = message;
  toastBtn.style.display = 'none';
  toastEl.classList.remove('has-button');
  toastEl.classList.add('visible');
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), duration || 2000);
}

function showToastWithButton(message, buttonLabel, onClick, duration) {
  clearTimeout(toastTimer);
  toastText.textContent = message;
  toastBtn.textContent = buttonLabel;
  toastBtn.style.display = '';
  toastBtn.onclick = () => {
    clearTimeout(toastTimer);
    toastEl.classList.remove('visible', 'has-button');
    onClick();
  };
  toastEl.classList.add('has-button', 'visible');
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('visible', 'has-button');
  }, duration || 10000);
}

// ── Focus helper ─────────────────────────

function focusEditor() {
  editor.focus();
  const sel = window.getSelection();
  sel.selectAllChildren(editor);
  sel.collapseToEnd();
}

// ── Timer system ─────────────────────────

function startTimerPhase(mode, phase, durationMs) {
  timer.mode = mode;
  timer.phase = phase;
  timer.running = true;
  timer.paused = false;
  timer.totalMs = durationMs;
  timer.remainingMs = durationMs;
  timer.lastTick = Date.now();
  if (timer.intervalId) clearInterval(timer.intervalId);
  timer.intervalId = setInterval(tickTimer, 1000);
  updateTimerCircles();
}

function stopTimer() {
  if (timer.intervalId) clearInterval(timer.intervalId);
  timer.intervalId = null;
  timer.mode = null;
  timer.phase = null;
  timer.running = false;
  timer.paused = false;
  timer.totalMs = 0;
  timer.remainingMs = 0;
  updateTimerCircles();
}

function pauseTimer() {
  if (!timer.running || timer.paused) return;
  timer.paused = true;
  updateTimerCircles();
}

function resumeTimer() {
  if (!timer.running || !timer.paused) return;
  timer.paused = false;
  timer.lastTick = Date.now();
  updateTimerCircles();
}

function tickTimer() {
  if (!timer.running || timer.paused) return;
  const now = Date.now();
  timer.remainingMs -= now - timer.lastTick;
  timer.lastTick = now;

  if (timer.remainingMs <= 0) {
    timer.remainingMs = 0;
    onTimerEnd();
    return;
  }
  updateTimerCircles();
}

function onTimerEnd() {
  clearInterval(timer.intervalId);
  timer.intervalId = null;

  window.aside.window.show();
  triggerBorderPulse();

  if (timer.mode === 'study' && timer.phase === 'work') {
    showToast('break started');
    timer.phase = 'break';
    timer.totalMs = 5 * 60 * 1000;
    timer.remainingMs = timer.totalMs;
    timer.lastTick = Date.now();
    timer.intervalId = setInterval(tickTimer, 1000);
    updateTimerCircles();
  } else if (timer.mode === 'study' && timer.phase === 'break') {
    timer.running = false;
    timer.mode = null;
    timer.phase = null;
    updateTimerCircles();
    showToastWithButton('break over — start another session?', 'Start', () => {
      startTimerPhase('study', 'work', 55 * 60 * 1000);
    }, 10000);
  } else {
    timer.running = false;
    timer.mode = null;
    timer.phase = null;
    updateTimerCircles();
  }
}

function executeTimerCommand(cmd) {
  switch (cmd) {
    case 'study':
      if (timer.running) return;
      startTimerPhase('study', 'work', 55 * 60 * 1000);
      break;
    case 'read':
      if (timer.running) return;
      startTimerPhase('read', null, 30 * 60 * 1000);
      break;
    case 'stop':  stopTimer(); break;
    case 'pause': pauseTimer(); break;
    case 'resume': resumeTimer(); break;
  }
}

function updateTimerCircles() {
  const active = timer.running || (timer.mode !== null);
  timerCirclesEl.classList.toggle('active', active);
  timerCirclesEl.classList.toggle('paused', timer.paused);

  if (!active) return;

  const fraction = timer.totalMs > 0 ? timer.remainingMs / timer.totalMs : 0;
  const emptyFromLeft = 6 * (1 - fraction);
  const circles = timerCirclesEl.children;

  for (let i = 0; i < 6; i++) {
    const c = circles[i];
    if (i < Math.floor(emptyFromLeft)) {
      c.className = 'timer-circle';
      c.style.opacity = '';
    } else if (i < emptyFromLeft) {
      c.className = 'timer-circle filled';
      c.style.opacity = String(1 - (emptyFromLeft - i));
    } else {
      c.className = 'timer-circle filled';
      c.style.opacity = '';
    }
  }
}

function triggerBorderPulse() {
  const app = document.getElementById('app');
  app.classList.remove('border-pulse');
  void app.offsetHeight;
  app.classList.add('border-pulse');
  app.addEventListener('animationend', () => {
    app.classList.remove('border-pulse');
  }, { once: true });
}

// ── Evaluation on Enter ──────────────────

function getCursorLineIndex() {
  const sel = window.getSelection();
  if (!sel.rangeCount || !editor.contains(sel.focusNode)) return 0;
  const focusNode = sel.focusNode;
  const focusOffset = sel.focusOffset;

  if (focusNode === editor) {
    let count = 0;
    for (let i = 0; i < focusOffset && i < editor.childNodes.length; i++) {
      if (editor.childNodes[i].nodeName === 'BR' && !editor.childNodes[i].hasAttribute('data-result')) count++;
    }
    return count;
  }

  let target = focusNode;
  while (target && target.parentNode !== editor) target = target.parentNode;
  if (!target) return 0;

  let count = 0;
  for (const child of editor.childNodes) {
    if (child === target) break;
    if (child.nodeName === 'BR' && !child.hasAttribute('data-result')) count++;
  }
  return count;
}

function lineHasResultInDOM(lineIndex) {
  let brCount = 0;
  let inTarget = (lineIndex === 0);

  for (const child of editor.childNodes) {
    if (inTarget && child.classList && child.classList.contains('result-line')) return true;
    if (child.nodeName === 'BR' && !child.hasAttribute('data-result')) {
      if (inTarget) return false;
      brCount++;
      if (brCount === lineIndex) inTarget = true;
    }
  }
  return false;
}

function placeCursorAtLine(targetLine) {
  const sel = window.getSelection();
  const range = document.createRange();

  if (targetLine === 0) {
    range.setStart(editor, 0);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    return;
  }

  let brCount = 0;
  for (const child of editor.childNodes) {
    if (child.nodeName === 'BR' && !child.hasAttribute('data-result')) {
      brCount++;
      if (brCount === targetLine) {
        range.setStartAfter(child);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
    }
  }
  focusEditor();
}

function handleEnterKey() {
  const lineIndex = getCursorLineIndex();
  const content = htmlToContent();
  const lines = content.split('\n');

  if (lineIndex >= lines.length) {
    document.execCommand('insertLineBreak');
    return;
  }

  const currentLine = lines[lineIndex].trim();
  if (!currentLine) {
    document.execCommand('insertLineBreak');
    return;
  }

  const timerCmd = currentLine.match(/^timer\s+(study|read|stop|pause|resume)$/i);
  if (timerCmd) {
    executeTimerCommand(timerCmd[1].toLowerCase());
    lines.splice(lineIndex, 1);
    if (lines.length === 0) lines.push('');
    const newContent = lines.join('\n');
    notes[currentIndex].content = newContent;
    notesApi.updateContent(notes[currentIndex].id, newContent);
    editor.innerHTML = contentToHtml(newContent);
    placeCursorAtLine(Math.min(lineIndex, lines.length - 1));
    editor.focus();
    return;
  }

  if (/^timer\s/i.test(currentLine)) {
    document.execCommand('insertLineBreak');
    return;
  }

  const vars = {};
  for (let i = 0; i <= lineIndex; i++) {
    const t = lines[i].trim();
    if (!t || /^timer\s/i.test(t)) continue;
    const a = t.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (a) {
      const v = mathEvaluate(a[2], vars);
      if (v !== null && isFinite(v)) vars[a[1]] = v;
    }
  }

  let shouldEval = false;
  const assign = currentLine.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
  if (assign) {
    const val = mathEvaluate(assign[2], vars);
    shouldEval = val !== null && isFinite(val);
  } else {
    const hasOp = /[+\-*/%()]/.test(currentLine);
    const isVar = /^[a-zA-Z_]\w*$/.test(currentLine) && currentLine in vars;
    if (hasOp || isVar) {
      const val = mathEvaluate(currentLine, vars);
      if (val !== null && isFinite(val)) {
        const asNum = parseFloat(currentLine);
        shouldEval = isNaN(asNum) || val !== asNum;
      }
    }
  }

  if (!shouldEval) {
    document.execCommand('insertLineBreak');
    return;
  }

  if (!lineHasResultInDOM(lineIndex)) {
    lines.splice(lineIndex + 1, 0, '');
  }

  const newContent = lines.join('\n');
  notes[currentIndex].content = newContent;
  notesApi.updateContent(notes[currentIndex].id, newContent);

  editor.innerHTML = contentToHtml(newContent);
  placeCursorAtLine(lineIndex + 1);
  editor.focus();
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
  opacitySlider.addEventListener('input', () => {
    applyOpacityFromSlider(parseInt(opacitySlider.value));
  });
  searchBackdrop.addEventListener('click', closeSearch);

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

  editor.addEventListener('click', handleCheckboxClick);

  editor.addEventListener('input', () => {
    handleCheckboxTyping();
    debouncedSave();
  });

  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleEnterKey();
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveCurrentNote();
  });

  window.addEventListener('focus', () => {
    focusEditor();
  });
}

// ── Boot ─────────────────────────────────

init();
