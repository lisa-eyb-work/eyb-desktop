'use strict';

/* Reproduces the two bugs Ahmed reported on his Mac, on a real Mac:
     npx electron scripts/diag-menu.js /tmp/out

   A: does a desktop-level window cover the menu bar strip?
   B: does a new scene window hide the widget window, and does moveTop() fix it?

   Every answer is measured from an actual screencapture, by sampling the colour
   that came back at a known point. */

const { app, BrowserWindow, screen, nativeImage } = require('electron');
const { execFileSync } = require('child_process');
const path = require('path');
const os = require('os');

const OUT = process.argv[2] || '/tmp';
const out = { electron: process.versions.electron, macOS: os.release() };

const RED = '#ff0000';
const GREEN = '#00ff00';
const BLUE = '#0000ff';

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

function capture(name) {
  const file = path.join(OUT, name + '.png');
  try {
    execFileSync('screencapture', ['-x', file], { stdio: 'pipe' });
    return file;
  } catch (e) {
    return null;
  }
}

function sample(png, x, y, w, h) {
  const img = nativeImage.createFromPath(png);
  const size = img.getSize();
  const bmp = img.toBitmap();
  const scale = size.width / screen.getPrimaryDisplay().bounds.width;
  let n = 0, r = 0, g = 0, b = 0;
  for (let yy = Math.round(y * scale); yy < Math.round((y + h) * scale); yy++) {
    for (let xx = Math.round(x * scale); xx < Math.round((x + w) * scale); xx++) {
      if (xx < 0 || yy < 0 || xx >= size.width || yy >= size.height) continue;
      const i = (yy * size.width + xx) * 4;
      b += bmp[i]; g += bmp[i + 1]; r += bmp[i + 2]; n++;
    }
  }
  if (!n) return null;
  return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) };
}

function makeWindow(opts, colour) {
  const win = new BrowserWindow(Object.assign({
    frame: false, hasShadow: false, show: false, skipTaskbar: true,
    focusable: false, resizable: false, movable: false,
    enableLargerThanScreen: true,
    backgroundColor: colour,
    type: 'desktop'
  }, opts));
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:' + colour + '"></body>'));
  win.showInactive();
  return win;
}

app.dock.hide();
/* destroying one probe window must not end the run: Electron quits when the last
   window closes unless something says otherwise. */
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const d = screen.getPrimaryDisplay();
  const B = d.bounds;
  const W = d.workArea;
  const menuBar = Math.max(0, W.y - B.y);
  out.display = { bounds: B, workArea: W, menuBarHeight: menuBar };

  const stripX = Math.round(B.width * 0.30), stripY = 2, stripW = Math.round(B.width * 0.25), stripH = Math.max(6, menuBar - 4);

  const a1 = makeWindow({ x: B.x, y: B.y, width: B.width, height: B.height }, RED);
  await wait(1200);
  let png = capture('menu-a1-bounds');
  out.A1 = { how: 'type desktop, frame = display.bounds', strip: png ? sample(png, stripX, stripY, stripW, stripH) : null };
  a1.destroy();
  await wait(400);

  const a2 = makeWindow({ x: B.x, y: B.y - menuBar, width: B.width, height: B.height + menuBar }, BLUE);
  await wait(1200);
  png = capture('menu-a2-taller');
  out.A2 = { how: 'type desktop, frame starts above the screen by the menu bar height', strip: png ? sample(png, stripX, stripY, stripW, stripH) : null };
  a2.destroy();
  await wait(400);

  const widget = makeWindow({ x: Math.round(B.width * 0.60), y: Math.round(B.height * 0.30), width: 320, height: 200 }, GREEN);
  await wait(1000);
  const scene1 = makeWindow({ x: B.x, y: B.y, width: B.width, height: B.height }, RED);
  await wait(1200);
  const wx = Math.round(B.width * 0.60) + 40, wy = Math.round(B.height * 0.30) + 40;
  png = capture('order-after-scene-create');
  out.B1 = { how: 'widget created first, scene created second', widgetArea: png ? sample(png, wx, wy, 120, 80) : null, expect: 'green' };

  widget.moveTop();
  await wait(900);
  png = capture('order-after-movetop');
  out.B2 = { how: 'widget.moveTop() after the scene window is created', widgetArea: png ? sample(png, wx, wy, 120, 80) : null, expect: 'green' };

  scene1.destroy();
  await wait(300);
  const scene2 = makeWindow({ x: B.x, y: B.y, width: B.width, height: B.height }, BLUE);
  await wait(1000);
  png = capture('order-after-scene-switch');
  out.B3 = { how: 'after switching scene, before any re-assert', widgetArea: png ? sample(png, wx, wy, 120, 80) : null, expect: 'green' };

  widget.moveTop();
  await wait(900);
  png = capture('order-after-switch-movetop');
  out.B4 = { how: 'after switching scene, then widget.moveTop()', widgetArea: png ? sample(png, wx, wy, 120, 80) : null, expect: 'green' };

  console.log('MENU_JSON ' + JSON.stringify(out, null, 2));
  app.exit(0);
}).catch((e) => {
  console.log('MENU_JSON ' + JSON.stringify({ error: String(e && e.stack || e) }));
  app.exit(1);
});
