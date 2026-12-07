# Windows (phase 3)

The code is arranged so a Windows build is a platform file, not a rewrite.

## Already done

- `src/platform/index.js` picks the implementation; nothing else in the app checks
  `process.platform`.
- `src/platform/win32.js` has the window options for a borderless, click-through,
  taskbar-less window, and `npm run package:win` builds it.
- The packaging workflow is a matrix; the Windows row is written and commented out
  in `.github/workflows/build-mac.yml`.
- Everything above the platform layer (scenes, widgets, sun, prayer times, weather,
  settings, tray menu) is OS-neutral. `fs.statfs` replaces the old `df` call.

## The one thing missing

**Desktop-level placement.** macOS has a window type for it (`type: 'desktop'`).
Windows does not, and Electron does not expose one. The options:

1. Find Explorer's `WorkerW` window (the one behind the desktop icons) and parent
   our window to it. This is what most Windows wallpaper apps do, and it needs a
   small native addon or a call through `node-ffi`/`koffi`.
2. Draw directly onto the desktop's window. More invasive, breaks on Explorer
   restarts.

Until that lands, on Windows the scene is a normal bottom-most window: it works,
it just does not sit behind the icons.

## Also worth checking on Windows

- Tray icon: `assets/trayTemplate.png` is a macOS template image. Windows wants a
  coloured `.ico`; `prepareTrayImage` in `win32.js` is the place to swap it.
- `powerMonitor` events are the same on Windows, so the battery/idle behaviour
  carries over. Battery percentage comes from the page's Battery API there too.
- Auto-start at login, and per-monitor DPI scaling, both need a pass on real
  hardware.
