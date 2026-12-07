# Scenes

A scene is a folder here. The app reads `scene.json` from every folder and lists
what it finds under the menu bar -> **Scene**.

```
scenes/
  aswan/
    scene.json
    index.html
    logo.png
```

## scene.json

```json
{
  "id": "aswan",
  "name": "Aswan Sunset",
  "author": "EYB Tech",
  "description": "One line shown in the docs and the menu.",
  "entry": "index.html",
  "width": 320,
  "height": 200,
  "followSun": true
}
```

`id` must match the folder name. `width`/`height` are the size of your art buffer;
the pixel scale is worked out from them. `entry` is the page loaded as the
wallpaper. `followSun` says whether the scene reads the sun state (see below).

## The page

Any HTML page works. It is loaded full-window, so it must fill whatever size the
window is. The shipped scenes all draw into a fixed pixel buffer and scale it up:

```html
<script src="../../src/shared/sun.js"></script>
<script src="../../src/renderer/eyb-fallback.js"></script>
<script src="../../src/renderer/pixel-kit.js"></script>
<script src="../../src/renderer/scene-runtime.js"></script>
...
<canvas id="cv" width="320" height="200"></canvas>
```

```js
const g = EYBPixel.buffer(ctx, 320, 200);       // 32-bit pixel buffer + dither
EYBPixel.fit({ canvas, wrap, W: 320, H: 200 }); // cover the window, never letterbox
const loop = EYBPixel.loop({ render, fps: 30 });

const scene = EYBScene.start();
scene.onUpdate((state) => {
  night  = state.sun.night;    // 0 = full day, 1 = full night
  across = state.sun.across;   // 0 = sun at the east edge, 1 = west edge
  loop.setFps(scene.fps());    // 0 while the screen is locked
});
```

`EYBPixel.fit` picks the smallest integer scale that reaches both edges, centres
the buffer and crops the overflow, so every art pixel stays a whole number of
screen pixels and there are never bars at the sides. `EYBPixel.loop` runs the
frame at the rate the power state allows.

## What the app hands a scene

`EYBScene.start()` gives you:

| call | what it is |
| --- | --- |
| `scene.sun()` | `{ night, across, altitude, azimuth, sunrise, sunset, civilDawn, civilDusk, dayLength, polar }` |
| `scene.fps()` | frame rate the power state allows, `0` = paused |
| `scene.power()` | `{ onBattery, locked, suspended, idleSeconds }` |
| `scene.onUpdate(cb)` | called whenever the state changes (about once a second) |

`night` and `across` are already normalised for drawing: `night` is a smooth 0..1
from the sun's altitude (0 above +8°, 1 below -8°), and `across` maps the azimuth
from east (0) to west (1).

## Testing a scene without the app

Open the page in any browser. `eyb-fallback.js` gives it the same `window.eyb`
shape, computed in the page. Query parameters:

```
?lat=30.04&lon=31.24   coordinates (default Cairo)
?night=0.35            force the night factor
?across=0.5            force the sun's place across the frame
?t=120                 freeze the animation at t seconds
?fps=30                frame rate
```

That is also how the shipped scenes were checked: a headless render at
1512x982, 1440x900, 1920x1080 and 3440x1440, at device scale 1 and 2, with the
canvas asserted to cover the whole viewport.
