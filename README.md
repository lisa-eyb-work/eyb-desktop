# EYB Desktop

A native-feeling desktop app for macOS that replaces the wallpaper with an animated
pixel-art scene and puts pixel-style system widgets on top of it. One app, no
third-party wallpaper or widget tools, no external runtime beyond the bundled
Electron framework.

Built for EYB Tech.

## What it does

- Renders an animated pixel scene (Aswan sunset over the Nile) in a window pinned at
  the macOS **desktop level**, so it sits behind your desktop icons and below every
  normal window.
- Draws pixel-style widgets (clock, CPU, RAM, disk) in a transparent desktop-level
  layer above the scene.
- Lives in the menu bar: reload, open the app folder, quit.
- Follows display changes: one scene window per display, rebuilt on hot-plug.

## Run it

Download `EYB-Desktop-mac.zip` from the [latest release](https://github.com/lisa-eyb-work/eyb-desktop/releases/latest), unzip it, and
open `EYB Desktop.app`. The build is Intel (x64) and needs macOS 11 (Big Sur) or newer.
It is unsigned, so the first launch needs right-click -> Open (or System Settings
-> Privacy & Security -> Open Anyway).

To quit, use the menu bar item and choose **Quit EYB Desktop**.

## Build from source

Requires Node.js 18+ on macOS.

```bash
npm install
npx electron-packager . "EYB Desktop" --platform=darwin --arch=x64 \
  --app-bundle-id=com.eybtech.desktop --app-version=1.0.0
```

Or push a tag: `.github/workflows/build-mac.yml` builds the app on a macOS runner
and attaches the zip to a GitHub Release.

## Layout

```
main.js               window management, desktop-level windows, stats IPC
preload.js            safe bridge between the widget page and the main process
scene/index.html      the animated pixel scene (canvas)
widgets/widgets.html  the widget layer (pixel cards)
assets/               Silkscreen font (SIL OFL), tray icon
```

## Notes

- The scene is a self-contained canvas animation; it fills any window size with no
  letterboxing and scales to Retina.
- Widget data comes from Node (`os`, `df`) in the main process and is pushed to the
  widget page every two seconds.
- `type: 'desktop'` windows ignore mouse events, so nothing on the desktop is
  clickable through them.

## License

Application code: proprietary, EYB Tech. Bundled font: Silkscreen, SIL Open Font
License 1.1 (see `assets/OFL.txt`).
