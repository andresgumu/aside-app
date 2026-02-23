# Aside

**Lightweight, dynamic note dumping app for Windows 11.**

---

## Tech Stack

- **Framework:** Electron
- **Storage:** SQLite (local, single-file)
- **Font:** Clash Grotesk (bundled from Fontshare)
- **Platform:** Windows 11

---

## Feature Inventory

### P0 — MVP (must have day 1)

1. **Global hotkey toggle** — show/hide the note window with a configurable hotkey (default: `Alt+A`)
2. **Note creation & deletion** — create (`Ctrl+N`), delete (click `×` button), navigate (`Ctrl+←` / `Ctrl+→`)
3. **Text editing** — plain text input with word wrap and vertical scrolling for long content
4. **Plain text enforcement** — strip all rich text/markdown formatting on paste; raw characters only
5. **Checklists** — typing `[]` renders an interactive checkbox; click to toggle; stored as `[ ]` / `[x]` in plain text
6. **Light/dark mode** — toggle via icon button below the close button
7. **Settings window** — overlay panel for global hotkey binding, light/dark mode, window position, and font size
8. **SQLite persistence** — all notes and settings stored locally

### P1 — Want Soon

1. **Slide transitions** — 200–300ms carousel animation between notes on navigate
2. **Translucent background** — window translucent when unpinned (adjustable 50–100% opacity), fully opaque when pinned
3. **Pomodoro / timer system** — study and read timer modes with inline commands
4. **Math, variables & inline code** — auto-evaluating expressions, scoped variables, backtick code styling
5. **Two-finger swipe navigation** — Precision Touchpad horizontal swipe to supplement `Ctrl+Arrow`
6. **Cross-note search** — `Ctrl+F` search bar with results dropdown across all notes

### P2 — Eventually

1. Multi-user scalability (migrate from SQLite to PostgreSQL, auth, cloud sync)
2. First-launch tutorial/onboarding flow
3. Drag-to-reorder notes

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
- If on an empty note and navigating away (right), the empty note is auto-deleted with a red toast: *"empty note deleted"* (auto-dismiss 2s)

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
- Translucency slider (range 50%–100%, default 85%; only applies when unpinned)
- Window position — dropdown: `bottom-right`, `bottom-left`, `top-right`, `top-left`
- Font size — slider or dropdown, range 12–20px

---

## P1 Feature Specs

### 1. Slide Transitions

- **Duration:** 200–300ms
- **Style:** carousel — current note exits to one side while the next note enters from the opposite side simultaneously
- **Trigger:** any note navigation (`Ctrl+Arrow`, swipe, or search result click)

### 2. Translucent Background

- **Default behavior:** window is translucent when unpinned, fully opaque when pinned
- **Opacity range:** 50%–100%, controlled by a slider in settings (default: 85%)
- **Pin interaction:** when pinned → always 100% opaque; when unpinned → uses the user's slider value
- **Slider:** in settings overlay, updates window opacity in real time as the user drags for live preview
- **Persistence:** slider value saved to database, restored on relaunch
- **Scope:** applies to the entire note window background; text must remain readable in both themes

### 3. Pomodoro / Timer System

#### Commands (typed inline in note content)

| Command        | Action                                      |
|----------------|---------------------------------------------|
| `timer study`  | Start 55-min work session                   |
| `timer read`   | Start 30-min reading session                |
| `timer stop`   | Cancel running timer                        |
| `timer pause`  | Pause current timer (visual pause state)    |
| `timer resume` | Resume paused timer                         |

#### Command Behavior

- Command text is styled **bold** in green when recognized (light green in dark mode, dark green in light mode)
- On `Enter`, the command text **disappears** from the note and the timer starts
- If a timer is already running, `timer study` and `timer read` are **ignored** (no action, no error)
- `timer stop`, `timer pause`, `timer resume` work regardless of which mode started the timer

#### Timer UI

- **6 circles** displayed at the bottom of the note window, next to the position indicator
- Circle outlines match current theme colors
- **Filled circles** = time remaining; circles **drain left-to-right** as time elapses
- Paused state is visually indicated (e.g., circles stop draining, subtle pause icon or opacity change)

#### Study Mode (`timer study`)

1. **Work phase:** 55 minutes — circles drain over the duration
2. **Work ends:** border pulses red subtly, circles refill, toast notification: *"break started"*
3. **Break phase:** 5 minutes — circles drain again
4. **Break ends:** border pulses red, toast with button appears: *"break over — start another session?"* (10s on screen)
5. Clicking the toast button starts a new 55-min work phase
6. If toast is dismissed/ignored, timer ends

#### Read Mode (`timer read`)

1. 30 minutes — circles drain over the duration
2. **Timer ends:** border pulses red. No restart prompt.

#### Edge Cases

- Timer persists across note navigation (it's a window-level feature, not per-note)
- If window is hidden when timer ends, window **reopens** and shows the red border pulse
- Notes remain fully editable while any timer is running

#### Border Pulse

- **Color:** red
- **Style:** subtle but noticeable pulse on the window border (2–3 pulses over ~1.5s)
- Triggers on: work phase end, break end, read timer end

### 4. Math, Variables & Inline Code

#### Auto-Evaluating Math

- Any line containing a standalone math expression auto-evaluates
- Result appears on a **new line directly below**, pushing existing content down
- Result line is visually distinct (e.g., dimmed or secondary color) and not editable
- Supports integers and floating-point (doubles)
- Standard operators: `+`, `-`, `*`, `/`, `(`, `)`, `%`

**Example:**
```
200 + 300
→ 500
```

#### Variables

- Any line matching `name = expression` auto-evaluates and stores the variable
- Variable names: alphanumeric + underscores, must start with a letter
- Variables can reference other variables **defined earlier in the same note**
- **Scoped to a single note** — variables do not cross note boundaries
- When a variable's value changes, all downstream references in the same note re-evaluate
- Result appears on a new line below the assignment

**Example:**
```
rent = 1200
→ 1200
groceries = 400
→ 400
total = rent + groceries
→ 1600
```

#### Inline Code

- Text wrapped in single backticks (`` `like this` ``) renders with:
  - Monospace font (fallback to system monospace)
  - Subtle background highlight
- Purely visual — no execution or evaluation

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

---

## Data Model

### `notes` table

```sql
CREATE TABLE notes (
    id          TEXT PRIMARY KEY,   -- UUIDv4
    content     TEXT NOT NULL DEFAULT '',
    position    INTEGER NOT NULL,   -- 0 = leftmost (oldest)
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