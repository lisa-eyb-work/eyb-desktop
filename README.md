# EYB Desktop

Animated pixel-art wallpaper and pixel widgets for macOS, in one app. It draws the
scene in a window pinned at the **desktop level** (behind your icons, below every
normal window), puts the widget stack on top of it, and lives in the menu bar. No
Plash, no Übersicht, no second app.

The scene follows the **real sun** at your location: the sky, the sun's place in
the frame and the light on the water are driven by the actual solar altitude and
azimuth, not a loop on a timer. The water is a slow swell with eased motion, not a
constant scroll: glints gather speed and settle, and nothing re-randomises from
frame to frame.

Version 1.3.4. Licensed AGPL-3.0. Intel (x64), macOS 11 or newer.
Project page: https://lisa-eyb-work.github.io/eyb-desktop/

## Install

Download `EYB-Desktop-mac.zip` from the [latest release](https://github.com/lisa-eyb-work/eyb-desktop/releases/latest),
unzip it and open `EYB Desktop.app`. The build is unsigned, so the first launch
needs right-click -> Open (or System Settings -> Privacy & Security -> Open Anyway).

Quit from the menu bar (the sun icon) -> **Quit EYB Desktop**.

**It is a background app.** No Dock icon, no Cmd+Tab entry, no app menu: the only
thing it puts on screen is its menu bar item, next to the clock. That is
`LSUIElement` in the app's `Info.plist`, not a trick applied at runtime, so macOS
treats it as an accessory app from the moment it launches. Menu bar -> **Launch at
login** makes it start with the session (the checkmark shows the real login-item
state, so it also tells you if macOS has it switched on from a previous version).

## What's in it

**Scenes.** The wallpaper is a folder. Three ship today:

| Scene | What it is |
| --- | --- |
| `aswan` | Sunset over the Nile at Aswan, Nubian village, feluccas |
| `dunes` | Layered Western Desert dunes, wind-blown sand, one acacia |
| `cairo` | Cairo at dusk: minarets, rooftops, windows lighting up, bridge traffic |

Pick one from the menu bar -> **Scene**. Adding your own is a folder with a
`scene.json` and an HTML page: see [scenes/README.md](scenes/README.md).

**Widgets.** The stack is built from small scripts that draw one card each. Seven
ship enabled:

- `clock`, `cpu`, `ram`, `disk` - the four from 1.0.0, unchanged
- `prayer` - the next prayer and the countdown, computed offline
- `hijri` - today's Hijri date on the Umm al-Qura calendar
- `weather` - current conditions from Open-Meteo (keyless)

Two more are shipped as examples (`hello`, `battery`). Turning widgets on and off
is a checkbox in the menu bar, or a list in `settings.json`. Writing your own takes
about thirty lines: see [widgets/README.md](widgets/README.md).

**Moving and resizing cards.** Menu bar -> **Edit widget layout**. The cards get a
dashed outline and a corner handle: drag any card anywhere, drag the corner to
resize it, then pick **Edit widget layout** again to finish. Positions snap to an
8px grid, cards keep their place across restarts, and **Reset widget layout** puts
them back in the default column. While the editor is on, the widget layer takes
clicks normally; when it is off, the layer ignores the mouse completely, so clicks
pass through to your desktop icons and nothing you click on the wallpaper is eaten
by the app. The arrangement is saved in `settings.json` under `widgets.layout`
(`{"clock": {"x": 1284, "y": 18, "w": 210, "h": 83}, ...}`) if you would rather
type it.

**Arabic widgets.** Prayer times, the Hijri date and the weather card are the
Arabic-market features. Their labels are English by default because the pixel font
(Silkscreen) has no Arabic glyphs; set `"labelLang": "ar"` in the widget options and
the card switches to the system Arabic font, which is correct Arabic but no longer
pixel-styled. That trade-off is deliberate and is the one thing to decide on.

**Power and idle.** The app lowers the frame rate instead of burning battery:
30 fps on power, 8 fps on battery, 2 fps after five idle minutes, and it pauses
completely while the session is locked. All of that is configurable in
`settings.json` under `performance`.

What macOS will not tell a normal app: whether the display itself is asleep, and
whether the screensaver is running. There is no public API for either, so "locked"
here means the *session* is locked (`powerMonitor`'s lock-screen event) plus the
system idle timer. The battery percentage is read through the page's Battery API,
which macOS only exposes on machines that have a battery.

## Screenshots

A window at the desktop level is part of the screen, but macOS treats it as part of
the wallpaper: while the screenshot UI is open it can be hidden, and then a capture
shows the system wallpaper instead of the scene. Measured on macOS 15.6, a plain
`screencapture` does include a desktop-level window, so this depends on how the
capture is taken and on the macOS version.

**The menu bar strip is a separate layer.** macOS composites the menu bar above
every window at the desktop level, so a scene window cannot paint behind it, at any
frame or window level; that strip shows the system wallpaper. Two ways to get the
scene up there: turn on **Use scene as desktop picture** below (the strip then shows
the still frame), or set the menu bar to hide itself (System Settings -> Control
Center -> Automatically hide and show the menu bar), and the live scene runs edge to
edge with no strip to fill.

The reliable answer for screenshots is **Menu bar -> Use scene as desktop picture**: the app renders
the current frame of the scene, saves it as `scene-frame.png` in its application
support folder and asks macOS to use it as the desktop picture for every display.
A screenshot then shows the scene whatever the live layer is doing. It is a still
frame, and switching it on the first time makes macOS ask for permission to control
System Events (System Settings -> Privacy & Security -> Automation). Switching the
menu item off puts your previous picture back.

## Settings

`~/Library/Application Support/EYB Desktop/settings.json`, created on first run.
Menu bar -> **Open settings file**.

```json
{
  "scene": "aswan",
  "location": { "latitude": null, "longitude": null, "label": null, "ipLookup": true },
  "widgets": {
    "enabled": ["clock", "cpu", "ram", "disk", "prayer", "hijri", "weather"],
    "layout": {},
    "options": {
      "prayer": { "method": "egyptian", "madhab": "shafi", "labelLang": "en" },
      "hijri": { "labelLang": "en" },
      "weather": { "units": "metric", "labelLang": "en" }
    }
  },
  "performance": {
    "fpsAc": 30, "fpsBattery": 8, "fpsIdle": 2,
    "pauseWhenLocked": true, "idleAfterSeconds": 300
  },
  "weather": { "enabled": true, "refreshMinutes": 20 }
}
```

**Where it thinks you are.** `latitude`/`longitude` in settings wins. Otherwise the
app maps your time zone to a city from a bundled table (offline). Only if the zone
is unknown does it fall back to a keyless IP geolocation lookup, cached for a week.
Set `"ipLookup": false` to keep it fully offline. A zone is about ±30 minutes of
solar time, which is why you can set exact coordinates if you want exact times.

**Prayer methods.** `egyptian` (default), `mwl`, `isna`, `uaq`, `karachi`, `dubai`,
`turkey`, `kuwait`, `qatar`, `singapore`; `madhab` is `shafi` or `hanafi` for Asr.

## Build from source

Requires Node.js 18+.

```bash
npm install
npm run check          # self-test: sun, prayer times, Hijri date, scenes, widgets
npm start              # run it (macOS)
npm run package:mac    # build EYB Desktop.app into out/
npm run package:win    # Windows build (packaging only; see docs/windows.md)
```

Pushing a `v*` tag runs `.github/workflows/build-mac.yml`, which packages the app
on a macOS runner, runs the self-test and attaches the zip to a GitHub Release.

## Layout

```
main.js                 entry point
src/main/               app lifecycle, windows, tray, settings, state, weather, updater
src/platform/           everything OS-specific: darwin.js, win32.js, linux.js
src/renderer/           pixel-kit, scene runtime, widget SDK, browser fallback
src/shared/             sun, prayer times, Hijri date, time-zone table (no deps)
scenes/<id>/            a scene: scene.json + the page it draws
Casks/                  the Homebrew cask
docs/                   the project page (GitHub Pages) + docs/windows.md
widgets/builtin/        the widgets that ship enabled
widgets/examples/       two example widgets to copy
scripts/check.js        the self-test above
assets/                 Silkscreen font (SIL OFL), tray icon
```

The whole app talks to the OS through `src/platform/index.js`; nothing else checks
`process.platform`. The pages talk to the app through one small bridge
(`src/preload.js` -> `window.eyb`), and the same pages work in a plain browser
without Electron, which is how they are inspected headlessly.

## Updates

Menu bar -> **Updates**. The app asks GitHub for the latest release of this
repository, compares that tag with its own version, and when there is a newer one
it downloads the release zip into `~/Downloads` and shows you where it is. There is
no auto-update library and nothing installs itself: you unzip and replace the app.
The check runs about fifteen seconds after launch and then once a day
(`updates.intervalHours` in settings.json; `"check": false` turns it off).

## Homebrew

```bash
brew tap lisa-eyb-work/eyb
brew install --cask eyb-desktop
```

The cask lives in this repository at `Casks/eyb-desktop.rb` and in the tap at
[lisa-eyb-work/homebrew-eyb](https://github.com/lisa-eyb-work/homebrew-eyb). It
installs the same unsigned zip, so the right-click -> Open note applies.

## Project page

[docs/index.html](docs/index.html) is the project page (served at
https://lisa-eyb-work.github.io/eyb-desktop/): download, the four scenes, install
steps and the update behaviour.

## Roadmap

- Windows shipped in v1.4.2: a 64-bit unsigned zip, placed behind the desktop
  icons with the approach in [docs/windows.md](docs/windows.md). v1.4.3 fixed the
  desktop picture there, which was still going through the macOS command. What is
  still open is a wider pass on real Windows hardware, since CI runners have no
  Explorer.

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE). Bundled font: Silkscreen, SIL Open Font
License 1.1 ([assets/OFL.txt](assets/OFL.txt)).

If you run a modified version as a network service, the AGPL requires you to offer
its source to the people using it.
