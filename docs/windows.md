# Windows

The code is arranged so a Windows build is a platform file, not a rewrite.

## How the desktop placement works

macOS has a window type for the desktop (`type: 'desktop'`). Windows does not, and
Electron does not expose one, so `src/platform/win32-desktop.js` reparents the
scene window into the window Explorer keeps behind the desktop icons:

1. `FindWindow("Progman")`, then the `0x052C` message that makes Progman spawn the
   wallpaper `WorkerW` if it has not already.
2. Every top-level `WorkerW`, with its screen rect. Explorer creates one per
   monitor, so the host for a display is the one whose rect covers that display's
   top-left corner; the one holding `SHELLDLL_DefView` is the icon window, and the
   next one is the wallpaper.
3. `SetParent(hwnd, workerw)`, `WS_CHILD` on the style, then `SetWindowPos` to the
   host's client rect at `HWND_BOTTOM`.
4. A five-second check: if Explorer restarted, the host is gone or the window lost
   its parent, so it is placed again.

The user32 calls go through [koffi](https://koffi.dev) (a Node-API FFI, no
compiler at install time). The module loads on every platform and never throws: if
koffi is missing, or the session has no WorkerW (a service account, Explorer not
running, a CI runner), the scene stays a normal bottom-most window and
`status()` says why. `scripts/diag-win.js` prints that status and the probe.

## Already done

- `src/platform/index.js` picks the implementation; nothing else in the app checks
  `process.platform`.
- `src/platform/win32.js` has the window options for a borderless, click-through,
  taskbar-less window, and places scene windows on the desktop.
- The packaging workflow is a matrix with a `windows-latest` row; it zips with
  7-Zip there (Git Bash has no `zip`), and keeps the zip as a workflow artifact as
  well as attaching it to a release on a tag.
- Everything above the platform layer (scenes, widgets, sun, prayer times, weather,
  settings, tray menu) is OS-neutral. `fs.statfs` replaces the old `df` call.

## Still worth a pass on real hardware

- ~~Tray icon: a macOS template image looked wrong on Windows.~~ Fixed in 1.4.3:
  `assets/tray-win.ico` is the same drawing in colour at five sizes, and
  `prepareTrayImage` reads it with `fs` so it loads from inside the asar.
- Auto-start at login, and per-monitor DPI scaling, need a check on a real machine.
- Multi-monitor: each scene window is placed on the WorkerW whose rect covers that
  display. Explorer does not always create one per monitor; a display with no host
  keeps a bottom-most window.
- `powerMonitor` events are the same on Windows, so the battery/idle behaviour
  carries over.

## The desktop picture

The app keeps a still frame of the scene as the system wallpaper, so a screenshot
or the lock screen shows the scene even though a window is not part of the picture.

macOS does this through System Events (`osascript`). Windows does it through
`SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, path, SPIF_UPDATEINIFILE |
SPIF_SENDCHANGE)` in `src/platform/win32-picture.js`, with the path passed as a
UTF-16LE buffer and `SPI_GETDESKWALLPAPER` to read the old one back for the restore.
user32 is reached with koffi, and PowerShell plus `Add-Type` is the fallback when
koffi or user32 cannot be loaded.

1.4.2 shipped without that file: the Windows build still called
`/usr/bin/osascript`, so every launch showed "could not change the desktop picture"
and nothing was set. `scripts/test-platform.js` now checks the call's arguments
against a stub user32 on every run, because the CI runner is Linux.
