# Aside

**Lightweight, dynamic note dumping app for Windows 11.**

---

## Tech Stack

- **Framework:** Electron
- **Storage:** SQLite (local, single-file)
- **Font:** Clash Grotesk (bundled from Fontshare)
- **Math:** KaTeX (bundled; stylesheet and woff2 fonts copied from `node_modules` into `assets/katex/` by `esbuild.config.js`, so they can never drift from the bundled library — the directory is a build artifact, not committed)
- **Platform:** Windows 11

---

## Feature Inventory

### P0 — MVP (must have day 1)

1. **Global hotkey toggle** — show/hide the note window with a configurable hotkey (default: `Alt+A`)
2. **Note creation & deletion** — create (`Ctrl+N`), delete (click `×` button), navigate (`Ctrl+←` / `Ctrl+→`)
3. **Text editing** — plain text input with word wrap and vertical scrolling for long content
4. **Plain-text paste + live markdown** — paste strips rich formatting; lightweight markdown renders live as you type: `#` / `##` headings, `-` bullets (3 indent levels via Tab), `**bold**`, `*italic*`, `` `code` ``
5. **Checklists** — typing `[]` renders an interactive checkbox; click to toggle; stored as `[ ]` / `[x]` in plain text
6. **Light/dark mode** — toggle via icon button below the close button
7. **Settings window** — overlay panel for global hotkey binding, light/dark mode, window position, and font size
8. **SQLite persistence** — all notes and settings stored locally

### P1 — Want Soon

1. **Slide transitions** — 200–300ms carousel animation between notes on navigate
2. **Translucent background** — toggleable window translucency (85% opacity)
3. **Pomodoro / timer system** — study and read timer modes with inline commands
4. **Inline code & marker hiding** — backtick code styling rendered live; markdown markers hidden (see P1 spec 4)
5. **Two-finger swipe navigation** — Precision Touchpad horizontal swipe to supplement `Ctrl+Arrow`
6. **Cross-note search** — `Ctrl+F` search bar with results dropdown across all notes

### P2 — Eventually

1. Multi-user scalability (migrate from SQLite to PostgreSQL, auth, cloud sync)
2. First-launch tutorial/onboarding flow
3. Drag-to-reorder notes
4. Math & variable **evaluation** — auto-evaluating expressions and note-scoped variables (removed from P1 scope July 2026; revisit if useful). Distinct from LaTeX **typesetting**, which shipped July 2026 — see P1 Feature Spec 7.

---

## UI Behavior Spec

### Window

- **Position:** bottom-right corner of primary display (configurable in settings)
- **Size (tentative):**
  ```
  width:  Math.floor(screen.width * 0.20)
  height: Math.floor(screen.height * 0.50)
  x:      screen.width - windowWidth
  y:      screen.height - windowHeight
  ```
- **Always on top:** appears above fullscreen apps
- **Multi-monitor:** always shown on primary display
- **Focus behavior:** focus-stealing on show (cursor immediately in note); on dismiss, focus returns to the previously active window

### Notes

- Notes are ordered left (oldest) to right (newest)
- New notes are appended to the rightmost end via `Ctrl+N`
- Notes are empty by default and immediately editable on creation
- No formal naming — notes are meant to be temporary dump-and-delete
- Last active note is remembered and shown first on next toggle
- Max **20 notes**; attempting to create a 21st shows a red toast: *"max notes reached"* (auto-dismiss 2s)

### Navigation

- `Ctrl+←` / `Ctrl+→` to move between notes
- Navigating away from an empty note (**either direction**) auto-deletes it with a red toast: *"empty note deleted"* (auto-dismiss 2s)
  - Only notes that were already empty on arrival are auto-deleted — a note the user cleared during the current visit survives
  - Titled notes are never auto-deleted

### Deletion

- Manual via `×` button in top-right corner of note window
- On deletion: land on left neighbor (`currentIndex - 1`), or stay at index 0 if deleting the leftmost note
- Cannot delete the last remaining note
- Auto-delete: empty notes are deleted when navigated away from

### Checklists

- Typing `[]` renders an interactive checkbox inline
- Click the checkbox to toggle checked/unchecked
- Internal storage: `[ ]` (unchecked) / `[x]` (checked) in plain text content

### Color Scheme

| Element    | Dark Mode                | Light Mode                |
|------------|--------------------------|---------------------------|
| Background | Dark gray                | Warm bone/tan white       |
| Text       | Warm bone/tan white      | Dark gray                 |

### Controls Layout

- **Top-right:** `×` (delete note)
- **Below `×`:** Light/dark mode toggle (small icon with mode indicator animation)

### Settings Window (overlay on note window)

- Global hotkey binding (default: `Alt+A`)
- Light/dark mode toggle
- Translucency toggle (default: off)
- Window position — dropdown: `bottom-right`, `bottom-left`, `top-right`, `top-left`
- Font size — slider or dropdown, range 12–20px

---

## P1 Feature Specs

### 1. Slide Transitions

- **Duration:** 200–300ms
- **Style:** carousel — current note exits to one side while the next note enters from the opposite side simultaneously
- **Trigger:** any note navigation (`Ctrl+Arrow`, swipe, or search result click)

### 2. Translucent Background

- **Opacity:** 85% (15% transparent)
- **Toggle:** in settings overlay (default: off)
- **Scope:** applies to the entire note window background
- **Independent of pin state** — translucency setting does not change based on whether the window is pinned

### 3. Pomodoro / Timer System

#### Commands (typed inline in note content)

| Command        | Action                                      |
|----------------|---------------------------------------------|
| `timer study`  | Start work session (default 55 min + 5 min break) |
| `timer read`   | Start reading session (default 30 min)     |
| `timer <name>` | Start a user-defined custom timer           |
| `timer stop`   | Cancel running timer                        |
| `timer pause`  | Pause current timer (visual pause state)    |
| `timer resume` | Resume paused timer                         |

Durations are editable and custom timers are managed in **Settings → Timer Customization**: built-in study/read durations (and the study break length) are adjustable; custom timers are one-word commands with a duration (1–600 min, simple countdown, no break) and can be removed with an ×. Built-ins can't be removed. Config persists in the `timers` settings key; `stop`/`pause`/`resume` are reserved words.

#### Command Behavior

- Command text is styled **bold** in green when recognized (light green in dark mode, dark green in light mode)
- On `Enter`, the command text **disappears** from the note and the timer starts
- If a timer is already running, `timer study` and `timer read` are **ignored** (no action, no error)
- `timer stop`, `timer pause`, `timer resume` work regardless of which mode started the timer

#### Timer UI

- `mm:ss` countdown at the bottom of the note window, next to the position indicator (separated by a divider)
- Countdown colors match the current theme
- Paused state is visually indicated (dimmed countdown)

#### Study Mode (`timer study`)

1. **Work phase:** 55 minutes — countdown ticks down
2. **Work ends:** border pulses red subtly, chime plays, toast: *"study session ended — break started"* (4s)
3. **Break phase:** 5 minutes — countdown restarts
4. **Break ends:** border pulses red, chime plays, toast with button appears: *"break over — start another session?"* (10s on screen)
5. Clicking the toast button starts a new 55-min work phase
6. If toast is dismissed/ignored, timer ends

#### Read Mode (`timer read`)

1. 30 minutes — countdown ticks down
2. **Timer ends:** border pulses red, chime plays, toast: *"reading session complete"*. No restart prompt.

#### Edge Cases

- Timer persists across note navigation (it's a window-level feature, not per-note)
- If window is hidden when a timer phase ends, the window **reopens** and shows the red border pulse (a system-notification alternative was tried July 2026 and reverted — it couldn't carry the repeat choice)
- Non-break timers (read + customs) end with a *"`<cmd>` session complete — repeat?"* toast carrying ✓ / ✕ buttons (5s on screen); ✓ restarts the same timer
- Notes remain fully editable while any timer is running

#### Border Pulse

- **Color:** red
- **Style:** subtle but noticeable pulse on the window border (2–3 pulses over ~1.5s)
- Triggers on: work phase end, break end, read timer end

### 4. Inline Code & Live Markdown Markers

> Math and variable *evaluation* were removed from this milestone (July 2026) — tried, but not useful enough day-to-day. The idea lives on in P2. LaTeX *typesetting* is a separate feature and did ship — see spec 7 below.

#### Inline Code

- Text wrapped in single backticks (`` `like this` ``) renders with:
  - Monospace font (fallback to system monospace)
  - Subtle background highlight, bold weight
- Renders **live while typing** — completing the second backtick formats immediately
- The backtick markers are **never visible**, even with the caret inside the code span
- One `→` from inside leaves the span; one `←` from the right enters it (caret never gets stuck in the hidden-marker dead zones)
- Deleting all of a span's visible content dissolves the span, hidden markers included
- Purely visual — no execution or evaluation

#### Bold / Italic Marker Hiding

- `**bold**` and `*italic*` render live; the `**` / `*` markers are hidden
- Markers appear (dimmed) only while the caret is inside the formatted text, as a signal of how it's formatted; they hide again when the caret leaves
- `Ctrl+B` / `Ctrl+I` also work on selections

### 5. Two-Finger Swipe Navigation

- **Horizontal two-finger swipe** on Precision Touchpad devices triggers note navigation
- Swipe left → next note (rightward); swipe right → previous note (leftward)
- Supplements `Ctrl+←` / `Ctrl+→` (does not replace)
- **Graceful degradation:** on non-Precision Touchpad hardware, swipe is silently unavailable; keyboard navigation still works
- Swipe triggers the same slide transition animation as keyboard navigation

### 6. Cross-Note Search

#### Trigger

- `Ctrl+F` opens a search bar at the **top of the note window**
- Smooth fade-in animation on open, fade-out on close
- `Escape` closes the search bar

#### Results

- Results appear as a **dropdown list below the search bar**
- Each result shows:
  - **Highlighted match text**
  - ~2 words of context on each side (not highlighted)
  - Clear visual separation between results
- Results span **all notes** (not just the current note)
- Clicking a result navigates to that note and scrolls to / highlights the match
- The results list scrolls past ~220px with a **minimal 4px hairline scrollbar** (8px track, transparent, thumb inset via a transparent border; 6px/3px in compact mode) that darkens on list hover and again on thumb hover. Scrollbars are hidden everywhere else in the app — this one stays visible as the affordance that more results exist below (July 2026)

### 7. LaTeX Math (July 2026)

Typesetting only — rendering notation, not evaluating it. Powered by KaTeX, bundled
locally (no network, no TeX install).

#### Syntax

- Inline: `$E=mc^2$` renders within the sentence
- Display: a line that is **only** `$$…$$` renders centred on its own line, in KaTeX
  display mode (full-size integrals, sums, fractions). Single-line only
- A formula is recognised only when the closing `$` is on the same line, the content
  is non-empty, and there is no space just inside either delimiter — so
  `I paid $5 and $10` stays plain text. `\$` forces a literal dollar sign

#### Fold / unfold behavior

- A formula renders as typeset math whenever the caret is **not strictly inside** it
- Typing the closing `$` leaves the caret *at* the delimiter, not inside it, so the
  formula typesets the instant it is complete
- The caret can rest at either delimiter with the formula still typeset
- **Opening it again:** one `←` from its right edge, one `→` from its left edge, or a
  click. The caret lands just inside — at the end of the source coming from the right,
  at the start coming from the left. A folded formula is a single atom with no interior
  caret positions, so this is an explicit keydown interception (`handleMathArrow`),
  mirroring how `←` enters a bold span
- Arrowing past either delimiter closes it again
- Only the formula the caret is inside unfolds — other formulas on the same line stay
  typeset
- **At most one formula is ever open.** Going straight from one to another closes the
  first, whether they share a line or not. Clicking a formula does not move the caret
  (it is `contenteditable="false"`), so no `selectionchange` fires — `openMathAt` folds
  the previously open line itself rather than relying on the caret-driven pass
- While unfolded, the source shows in bold monospace with the `$` delimiters dimmed

#### Display-math lines are atomic

A `$$…$$` line offers no caret position except inside the formula source while it is
being edited. The rest of the line — the formula and the padding above and below it —
bounces the caret to a neighbouring line (`redirectCaretOffMathBlock`). Without this,
the caret could rest at the end of the line and typing would run past the closing
`$$`, so the line no longer matched the block pattern and collapsed back into inline
math with the stray delimiters visible.

Consequences, all intended:

- Arrowing or clicking out of a display formula lands on the next line, ready to type
- A display formula at the end of the note gets an empty line created below it, so
  there is somewhere to continue writing
- Two display formulas back to back get an empty line created between them
- Direction of travel comes from `lastCaretPos`, the same signal `fixCaretDeadZone`
  uses — compared against the *current* caret, not the line, so editing a formula and
  then arrowing out of it reads as forward motion rather than backward
- Invalid or half-typed LaTeX simply displays as the plain text that was typed. There
  is no error state — commands are incomplete for most of the time they are being typed

#### Implementation notes

- Stored as plain `$…$` text like every other markdown construct, so notes stay
  portable and `.md` export and `Ctrl+F` search work unchanged
- A folded formula is one atomic `contenteditable="false"` span carrying its source in
  `data-tex`, the same pattern `a.md-link` uses for `data-url`; the caret steps over it
  in a single arrow press
- KaTeX renders with `output: 'html'` (no MathML) and is memoized by source string, so
  the per-keystroke line re-render never re-typesets an unchanged formula
- `lineNeedsRender` compares lines with formulas emptied out, so KaTeX's markup never
  enters the diff — otherwise the browser's re-serialization would never match and
  every keystroke would rebuild the line

---

## Shipped Additions (beyond the original spec)

Features implemented along the way. **Rule: whenever a new feature ships, document it here (or in the relevant section above).**

### Notes
- **Note titles** — rename via the pencil icon in the table of contents; titled notes show their title next to the relative timestamp and require a **second delete click within 3s** to confirm deletion
- **Table of contents** — hover the `n / N` position indicator to open a note list overlay (title, relative age, jump-to, rename)
- **Note tints** — per-note background tint (red/blue/green/purple/amber) via the palette button
- **Relative timestamps** — "just now", "5m ago", "yesterday", … in the top-right
- **Headings** — `# ` and `## ` line prefixes convert live to styled headings; Backspace at line start reverts
- **Bullet levels** — Tab / Shift+Tab indent and outdent bullets across 3 levels
- **Checklist auto-continue** — Enter on a checklist line starts the next one; Enter on an empty checklist line exits checklist mode
- **Clickable links** — any pasted/typed `http(s)://` URL renders as a compact "link" chip (full URL in the hover title); clicking opens the default browser via the main process. Note text stores the full URL; the chip is atomic for caret/deletion purposes (July 2026)
- **Strikethrough** — `~~text~~` with caret-aware hidden markers, same machinery as bold/italic; legacy `<s>`/`<del>` tags tolerated (July 2026)
- **Numbered lists** — `1. ` + space starts a list; the number renders as a green atomic marker with hanging indent, Enter auto-continues with the next number (Enter on an empty numbered line exits), backspace after the number strips it. No auto-renumbering on reorder (July 2026)
- **Empty marker pairs render** — typing `` `` ``, `****`, or `~~~~` renders the empty formatted area with the caret placed inside it, so "type markers, then fill in" works; ArrowRight exits past the closing marker (July 2026)
- **Word count** — live count bottom-left in the footer; Window & Controls toggle (`show_word_count`, default on) (July 2026)
- **LaTeX math** — `$…$` inline and `$$…$$` display, typeset live by bundled KaTeX. A formula renders whenever the caret is not strictly inside it, so the closing `$` typesets it immediately and one `←` (or a click) reopens the source. Stored as plain `$…$` text; each formula counts as one word. Full behavior in P1 Feature Spec 7 (July 2026)
- **Code blocks with syntax highlighting** (July 2026) — ` ```lang ` plus Enter opens a block, closes it, and drops the caret inside. `Ctrl+Shift+K` does the same at the caret. Languages: C/C++ (`c`, `cpp`, `h`, …), Python (`py`, `python`), Verilog and SystemVerilog (`v`, `sv`, `verilog`, `systemverilog`). A fence with no language is guessed from the body, and the guess shows in the header as CSS content so the note keeps exactly the fence that was typed.
  - **Structure.** A block is N consecutive `.line` divs, not a wrapper element: one canonical line is always one direct child of `#editor`, and caret math, serialization and the slide animation all depend on that. The card look (shared background, rounded ends, header chip) is CSS on the individual lines. The fence lines keep their ` ``` ` in the class rather than the DOM, exactly like a heading's `# `, and `blockPrefix()` puts it back on serialization.
  - **Highlighting** is a hand-rolled lexer in `src/renderer/highlight.js`, not a library: it emits one line of HTML at a time and carries a state object forward, which is what lets `/* … */` and `''' … '''` span lines the editor renders separately. Lexical only, so `std::vector` colors as a name rather than a type. Token colors are a warm palette tuned to the theme, one cool hue for calls.
  - **Editing.** Enter carries the indentation forward and adds a step after `{`, `(` or `begin` (after `:` in Python); typing `}` alone on a line pulls it back one step; Tab and Shift+Tab move by two spaces instead of stepping a bullet; nothing else renders inside a block, so a line of code that reads like a timer command or a bullet stays code. A hover copy button puts the block body, without fences, on the clipboard.
  - **Narrow windows.** Below 640px the block shows 5 sharp rows, fades the next two and hides the rest, with a pill on the closing fence reading "open wider · N lines" that switches the window to the center preset. A block the caret is in never folds, because blurring text while it is being edited is worse than not folding. Blocks under 8 rows never fold at all.
  - **Long lines** scroll rather than wrap, since column alignment is most of what makes code readable. Each line is its own scroll container (no wrapper to scroll), so `resetCodeScroll()` returns the inactive lines to column zero and the block reads as one aligned surface at rest.
  - **Cost.** Typing inside a block re-renders the whole block, which is what keeps the fade rows, the language guess and the carry state consistent. Measured at ~4.8ms per keystroke in a 163-line note with a 40-line block; a line outside any block pays a regex and nothing else.

### Window & hotkeys
- **9 position presets** — 4 corners, center, left/right half, left/right third (spec originally had 4)
- **Per-preset global hotkeys** — bind a global shortcut to any position preset
- **Quick action hotkeys** — global shortcuts for Quick Settings, Quick Pin, Next Note, Previous Note
- **Hotkey clear buttons** — a small × next to bound preset shortcuts removes the binding; the global toggle can never be unbound (always has a key, default `Alt+A`)
- **Pin** — keeps the window visible on focus loss and fully opaque (`Ctrl+Shift+P` in-app). A green bar along the top edge marks the pinned state; light mode uses the darker `--tertiary` green at higher opacity with a tighter glow, since a soft halo only reads against a dark background (July 2026)
- **Ctrl+drag** — hold Ctrl and drag anywhere to reposition the window; choosing a preset clears the custom position
- **Taskbar padding toggle** — extra bottom offset above the taskbar
- **Launch on startup toggle** — registers/unregisters the app to start with Windows (default on). Packaged builds only; the login-item path is pre-quoted because Electron writes the Run registry value unquoted, which silently broke startup for install paths containing spaces (fixed July 2026)
- **Opacity slider** — 50–100% window transparency (replaces the on/off translucency toggle)
- **Background patterns** — dots / lines / grid / none behind the editor
- **In-app shortcuts** — `Ctrl+Shift+D` delete note, `Ctrl+Shift+L` toggle theme, `Ctrl+Shift+P` toggle pin, `Ctrl+Shift+K` insert code block
- **First-run defaults (July 2026)** — font 16px, taskbar padding off, `Alt+P` bound to Quick Pin, window 97% opaque; the settings slider reads as transparency (0–50%, 3% default) while the stored `opacity` setting is unchanged
- **Focus returns on dismiss** — on summon, the foreground window's HWND is captured (Win32 via koffi, `src/main/focusReturn.js`); on hotkey dismiss, focus is handed back with `SetForegroundWindow` before `hide()`, so the cursor lands back where it was. `hide()` alone left the hidden window owning foreground; `minimize()`+`hide()` returned focus but broke re-summoning. Blur dismiss (clicking another app) skips the handoff. Degrades to old behavior if koffi fails to load (July 2026)
- **Timer Customization settings tab** — concise usage blurb, editable durations for built-in timers, add/remove custom timer commands; collapsed by default in single-column (corner) layouts (July 2026)
- **Single-instance lock** — a second launch surfaces the existing window
- **System tray icon** — Aside lives in the notification-area tray (the app has no taskbar presence): left-click toggles the window like the global hotkey, right-click offers Open Aside / Quit Aside — the supported way to quit without Task Manager; tooltip shows the current toggle hotkey (July 2026)
- **Visible on all virtual desktops** — the window is created as a tool window (`type: 'toolbar'` → `WS_EX_TOOLWINDOW`), which Windows Task View doesn't manage, so a pinned note stays on-screen when switching virtual desktops and the hotkey summons it on whichever desktop is active. Electron's `setVisibleOnAllWorkspaces` is a no-op on Windows, so the style bit is the mechanism. Side effect: the window no longer appears in Alt+Tab — acceptable since it has no taskbar presence and is hotkey-summoned (July 2026)
- **App version in settings** — "Aside vX.Y.Z" shown at the bottom of the settings panel, read from package.json via `app.getVersion()` over IPC (July 2026)
- **Legal links in settings** — Privacy Policy and Terms of Use links on the right of the settings footer, opened in the default browser via `openExternal` (July 2026)
- **Pin accent is theme green** — `--accent-pin` follows `--secondary` (was gold), coloring the pinned top-edge glow and pin button hover (July 2026)
- **Settings tab strip in corner layouts** — replaces the accordion: horizontal tabs (Appearance · Window & Controls · Timers) show one category at a time in a single column; wide layouts keep the sidebar, and the active category persists when the layout switches (July 2026)

### Data & onboarding
- **Welcome note** — seeded once per install (versioned `welcome_seeded_v2` flag; an untouched older welcome is retired on reseed): demos headings, bullets, checklists, inline styles, timers, positioning; states local-only storage, the 30-day deleted-note window, and links to the site and bug form (July 2026)
- **Data settings tab** — Export All Notes (folder picker → one `.md` per note in a dated subfolder, named from title/first line) and Recently Deleted (up to 20 soft-deleted notes with Restore) with explainer blurbs (July 2026)
- **30-day purge** — soft-deleted notes older than 30 days are hard-deleted at startup (July 2026)
- **Permanent delete from Recently Deleted** — a muted red `×` right of each row's Restore button hard-deletes that note ahead of the 30-day window. Irreversible, so it takes a **second click within 3s** to confirm (the × fills solid red while armed), mirroring the titled-note delete confirmation; arming a different row disarms the previous one. Backed by `notes:purge`, whose `DELETE` is scoped to `deleted_at IS NOT NULL` so a live note can never be destroyed through this path (July 2026)
- **Shortcut cheat sheet** — keyboard button in the hamburger menu (below the color picker) opens a glass overlay listing global hotkeys (only bound ones), in-app shortcuts, timer commands, and markdown syntax; rebuilt from live state on every open so custom keybinds/timers stay current (July 2026)
- **LaTeX cheat sheet** — the cheat sheet overlay now opens with a tab strip (`Shortcuts` / `LaTeX`) in place of its title. The LaTeX tab lists 54 commands in six groups (structure, logic, sets, relations and operators, lowercase and uppercase Greek). Each row shows the typeset symbol, its name, and the command; symbols with two spellings (`\le` / `\leq`, `\neg` / `\sim`) show both chips on one row, and variants that render differently (`\epsilon` / `\varepsilon`) get their own row. Previews go through the editor's `renderMath()`, so what the sheet shows is what a note produces, and a command KaTeX can't typeset falls back to its source text. The tab strip is sticky so the long list can be scrolled without losing it; the footer button always opens on Shortcuts (July 2026)
- **Auto-update** — packaged builds check the aside-releases GitHub feed on launch and every 4h via electron-updater, download in the background, and show a "restart to update" toast; installing is silent NSIS + relaunch. Dev runs skip it (`app.isPackaged`) (July 2026)
- **Release notes popup** — after an update, a glass panel (same treatment as the cheat sheet) lists what changed, newest version first, with `New` / `Fixed` groups. Notes live in `src/renderer/changelog.json`, inlined into the bundle by esbuild — nothing is fetched, and because a build ships the notes for every version up to its own, a user several versions behind simply gets several sections (capped at 5, then "…plus N earlier updates"). Shows every entry in `(last_seen_version, current]`, compared numerically so `0.3.10` outranks `0.3.9`. Fires on launch, or on the next summon if the window was hidden; **suppressed for the session once the user has typed**, and `last_seen_version` is only recorded when the panel actually opens, so suppressed notes reappear next session. A missing `last_seen_version` (fresh install, or an upgrade from before this existed) records the version silently and shows nothing. The panel takes focus on its dismiss button and swallows keys, so nothing leaks into the note underneath. `scripts/release.ps1` refuses to build a version with no changelog entry (July 2026)
- **Update download progress** — a 3px green bar on the window's bottom edge tracks the download (`download-progress` → `update-progress`, forwarded on whole-percent steps), opened by a "downloading Aside vX.Y.Z — keep Aside open" toast so a slow connection doesn't look like nothing is happening. Fills to 100% and retracts into the existing "restart to update" toast; a failed/aborted download retracts it silently. Main caches the state and the renderer re-reads it via `update:getState` on init, since the launch check can start downloading before the UI's listeners exist (July 2026)

### Storage
- **Canonical note format is plain text** (markdown-ish). Rows written by older versions as raw editor HTML are migrated to text the first time they're viewed.

### Website
- **llms.txt** — agent-readable product summary served at `/llms.txt` (from `site/public/`, unlinked in the UI): what Aside is, key facts, download/pages/support links. Note: Cloudflare's managed robots.txt (dashboard AI-crawler blocking, not in this repo) disallows major AI bots and must be relaxed there for agents to read the site (July 2026)
- **Landing page** — static Astro site in `site/` (independent of the app: own package.json, deploys anywhere static files are served; see `site/README.md`). Ports the Claude Design "Aside Landing" mockup: animated hero (Alt+A keycaps, ghost notes, live pomodoro countdown), six feature sections with scroll-driven dark/light theme switching, CTA, shortcut-grid footer. Draft `/privacy` and `/terms` pages (marked for review). Download buttons and the Tally bug-report link are placeholders wired to constants in `site/src/consts.js` (July 2026)

---

## Data Model

### `notes` table

```sql
CREATE TABLE notes (
    id          TEXT PRIMARY KEY,   -- UUIDv4
    content     TEXT NOT NULL DEFAULT '',  -- canonical plain text (markdown-ish)
    position    INTEGER NOT NULL,   -- 0 = leftmost (oldest)
    tint        TEXT,               -- red|blue|green|purple|amber | NULL
    title       TEXT,               -- optional user title | NULL
    created_at  TEXT NOT NULL,      -- ISO 8601
    updated_at  TEXT NOT NULL,      -- ISO 8601
    deleted_at  TEXT                -- ISO 8601 | NULL (soft delete)
);

CREATE INDEX idx_notes_position ON notes(position) WHERE deleted_at IS NULL;
```

### `settings` table

```sql
CREATE TABLE settings (
    key     TEXT PRIMARY KEY,   -- e.g., "global_hotkey", "theme", "window_position"
    value   TEXT NOT NULL       -- JSON-encoded value
);
```

### Runtime Model

```typescript
let notes: Note[] = [];        // ordered array, index 0 = oldest (leftmost)
let currentIndex: number = 0;

// Operations:
// Navigate left:  currentIndex = Math.max(0, currentIndex - 1)
// Navigate right: currentIndex = Math.min(notes.length - 1, currentIndex + 1)
// Create:         notes.push(newNote); currentIndex = notes.length - 1
// Delete:         if (notes.length > 1) { notes.splice(currentIndex, 1); currentIndex = Math.max(0, currentIndex - 1) }
```