# EYB Desktop

Animated pixel-art wallpaper and pixel widgets for macOS, in one app. It draws the
scene in a window pinned at the **desktop level** (behind your icons, below every
normal window), puts the widget stack on top of it, and lives in the menu bar. No
Plash, no Übersicht, no second app.

The scene follows the **real sun** at your location: the sky, the sun's place in
the frame and the light on the water are driven by the actual solar altitude and
azimuth, not a loop on a timer.

Version 1.1.0. Licensed AGPL-3.0. Intel (x64), macOS 11 or newer.

## Install

Download `EYB-Desktop-mac.zip` from the [latest release](https://github.com/lisa-eyb-work/eyb-desktop/releases/latest),
unzip it and open `EYB Desktop.app`. The build is unsigned, so the first launch
needs right-click -> Open (or System Settings -> Privacy & Security -> Open Anyway).

Quit from the menu bar (the sun icon) -> **Quit EYB Desktop**.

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

## Settings

`~/Library/Application Support/EYB Desktop/settings.json`, created on first run.
Menu bar -> **Open settings file**.

```json
{
  "scene": "aswan",
  "location": { "latitude": null, "longitude": null, "label": null, "ipLookup": true },
  "widgets": {
    "enabled": ["clock", "cpu", "ram", "disk", "prayer", "hijri", "weather"],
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
src/main/               app lifecycle, windows, tray, settings, state, weather
src/platform/           everything OS-specific: darwin.js, win32.js, linux.js
src/renderer/           pixel-kit, scene runtime, widget SDK, browser fallback
src/shared/             sun, prayer times, Hijri date, time-zone table (no deps)
scenes/<id>/            a scene: scene.json + the page it draws
widgets/builtin/        the widgets that ship enabled
widgets/examples/       two example widgets to copy
scripts/check.js        the self-test above
assets/                 Silkscreen font (SIL OFL), tray icon
```

The whole app talks to the OS through `src/platform/index.js`; nothing else checks
`process.platform`. The pages talk to the app through one small bridge
(`src/preload.js` -> `window.eyb`), and the same pages work in a plain browser
without Electron, which is how they are inspected headlessly.

## Roadmap

- Phase 2: Homebrew cask, a small updater that reads the latest GitHub release
  (no auto-update library), a project site with a scene gallery.
- Phase 3: a Windows build. The packaging is wired; the missing piece is
  desktop-level window placement, written up in [docs/windows.md](docs/windows.md).

## License

AGPL-3.0-or-later. See [LICENSE](LICENSE). Bundled font: Silkscreen, SIL Open Font
License 1.1 ([assets/OFL.txt](assets/OFL.txt)).

If you run a modified version as a network service, the AGPL requires you to offer
its source to the people using it.
