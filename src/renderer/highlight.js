// ── Syntax highlighting ───────────────────
// A small lexical tokenizer for the languages code blocks support. It works one
// line at a time and carries a state object from each line to the next, because
// the editor renders and re-renders lines individually — a whole-file
// highlighter produces spans that cross line boundaries, and there is no element
// in this DOM for those to live in.
//
// Lexical only: keywords, comments, strings, numbers, directives, and the name
// in a call position. There is no symbol table, so `std::vector` colors as a
// name, not a type. That is the right amount of accuracy for notes.

const CPP_KEYWORDS = `alignas alignof and asm auto break case catch class compl concept const consteval
  constexpr const_cast continue co_await co_return co_yield decltype default delete do dynamic_cast
  else enum explicit export extern false for friend goto if inline mutable namespace new noexcept not
  nullptr operator or private protected public register reinterpret_cast requires return sizeof static
  static_assert static_cast struct switch template this throw true try typedef typeid typename union
  using virtual volatile while xor NULL`;

const CPP_TYPES = `bool char char8_t char16_t char32_t double float int long short signed unsigned void
  wchar_t size_t ssize_t ptrdiff_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t
  string vector map unordered_map set pair array queue stack deque FILE`;

const PY_KEYWORDS = `and as assert async await break case class continue def del elif else except finally
  for from global if import in is lambda match nonlocal not or pass raise return try while with yield`;

const PY_TYPES = `bool bytes complex dict float frozenset int list object set str tuple Exception
  ValueError TypeError KeyError IndexError RuntimeError StopIteration None True False self cls`;

const PY_BUILTINS = `abs all any bin callable chr dir divmod enumerate eval filter format getattr hasattr
  hash hex id input isinstance issubclass iter len map max min next oct open ord pow print range repr
  reversed round setattr slice sorted sum super type zip`;

// Verilog-2005 plus the SystemVerilog additions that show up in coursework.
const V_KEYWORDS = `alias always always_comb always_ff always_latch and assert assign assume automatic
  before begin bind bins binsof break case casex casez cell class clocking config const constraint
  context continue cover covergroup coverpoint cross deassign default defparam design disable dist do
  edge else end endcase endclass endclocking endconfig endfunction endgenerate endgroup endinterface
  endmodule endpackage endprimitive endprogram endproperty endsequence endspecify endtable endtask enum
  event expect export extends extern final first_match for force foreach forever fork forkjoin function
  generate genvar highz0 highz1 if iff ifnone ignore_bins illegal_bins import incdir include initial
  inout input inside instance interface intersect join join_any join_none large liblist library local
  localparam macromodule matches medium modport module nand negedge new nmos nor noshowcancelled not
  notif0 notif1 null or output package packed parameter pmos posedge primitive priority program
  property protected pull0 pull1 pulldown pullup pure rand randc randcase randsequence rcmos ref
  release repeat return rnmos rpmos rtran rtranif0 rtranif1 scalared sequence showcancelled signed
  small solve specify specparam static strong0 strong1 struct super supply0 supply1 table tagged task
  this throughout timeprecision timeunit tran tranif0 tranif1 type typedef union unique unsigned use
  var vectored virtual void wait wait_order wand weak0 weak1 while wildcard with within wor xnor xor`;

const V_TYPES = `bit byte chandle event int integer logic longint real realtime reg shortint shortreal
  string time tri tri0 tri1 triand trior trireg wire`;

const set = (s) => new Set(s.split(/\s+/).filter(Boolean));

// Types win over keywords where a word is in both lists (reg, wire, logic, …):
// the type color is the more useful signal when reading HDL.
function langDef(def) {
  for (const t of def.types) def.keywords.delete(t);
  return def;
}

const LANG_DEFS = {
  cpp: langDef({
    keywords: set(CPP_KEYWORDS),
    types: set(CPP_TYPES),
    builtins: new Set(),
    lineComment: '//',
    blockComment: true,
    quotes: ['"', "'"],       // '…' is a char literal in C, close enough to a string
    hash: true,               // #include, #define, …
    tick: false,
    dollar: false,
    number: /^(?:0[xXbB][0-9a-fA-F']+|\d[\d']*(?:\.[\d']*)?(?:[eE][+-]?\d+)?)[uUlLfF]*/,
  }),
  python: langDef({
    keywords: set(PY_KEYWORDS),
    types: set(PY_TYPES),
    builtins: set(PY_BUILTINS),
    lineComment: '#',
    blockComment: false,
    quotes: ['"', "'"],
    triple: true,             // ''' and """ carry across lines
    hash: false,
    tick: false,
    dollar: false,
    number: /^(?:0[xXbBoO][0-9a-fA-F_]+|\d[\d_]*(?:\.[\d_]*)?(?:[eE][+-]?\d+)?)[jJ]?/,
  }),
  verilog: langDef({
    keywords: set(V_KEYWORDS),
    types: set(V_TYPES),
    builtins: new Set(),
    lineComment: '//',
    blockComment: true,
    quotes: ['"'],            // ' belongs to sized literals, never a string
    hash: false,
    tick: true,               // `define, `timescale, …
    dollar: true,             // $display, $finish, …
    // Sized and based literals first (4'b1010, 8'hFF, 'd12), then plain numbers.
    number: /^(?:\d*'[sS]?[bBoOdDhH][0-9a-fA-FxXzZ?_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)/,
  }),
};

// Everything a fence can be labelled with, mapped to the tokenizer that runs it.
// The value doubles as the label shown in the block header.
const LANG_ALIASES = {
  c: 'cpp', h: 'cpp', cc: 'cpp', cpp: 'cpp', 'c++': 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp',
  py: 'python', python: 'python', python3: 'python',
  v: 'verilog', vh: 'verilog', sv: 'verilog', svh: 'verilog',
  verilog: 'verilog', systemverilog: 'verilog',
};

// What the header chip shows, keyed by the raw fence word — "sv" stays "sv"
// rather than being rewritten to "verilog" under the user's fingers.
export function normalizeLang(raw) {
  const key = (raw || '').trim().toLowerCase();
  return LANG_ALIASES[key] || '';
}

export function isKnownLang(raw) {
  return !!normalizeLang(raw);
}

// No language on the fence: guess from the body so a pasted snippet still
// colors. Deliberately conservative — a wrong guess is worse than none.
export function detectLang(lines) {
  const text = lines.join('\n');
  if (/^\s*(?:module|endmodule|always(?:_ff|_comb|_latch)?\s*@|`(?:define|include|timescale)|initial\s+begin)\b/m.test(text)) return 'verilog';
  if (/^\s*(?:#include|#define|using\s+namespace|int\s+main\s*\(|std::)/m.test(text)) return 'cpp';
  if (/^\s*(?:def\s+\w+\s*\(|import\s+\w+|from\s+\w+\s+import|print\s*\(|if\s+__name__)/m.test(text)) return 'python';
  return '';
}

export const CODE_START_STATE = { block: false, str: null };

export function sameState(a, b) {
  return a.block === b.block && a.str === b.str;
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const isIdStart = (c) => /[A-Za-z_]/.test(c);
const isId = (c) => /[A-Za-z0-9_]/.test(c);

// One line of code → highlighted HTML plus the state the next line starts in.
// Pure: the same (line, lang, state) always produces the same markup, which is
// what lets lineNeedsRender() compare a rendered line against its canonical form
// without tearing it down on every keystroke.
export function tokenizeCodeLine(line, lang, stateIn) {
  const def = LANG_DEFS[lang];
  const state = { block: stateIn.block, str: stateIn.str };
  if (!def) return { html: esc(line), state };

  let out = '';
  let i = 0;
  const push = (cls, text) => {
    if (!text) return;
    out += cls ? `<span class="t-${cls}">${esc(text)}</span>` : esc(text);
  };

  // A construct left open by the previous line finishes (or does not) here.
  if (state.block) {
    const end = line.indexOf('*/');
    if (end === -1) { push('com', line); return { html: out, state }; }
    push('com', line.slice(0, end + 2));
    i = end + 2;
    state.block = false;
  } else if (state.str) {
    const end = line.indexOf(state.str);
    if (end === -1) { push('str', line); return { html: out, state }; }
    push('str', line.slice(0, end + state.str.length));
    i = end + state.str.length;
    state.str = null;
  }

  while (i < line.length) {
    const c = line[i];
    const rest = line.slice(i);

    // Preprocessor / compiler directives own the rest of the line up to a comment.
    if (def.hash && c === '#' && !line.slice(0, i).trim()) {
      const m = rest.match(/^#\s*\w*/);
      push('pre', m[0]);
      i += m[0].length;
      // #include <header> — the angle form reads as a string, like the quoted one.
      const inc = line.slice(i).match(/^\s*<[^>]*>/);
      if (inc && /include/.test(m[0])) { push('str', inc[0]); i += inc[0].length; }
      continue;
    }
    if (def.tick && c === '`') {
      const m = rest.match(/^`\w+/);
      if (m) { push('pre', m[0]); i += m[0].length; continue; }
    }
    if (def.dollar && c === '$') {
      const m = rest.match(/^\$\w+/);
      if (m) { push('fn', m[0]); i += m[0].length; continue; }
    }

    // Comments
    if (def.lineComment && rest.startsWith(def.lineComment)) {
      push('com', rest);
      break;
    }
    if (def.blockComment && rest.startsWith('/*')) {
      const end = line.indexOf('*/', i + 2);
      if (end === -1) { push('com', rest); state.block = true; break; }
      push('com', line.slice(i, end + 2));
      i = end + 2;
      continue;
    }

    // Strings. Python's triple quotes are checked first so ''' does not read as
    // an empty '' followed by a stray quote.
    if (def.triple && (rest.startsWith('"""') || rest.startsWith("'''"))) {
      const q = rest.slice(0, 3);
      const end = line.indexOf(q, i + 3);
      if (end === -1) { push('str', rest); state.str = q; break; }
      push('str', line.slice(i, end + 3));
      i = end + 3;
      continue;
    }
    if (def.quotes.includes(c)) {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') { j += 2; continue; }
        if (line[j] === c) { j++; break; }
        j++;
      }
      push('str', line.slice(i, Math.min(j, line.length)));
      i = Math.min(j, line.length);
      continue;
    }

    // Numbers, including Verilog's sized literals (which may start with ').
    if (/[0-9]/.test(c) || (def.tick && c === "'" && /^'[sS]?[bBoOdDhH]/.test(rest))) {
      const m = rest.match(def.number);
      if (m && m[0]) { push('num', m[0]); i += m[0].length; continue; }
    }

    // Identifiers: keyword, type, builtin, call name, or plain.
    if (isIdStart(c)) {
      let j = i;
      while (j < line.length && isId(line[j])) j++;
      const word = line.slice(i, j);
      let cls = '';
      if (def.keywords.has(word)) cls = 'kw';
      else if (def.types.has(word)) cls = 'ty';
      else if (def.builtins.has(word)) cls = 'fn';
      else if (/^\s*\(/.test(line.slice(j))) cls = 'fn';
      push(cls, word);
      i = j;
      continue;
    }

    push('', c);
    i++;
  }

  return { html: out, state };
}
