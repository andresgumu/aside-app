# Aside

**A note window that stays out of your way. Windows 11.**

[setaside.dev](https://setaside.dev) · [Download](https://github.com/andresgumu/aside-releases/releases/latest)

Press `Alt+A` anywhere and a small frameless window slides up from the corner, cursor already in the note. Type the thing. Press `Alt+A` again and you're back where you were, focus and all. No app to switch to, no file to name.

It's built for thoughts that don't deserve a document. The phone number mid-call. The task that shows up while you're deep in something else. Notes here are meant to be temporary: dump it, do it, delete it.

## This is the source for the app you can download

The installer on the [releases page](https://github.com/andresgumu/aside-releases/releases) is built from this repo. It isn't code-signed yet, so Windows SmartScreen will warn you the first time. If you'd rather not trust an unsigned binary, build it yourself from these files with the steps below.

## Features

### Capture
- **Global hotkey** (default `Alt+A`, rebindable). Works over fullscreen apps. Dismissing returns focus to wherever you were.
- **Up to 20 notes** in a carousel. `Ctrl+←` / `Ctrl+→`, two-finger swipe, or the hover table of contents.
- **Auto-cleanup.** Navigate away from an empty note and it deletes itself.
- **Cross-note search** with `Ctrl+F`, showing context around each match.

### Write
- **Live markdown.** Headings, bullets with 3 indent levels, bold, italic, inline code. Markers stay hidden. Bold and italic show theirs only while your caret is inside.
- **LaTeX math.** Wrap it in `$…$`, or `$$…$$` on its own line for a centered block. Click back in and your source returns exactly as typed.
- **Code blocks** with syntax highlighting.
- **Checklists.** Type `[]` for a checkbox. Enter continues the list, Enter on an empty item exits.
- **Plain-text paste.** Formatting from other apps gets stripped.

### Focus
- **Pomodoro timers, typed inline.** Write `timer study` (55 min, 5 min break) or `timer read` (30 min) and press Enter. `timer pause`, `timer resume`, `timer stop` control it. When time's up the window comes back with a pulse and a chime, even if it was hidden.

### Make it yours
- Light and dark themes, plus per-note color tints.
- 9 window positions, each bindable to its own hotkey. Or `Ctrl+drag` it anywhere.
- Pin it to keep it visible while you work elsewhere.
- Transparency, background patterns, font size, launch on startup.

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

## What leaves your machine

Your notes live in one SQLite file in your user data folder. They never get uploaded. There are no accounts, no sync, no analytics, and no telemetry.

The app does make one kind of network request: it asks GitHub whether a newer release exists, at launch and every 4 hours after, and downloads it automatically when there is one. That request tells GitHub your IP address, the same as visiting the releases page in a browser. It sends nothing about you or your notes. The code is in `src/main/main.js`.

## Build it yourself

```bash
git clone https://github.com/andresgumu/aside-app.git
cd aside-app
npm install
npm run rebuild   # rebuilds better-sqlite3 against Electron
npm start
```

Needs Windows 11 and Node.js. `npm run dist` produces an installer in `release/`.

## Tech

Electron, SQLite via better-sqlite3, vanilla JS, KaTeX, Clash Grotesk.

## Notes on this repo

This is a filtered mirror of the private repo the app is developed in, with the marketing website removed. Commit history is real and preserved. Issues and pull requests are closed, but bug reports are very welcome at [the bug form](https://tally.so/r/44yveA).

## License

MIT. See [LICENSE](LICENSE).
