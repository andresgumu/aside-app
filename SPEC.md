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

1. Smooth transitions and animations between notes
2. Translucent window background (content behind note partially visible)
3. Pomodoro timer and countdown integration
4. Syntax highlighting for inline code/variables/math expressions
5. Two-finger swipe navigation (replace or supplement `Ctrl+Arrow`)

### P2 — Eventually

1. Multi-user scalability (migrate from SQLite to PostgreSQL, auth, cloud sync)
2. First-launch tutorial/onboarding flow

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
- Window position — dropdown: `bottom-right`, `bottom-left`, `top-right`, `top-left`
- Font size — slider or dropdown, range 12–20px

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
