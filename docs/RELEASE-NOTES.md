## EYB Desktop 1.4.3

The Windows build could not change the desktop picture. This fixes that, and three
other Windows edges that only appear on a real machine.

### The desktop picture on Windows
- 1.4.2 asked macOS to change the wallpaper. On Windows that command does not exist,
  so the first launch put up "EYB Desktop could not change the desktop picture
  (spawn /usr/bin/osascript ENOENT)" and the picture was never set.
- Windows now sets it the Windows way: `SystemParametersInfoW` with
  `SPI_SETDESKWALLPAPER`, called through user32 with koffi (the dependency the
  desktop placement already uses), falling back to PowerShell and Add-Type if user32
  cannot be reached. The frame is written to the app's own folder first.
- The wallpaper that was there before is read back first, so switching the option
  off puts it back.
- A platform with no way to set the picture now says so and leaves the switch off,
  instead of showing a dialog about a missing command.

### Windows: three smaller things
- The tray icon is drawn in colour (amber sun, teal water) as a multi-size `.ico`.
  Windows used to get the black macOS template image, which is invisible on the
  default dark taskbar.
- The settings window no longer offers the macOS-only "Hide menu bar" row on
  Windows, and the desktop picture note says what happens to your wallpaper there.
- A failed wallpaper change on Windows gets a Windows sentence, not a macOS
  Automation permission hint.

### Under the hood
- The desktop picture moved into the platform layer, where the rest of the
  per-OS behaviour already lives: System Events on macOS, user32 on Windows, an
  honest "not supported" on Linux.
- `npm run check` now also runs `scripts/test-platform.js`, which holds the Windows
  call to its arguments against a stub user32 and fails if a shell command comes back
  into the shared path.

### Download
- `EYB-Desktop-mac.zip`: Intel macOS, macOS 11 or newer. The app is not signed with
  an Apple Developer certificate, so the first launch is right-click, Open, Open
  again.
- `EYB-Desktop-win.zip`: Windows x64. The app is not signed either, so the first
  launch is More info, then Run anyway.

### Checksums
- `EYB-Desktop-mac.zip` sha256 `77a59577712c2b31675f888b4d7615920a708b80deaf3b1d1e5422bffc273d14` (106,146,290 bytes)
- `EYB-Desktop-win.zip` sha256 `943031b2bddfebb2a926aaad69d641b9396f59d550566d2d26b08e904a214c85` (112,993,242 bytes)

## EYB Desktop 1.4.2

A Windows build, and two fixes to the living scene.

### Windows
- EYB Desktop now ships for Windows 10 and later, 64-bit: `EYB-Desktop-win.zip`.
- The scene sits behind the desktop icons. Windows has no desktop-level window, so
  the window is reparented into the WorkerW window Explorer keeps behind the icons,
  and placed again by itself if Explorer restarts.
- If the shell has no WorkerW (a locked-down session, a machine with no Explorer),
  the scene stays a bottom-most window instead of failing.
- The tray menu carries the same items as on the Mac: scene, widgets, layout,
  settings, quit.

### The night scene has people again
- The fisherman is part of the scene now, in every scene and at every hour. Before
  this build he only existed while the interactive scene was switched on.
- Fixed: rebuilding the scene (the light moving from sunset to night, or a word
  changed on the sail) drew the art back over him, so he vanished.

### Clicks reach the scene again
- With INTERACTIVE SCENE on, a click now reaches the scene anywhere on the screen.
  Two things used to take the clicks away: moving the pointer off a widget card put
  the layer back to ignoring the mouse, and leaving the widget layout editor did
  the same.
- The interactive scene is one click away in the tray menu.

### Download
- `EYB-Desktop-mac.zip`: Intel macOS, macOS 11 or newer. The app is not signed with
  an Apple Developer certificate, so the first launch is right-click, Open, Open
  again.
- `EYB-Desktop-win.zip`: Windows x64. The app is not signed either, so the first
  launch is More info, then Run anyway.

### Checksums
- `EYB-Desktop-mac.zip` sha256 `2097d5af009092f832bc06ea0ce9dbafa659e38c8de76ae77fcdda16cebcbe45` (105,386,218 bytes)
- `EYB-Desktop-win.zip` sha256 `eb3ac7c6f4c5611584bfd9e1ddee9fb0a88a655b68daa3da6339100efe277df0` (112,235,159 bytes)
