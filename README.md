# Aside

**A lightweight, always-one-hotkey-away note dump for Windows 11.**

Press `Alt+A` anywhere — a small frameless window slides up from the corner of your screen, cursor already in the note. Dump the thought, press `Alt+A` again, and you're back in whatever you were doing. No app switching, no file naming, no friction.

<!-- DEMO VIDEO: drag an .mp4 or .gif onto this line in the GitHub editor and it will embed automatically -->

---

## Why

Sticky notes apps want to be seen; note-taking apps want you to organize. Aside wants to disappear. It's built for the in-between thoughts — the phone number mid-call, the task that arrives while you're deep in something else, the reading timer for a study session. Notes here are meant to be **temporary**: dump, act, delete.

## Features

### Capture
- **Global hotkey toggle** (default `Alt+A`, rebindable) — summon or dismiss from anywhere, even over fullscreen apps. Focus lands directly in the note; dismissing returns focus to where you were.
- **Up to 20 notes**, navigated like a carousel with `Ctrl+←` / `Ctrl+→`, two-finger touchpad swipes, or the hover table of contents. Smooth slide transitions between notes.
- **Auto-cleanup** — navigate away from an empty note and it deletes itself.
- **Cross-note search** — `Ctrl+F` searches every note, with context around each match; click a result to jump straight to it.

### Write
- **Live markdown** — `#` and `##` headings, `-` bullets with 3 indent levels (Tab / Shift+Tab), `**bold**`, `*italic*`, and `` `inline code` `` all render as you type. Markers stay hidden; bold/italic reveal theirs only while your caret is inside.
- **Checklists** — type `[]` for an interactive checkbox; Enter continues the list, Enter on an empty item exits it.
- **Plain-text paste** — formatting from other apps is stripped on paste.

### Focus
- **Pomodoro timers, typed inline** — write `timer study` (55 min + 5 min break) or `timer read` (30 min) in any note and press Enter. A countdown appears in the footer; `timer pause` / `timer resume` / `timer stop` control it. When time's up the window reappears with a border pulse and a chime — even if it was hidden.

### Make it yours
- **Light & dark themes** with a warm bone-and-charcoal palette, plus per-note color tints.
- **9 window positions** (corners, center, halves, thirds) — each bindable to its own global hotkey — or just Ctrl+drag the window anywhere.
- **Pin** to keep it on screen while you work from another window.
- **Window transparency** (50–100%), background patterns, font size, launch-on-startup — all in a compact settings overlay.
- **Note titles** for the few notes you keep around; titled notes ask before deleting.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Alt+A` | Show / hide window (rebindable) |
| `Ctrl+N` | New note |
| `Ctrl+←` / `Ctrl+→` | Previous / next note |
| `Ctrl+F` | Search all notes |
| `Ctrl+B` / `Ctrl+I` | Bold / italic |
| `Tab` / `Shift+Tab` | Indent / outdent bullet |
| `Ctrl+Shift+D` | Delete current note |
| `Ctrl+Shift+P` | Pin / unpin window |
| `Ctrl+Shift+L` | Toggle light / dark |
| `Ctrl+drag` | Move window anywhere |

## Tech

Electron · SQLite (better-sqlite3, local single-file storage) · vanilla JS · Clash Grotesk

Everything is stored locally. No accounts, no sync, no telemetry.

## Run it

```bash
git clone https://github.com/andresgumu/Aside.git
cd Aside
npm install
npm run rebuild   # rebuilds better-sqlite3 for Electron
npm start
```

Requires Windows 11 and Node.js.
