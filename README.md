<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/logo-dark.svg">
    <img src="docs/readme/logo-light.svg" alt="Aside" width="200">
  </picture>
</p>

<h3 align="center">Press Alt+A. Think. Dump. Vanish.</h3>

<p align="center">
  A note window for Windows 11. It slides up from the corner of your screen, even over fullscreen apps, and gives focus back when you hide it.
</p>

<p align="center">
  <a href="https://github.com/andresgumu/aside-releases/releases/latest"><b>Download for Windows</b></a>
  &nbsp;·&nbsp;
  <a href="https://setaside.dev">setaside.dev</a>
  &nbsp;·&nbsp;
  <a href="https://tally.so/r/44yveA">Report a bug</a>
</p>

<p align="center"><sub>Open beta · Windows 11 · about 80 MB · no account</sub></p>

<br>

<p align="center">
  <img src="docs/readme/demo.webp" alt="Aside sliding up over an open book, taking a few notes, and sliding away again" width="100%">
</p>

<br>

It's for the stuff that doesn't deserve a document. A phone number someone reads out mid-call. A task that shows up while you're deep in something else. A timer for a study session. Write it down, use it, delete it.

## Write

Markdown renders as you type. Headings, bullets three levels deep, numbered lists, bold, italic, strikethrough, inline code and checklists. The markers stay hidden, except bold and italic, which show theirs while your cursor is inside. Paste from anywhere and the formatting gets stripped.

<p align="center">
  <img src="docs/readme/note-markdown.png" alt="A note with headings, nested bullets, a numbered list and checkboxes" width="440">
</p>

## Math and code

Wrap math in `$…$`, or `$$…$$` on its own line for a centered block. Click back in and your source comes back exactly as you typed it. Code blocks get syntax highlighting for C, C++, Python, Verilog and SystemVerilog. `Ctrl+Shift+K` drops one in.

<p align="center">
  <img src="docs/readme/note-math.png" alt="A note with typeset equations and a highlighted SystemVerilog block" width="440">
</p>

## Timers

Type `timer study` and press Enter for 55 minutes on and 5 off. `timer read` runs 30. `timer pause`, `timer resume` and `timer stop` do what they say. When time's up the window comes back with a pulse and a chime, even if you'd hidden it.

<p align="center">
  <img src="docs/readme/timer.webp" alt="A study timer counting down in an Aside note" width="100%">
</p>

## Many notes, one window

Keep up to 20 notes. Flip between them with `Ctrl+←` / `Ctrl+→`, a two-finger swipe, or the list that shows when you hover. An empty note deletes itself when you leave it. `Ctrl+F` searches all of them and shows each match in context.

<p align="center">
  <img src="docs/readme/notes.webp" alt="Switching between several notes" width="100%">
</p>

<p align="center">
  <img src="docs/readme/search.png" alt="Searching for dana across three notes" width="440">
</p>

## Make it yours

Light or dark (`Ctrl+Shift+L`), a tint per note, transparency, background patterns and font size. Nine window positions, each with its own hotkey if you want, or hold `Ctrl` and drag it anywhere. `Alt+A` is just the default, rebind it to whatever you like.

<p align="center">
  <img src="docs/readme/settings.webp" alt="The settings panel" width="100%">
</p>

## Shortcuts

| Keys | What it does |
|---|---|
| `Alt+A` | Show / hide |
| `Ctrl+N` | New note |
| `Ctrl+←` / `Ctrl+→` | Previous / next note |
| `Ctrl+F` | Search all notes |
| `Ctrl+B` / `Ctrl+I` | Bold / italic |
| `Tab` / `Shift+Tab` | Indent / outdent |
| `Ctrl+Shift+K` | Code block |
| `Ctrl+Shift+D` | Delete note |
| `Ctrl+Shift+P` | Pin window |
| `Ctrl+Shift+L` | Light / dark |

## Your notes stay on your PC

They live in one SQLite file in your user data folder and never get uploaded. No account, no sync, no analytics.

The app makes one kind of network request: at launch and every 4 hours it asks GitHub if there's a newer release, and downloads it if there is. GitHub sees your IP address, same as visiting the releases page. Nothing about you or your notes is sent. The code is in `src/main/main.js`.

## Installing

Grab the installer from the [releases page](https://github.com/andresgumu/aside-releases/releases/latest). It isn't code-signed yet, so Windows will show "Windows protected your PC" the first time. Click **More info**, then **Run anyway**. If you'd rather not run an unsigned installer, build it yourself:

```bash
git clone https://github.com/andresgumu/aside-app.git
cd aside-app
npm install
npm run rebuild   # rebuilds better-sqlite3 for Electron
npm start
```

You need Windows 11 and Node.js. `npm run dist` builds an installer into `release/`.

Built with Electron, SQLite (better-sqlite3), plain JavaScript, KaTeX and Clash Grotesk.

## About this repo

This is a copy of the private repo I build Aside in, minus the website. The commit history is real. Issues and pull requests are off, but bug reports are very welcome through [the bug form](https://tally.so/r/44yveA).

MIT licensed. See [LICENSE](LICENSE).
