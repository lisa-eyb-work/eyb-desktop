'use strict';

/* Windows desktop placement.

   macOS has a window type for the desktop (`type: 'desktop'`). Windows does not,
   and Electron does not expose one, so the scene window is reparented into the
   window Explorer keeps behind the desktop icons: a `WorkerW` sibling of the
   window that holds `SHELLDLL_DefView`. That is what Windows wallpaper apps do,
   and it needs a call into user32.dll, which koffi provides without a compiler.

   Everything here is best-effort and nothing throws. If koffi is missing, or
   Explorer has no WorkerW (a locked-down session, Explorer not running, a build
   run on a machine with no shell), the window stays the normal bottom-most window
   it already was, and `status()` says why. */

const GWL_STYLE = -16;
const WS_CHILD = 0x40000000;
const SWP_NOACTIVATE = 0x0010;
const SWP_FRAMECHANGED = 0x0020;
const SWP_SHOWWINDOW = 0x0040;
const HWND_BOTTOM = 1n;
const SMTO_NORMAL = 0x0000;
const WM_SPAWN_WORKERW = 0x052c;

let api = null;
let loadError = null;
let structs = null;
let status = { attached: false, host: null, reason: 'not tried' };
let watched = null;      /* { win, target, host, timer } */
let retryTimer = null;

function load() {
  if (api || loadError) return api;
  try {
    const koffi = require('koffi');
    /* koffi's exports map hides package.json, so a version read must not be able
       to take the whole load down with it (it did, on the first Windows build). */
    let koffiVersion = 'unknown';
    try { koffiVersion = require('koffi/package.json').version; } catch (e) { /* exports map */ }
    const user32 = koffi.load('user32.dll');
    structs = {
      RECT: koffi.struct('EYBWin32Rect', { left: 'long', top: 'long', right: 'long', bottom: 'long' })
    };
    api = {
      version: koffiVersion,
      FindWindowW: user32.func('uint64 FindWindowW(str16 lpClassName, str16 lpWindowName)'),
      FindWindowExW: user32.func('uint64 FindWindowExW(uint64 hWndParent, uint64 hWndChildAfter, str16 lpszClass, str16 lpszWindow)'),
      SendMessageTimeoutW: user32.func('intptr_t SendMessageTimeoutW(uint64 hWnd, uint32 Msg, uint64 wParam, intptr_t lParam, uint32 fuFlags, uint32 uTimeout, void *lpdwResult)'),
      SetParent: user32.func('uint64 SetParent(uint64 hWndChild, uint64 hWndNewParent)'),
      SetWindowPos: user32.func('int SetWindowPos(uint64 hWnd, uint64 hWndInsertAfter, int X, int Y, int cx, int cy, uint32 uFlags)'),
      GetClientRect: user32.func('int GetClientRect(uint64 hWnd, _Out_ EYBWin32Rect *lpRect)'),
      GetWindowRect: user32.func('int GetWindowRect(uint64 hWnd, _Out_ EYBWin32Rect *lpRect)'),
      GetWindowLongPtrW: user32.func('intptr_t GetWindowLongPtrW(uint64 hWnd, int nIndex)'),
      SetWindowLongPtrW: user32.func('intptr_t SetWindowLongPtrW(uint64 hWnd, int nIndex, intptr_t dwNewLong)'),
      GetParent: user32.func('uint64 GetParent(uint64 hWnd)'),
      IsWindow: user32.func('int IsWindow(uint64 hWnd)')
    };
  } catch (e) {
    loadError = (e && e.message) || String(e);
    api = null;
  }
  return api;
}

/* Every top-level WorkerW, plus Progman, with its screen rect. Explorer creates
   one wallpaper WorkerW per monitor on Windows 10 and later, so the window for a
   display is the one whose rect covers that display's top-left corner. */
function hosts(a) {
  const list = [];
  const progman = a.FindWindowW('Progman', null);
  if (progman) {
    /* Ask Progman to spawn the wallpaper WorkerW. Harmless when it already did. */
    try { a.SendMessageTimeoutW(progman, WM_SPAWN_WORKERW, 0n, 0n, SMTO_NORMAL, 1000, null); } catch (e) { /* older shells */ }
    list.push({ hwnd: progman, kind: 'Progman', rect: rect(a, progman, true) });
  }
  let hwnd = 0n;
  let guard = 0;
  while (guard++ < 64) {
    hwnd = a.FindWindowExW(0n, hwnd, 'WorkerW', null);
    if (!hwnd) break;
    list.push({ hwnd: hwnd, kind: 'WorkerW', rect: rect(a, hwnd, false) });
  }
  return list;
}

function num(v) {
  /* koffi hands pointer-sized integers back as BigInt and struct fields as
     numbers; this makes either usable without mixing the two. */
  if (typeof v === 'bigint') return Number(v);
  return Number(v) || 0;
}

function rect(a, hwnd, client) {
  try {
    /* The out struct is filled in the object that is passed in; the call itself
       returns the Win32 BOOL, not the rect. */
    const r = {};
    const ok = client ? a.GetClientRect(hwnd, r) : a.GetWindowRect(hwnd, r);
    if (!ok) return null;
    const width = num(r.right) - num(r.left);
    const height = num(r.bottom) - num(r.top);
    if (!(width > 0) || !(height > 0)) return null;
    return { x: num(r.left), y: num(r.top), width: width, height: height };
  } catch (e) {
    return null;
  }
}

function contains(r, x, y) {
  return !!r && x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height;
}

/* The wallpaper host is the WorkerW that has the icon view (SHELLDLL_DefView) as
   a child; the one we can parent to is the next WorkerW after it. What matters
   more than the ordering is size: a session with no real shell (a CI runner, a
   service account) still has WorkerW windows, but they are small tool windows, and
   parenting the scene into one of those would put it in a 136x39 box. So a
   candidate has to cover the display it is meant for, and when nothing does, we
   attach nothing and say so. */
function pick(a, list, display) {
  const workers = list.filter((h) => h.kind === 'WorkerW');
  const scale = display ? (display.scaleFactor || 1) : 1;
  const expected = display
    ? { x: Math.round(display.bounds.x * scale), y: Math.round(display.bounds.y * scale), width: Math.round(display.bounds.width * scale), height: Math.round(display.bounds.height * scale) }
    : null;
  const needed = expected ? expected.width * expected.height * 0.5 : 320 * 200;
  const big = (h) => !!h.rect && h.rect.width * h.rect.height >= needed;

  const shell = workers.find((h) => big(h) && a.FindWindowExW(h.hwnd, 0n, 'SHELLDLL_DefView', null));
  const full = workers.filter(big).sort((x, y) => (y.rect.width * y.rect.height) - (x.rect.width * x.rect.height));

  if (expected) {
    const covering = full.find((h) => contains(h.rect, expected.x, expected.y));
    if (covering && (!shell || covering.hwnd !== shell.hwnd)) return covering;
  }
  const other = full.find((h) => !shell || h.hwnd !== shell.hwnd);
  if (other) return other;
  if (shell) return shell;
  if (expected) return null;
  const progman = list.find((h) => h.kind === 'Progman' && big(h));
  return progman || null;
}

function handleOf(win) {
  const buf = win.getNativeWindowHandle();
  return buf.length >= 8 ? buf.readBigUInt64LE(0) : BigInt(buf.readUInt32LE(0));
}

function attach(win, display) {
  const a = load();
  if (!a) {
    status = { attached: false, host: null, reason: 'koffi is not available: ' + loadError };
    return status;
  }
  if (!win || win.isDestroyed()) {
    status = { attached: false, host: null, reason: 'no window to place' };
    return status;
  }
  let list;
  try {
    list = hosts(a);
  } catch (e) {
    status = { attached: false, host: null, reason: 'user32 call failed: ' + ((e && e.message) || e) };
    return status;
  }
  const host = pick(a, list, display);
  if (!host) {
    status = {
      attached: false,
      host: null,
      reason: 'no full-screen WorkerW behind the desktop icons',
      hosts: list.map((h) => ({ kind: h.kind, rect: h.rect }))
    };
    return status;
  }
  try {
    const hwnd = handleOf(win);
    a.SetParent(hwnd, host.hwnd);
    const raw = a.GetWindowLongPtrW(hwnd, GWL_STYLE);
    const style = (typeof raw === 'bigint' ? raw : BigInt(Math.trunc(num(raw)))) | BigInt(WS_CHILD);
    a.SetWindowLongPtrW(hwnd, GWL_STYLE, style);
    const box = rect(a, host.hwnd, true) || host.rect || { width: 1920, height: 1080 };
    a.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, box.width, box.height,
      SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
    status = { attached: true, host: host.kind, reason: null, size: [box.width, box.height], hosts: list.map((h) => h.kind) };
    watch(win, host);
  } catch (e) {
    status = { attached: false, host: host.kind, reason: 'SetParent failed: ' + ((e && e.message) || e) };
  }
  return status;
}

/* Explorer restarts (an update, a crash, the user killing it) take the WorkerW
   with them and the scene window goes with it. Re-check every few seconds and
   re-place the window when the host is gone or the window lost its parent. */
function watch(win, host) {
  unwatch();
  const timer = setInterval(() => {
    const a = load();
    if (!a || !win || win.isDestroyed()) { unwatch(); return; }
    try {
      const hwnd = handleOf(win);
      if (!a.IsWindow(host.hwnd) || String(a.GetParent(hwnd)) !== String(host.hwnd)) {
        unwatch();
        attach(win, null);
      }
    } catch (e) {
      unwatch();
    }
  }, 5000);
  if (timer.unref) timer.unref();
  watched = { win: win, host: host, timer: timer };
}

function unwatch() {
  if (watched && watched.timer) clearInterval(watched.timer);
  watched = null;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
}

function status_() {
  return Object.assign({}, status, { koffi: api ? api.version : null, loadError: loadError });
}

/* A read-only probe for the diagnostics run: what the shell looks like and which
   window we would parent to, without touching any window. */
function diagnose() {
  const a = load();
  if (!a) return { ok: false, reason: 'koffi is not available: ' + loadError };
  const list = hosts(a);
  const host = pick(a, list, null);
  return {
    ok: !!host,
    koffi: a.version,
    hosts: list.map((h) => ({ kind: h.kind, rect: h.rect })),
    chosen: host ? { kind: host.kind, rect: host.rect } : null
  };
}

module.exports = { attach, unwatch, status: status_, diagnose };
