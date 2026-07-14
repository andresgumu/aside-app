// Win32 focus handoff for the summon/dismiss cycle.
//
// When Aside is dismissed via hotkey, the OS window is hidden but Windows does
// NOT reactivate the app the user was in before summoning — the hidden window
// silently keeps foreground status and the caret lands nowhere. (minimize()
// before hide() transfers focus, but leaves the window in a minimized state
// that breaks the next restore()+focus() summon.)
//
// So do what launcher apps do: capture the foreground HWND right before Aside
// takes focus, and hand focus back with SetForegroundWindow on dismiss.
// Windows allows this because at dismiss time Aside IS the foreground process,
// and the foreground process may reassign foreground ownership.
//
// koffi is N-API based (prebuilt, no electron-rebuild step). If it ever fails
// to load, the app degrades to the old behavior instead of crashing.
let user32 = null;
try {
  const koffi = require('koffi');
  const lib = koffi.load('user32.dll');
  user32 = {
    GetForegroundWindow: lib.func('void* __stdcall GetForegroundWindow()'),
    SetForegroundWindow: lib.func('int __stdcall SetForegroundWindow(void* hWnd)'),
    IsWindow: lib.func('int __stdcall IsWindow(void* hWnd)'),
  };
} catch (err) {
  console.error('focus-return disabled (koffi failed to load):', err && err.message);
}

let prevHwnd = null;

// Call before the Aside window is shown/focused (while the user's app is
// still foreground).
function captureForegroundWindow() {
  if (!user32) return;
  try {
    prevHwnd = user32.GetForegroundWindow();
  } catch {
    prevHwnd = null;
  }
}

// Call on dismiss, while Aside still owns foreground. No-op if the captured
// window has since been closed.
function restoreForegroundWindow() {
  if (!user32 || !prevHwnd) return;
  try {
    if (user32.IsWindow(prevHwnd)) user32.SetForegroundWindow(prevHwnd);
  } catch { /* stale handle — nothing to hand focus to */ }
  prevHwnd = null;
}

module.exports = { captureForegroundWindow, restoreForegroundWindow };
