'use strict';

/* Runs the real pages the way the app runs them, on a real Mac, and captures what
   the screen actually shows:
     npx electron scripts/diag-app.js /tmp/out */

const { app, BrowserWindow, screen, nativeImage } = require('electron');
const { execFileSync } = require('child_process');
const path = require('path');
const os = require('os');

const OUT = process.argv[2] || '/tmp';
const ROOT = path.join(__dirname, '..');
const out = { electron: process.versions.electron, macOS: os.release() };

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

function capture(name) {
  const file = path.join(OUT, name + '.png');
  try { execFileSync('screencapture', ['-x', file], { stdio: 'pipe' }); return file; } catch (e) { return null; }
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
  return n ? { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) } : null;
}

function desktopWindow(display, file, transparent) {
  const { x, y, width, height } = display.bounds;
  const win = new BrowserWindow({
    x, y, width, height,
    type: 'desktop', frame: false, hasShadow: false, focusable: false,
    skipTaskbar: true, enableLargerThanScreen: true, resizable: false,
    movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    show: false, transparent: !!transparent, backgroundColor: transparent ? '#00000000' : '#0a0714',
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.setIgnoreMouseEvents(true, { forward: false });
  win.loadFile(file);
  win.once('ready-to-show', () => win.showInactive());
  return win;
}

app.dock.hide();
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const d = screen.getPrimaryDisplay();
  out.display = { bounds: d.bounds, workArea: d.workArea };

  let scene = desktopWindow(d, path.join(ROOT, 'scenes', 'aswan', 'index.html'));
  /* the widget layer is transparent, exactly like the app's */
  const widgets = desktopWindow(d, path.join(ROOT, 'widgets', 'widgets.html'), true);
  await wait(2500);
  let png = capture('app-1-aswan-widgets');
  out.initial = { file: png, card: png ? sample(png, d.bounds.width - 300, 60, 160, 60) : null };

  scene.destroy();
  await wait(400);
  png = capture('app-2-scene-gone');
  out.afterSceneDestroyed = { file: png, card: png ? sample(png, d.bounds.width - 300, 60, 160, 60) : null };

  scene = desktopWindow(d, path.join(ROOT, 'scenes', 'cairo', 'index.html'));
  await wait(2200);
  png = capture('app-3-scene-switch-after-create');
  out.afterSwitchCreated = { file: png, card: png ? sample(png, d.bounds.width - 300, 60, 160, 60) : null };

  widgets.moveTop();
  widgets.showInactive();
  await wait(1200);
  png = capture('app-4-scene-switch-after-raise');
  const menuBar = Math.max(0, d.workArea.y - d.bounds.y);
  out.afterSwitchRaised = {
    file: png,
    card: png ? sample(png, d.bounds.width - 300, 60, 160, 60) : null,
    menuBarStrip: png ? sample(png, Math.round(d.bounds.width * 0.3), 2, Math.round(d.bounds.width * 0.25), Math.max(6, menuBar - 4)) : null,
    sceneJustBelowMenuBar: png ? sample(png, Math.round(d.bounds.width * 0.3), menuBar + 2, Math.round(d.bounds.width * 0.25), 8) : null
  };

  console.log('APP_JSON ' + JSON.stringify(out, null, 2));
  app.exit(0);
}).catch((e) => {
  console.log('APP_JSON ' + JSON.stringify({ error: String(e && e.stack || e) }));
  app.exit(1);
});
