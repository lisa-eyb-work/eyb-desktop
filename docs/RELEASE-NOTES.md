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
