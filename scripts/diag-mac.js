'use strict';

/* Diagnostic probe, run only on a real Mac (CI or a developer machine):
     npx electron scripts/diag-mac.js
   It answers questions this project cannot answer on Linux:
     - does a macOS status item actually get created from our tray image?
     - does a window at the desktop level appear in `screencapture`?
     - does setContentProtection keep a window out of the capture (control)?
   Writes JSON to stdout and PNGs to the folder given as argv[2] (default /tmp). */

const { app, BrowserWindow, Tray, nativeImage, screen, systemPreferences } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUTDIR = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : '/tmp';
const result = { electron: process.versions.electron, macOS: os.release(), arch: process.arch };

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

function shot(file, rect) {
  const args = ['-x', file];
  if (rect) args.unshift('-R', rect);
  try {
    execFileSync('screencapture', args, { stdio: 'pipe' });
    return { ok: true, file, bytes: fs.statSync(file).size };
  } catch (e) {
    return { ok: false, file, error: String(e.stderr || e.message).trim() };
  }
}

/* Average colour in a small box around a screen point, from a captured PNG. */
function sample(png, x, y, box) {
  const img = nativeImage.createFromPath(png);
  const size = img.getSize();
  const bmp = img.toBitmap();
  if (!size.width || !size.height || !bmp.length) return { error: 'empty image' };
  const scale = size.width / screen.getPrimaryDisplay().bounds.width;
  const px = Math.round(x * scale);
  const py = Math.round(y * scale);
  const r = Math.max(1, Math.round((box || 12) * scale / 2));
  let n = 0, b = 0, g = 0, rr = 0;
  for (let yy = py - r; yy <= py + r; yy++) {
    for (let xx = px - r; xx <= px + r; xx++) {
      if (xx < 0 || yy < 0 || xx >= size.width || yy >= size.height) continue;
      const i = (yy * size.width + xx) * 4; /* BGRA */
      b += bmp[i]; g += bmp[i + 1]; rr += bmp[i + 2]; n++;
    }
  }
  if (!n) return { error: 'out of range' };
  return { r: Math.round(rr / n), g: Math.round(g / n), b: Math.round(b / n) };
}

app.dock.hide();
app.whenReady().then(async () => {
  result.mediaAccess = (() => {
    try { return systemPreferences.getMediaAccessStatus('screen'); } catch (e) { return 'unavailable'; }
  })();

  /* ---- 1. tray, created exactly the way src/main/tray.js does it ---- */
  const iconPath = path.join(__dirname, '..', 'assets', 'trayTemplate.png');
  const trayInfo = { iconPath, exists: fs.existsSync(iconPath) };
  let img = nativeImage.createFromPath(iconPath);
  trayInfo.emptyFromPath = img.isEmpty();
  trayInfo.sizeFromPath = img.isEmpty() ? null : img.getSize();
  trayInfo.at2xExists = fs.existsSync(iconPath.replace(/\.png$/, '@2x.png'));
  if (!img.isEmpty()) img.setTemplateImage(true);
  trayInfo.emptyAfterResize = img.isEmpty();
  const tray = new Tray(img);
  tray.setToolTip('EYB diag');
  await wait(1200);
  trayInfo.bounds = tray.getBounds();
  trayInfo.destroyed = tray.isDestroyed();
  result.tray = trayInfo;

  /* ---- 2. four windows, distinct colours, then one screen capture ---- */
  const d = screen.getPrimaryDisplay();
  const W = 300, H = 220;
  const variants = [
    { name: 'desktopLevel', opts: { type: 'desktop' }, colour: '#ff0000', rgb: [255, 0, 0] },
    { name: 'desktopLevelProtectOff', opts: { type: 'desktop' }, colour: '#00ff00', rgb: [0, 255, 0], protect: false },
    { name: 'desktopLevelProtectOn', opts: { type: 'desktop' }, colour: '#0000ff', rgb: [0, 0, 255], protect: true },
    { name: 'normalWindow', opts: {}, colour: '#ffff00', rgb: [255, 255, 0] }
  ];
  const wins = [];
  let x = Math.round(d.bounds.width * 0.08);
  for (const v of variants) {
    const win = new BrowserWindow(Object.assign({
      x, y: Math.round(d.bounds.height * 0.30), width: W, height: H,
      frame: false, hasShadow: false, show: false, skipTaskbar: true,
      focusable: false, resizable: false, movable: false,
      backgroundColor: v.colour
    }, v.opts, {
      webPreferences: { offscreen: false }
    }));
    if (v.protect !== undefined) win.setContentProtection(v.protect);
    if (v.opts.type === 'desktop') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
    await win.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:' + v.colour + '"></body>'));
    win.showInactive();
    v.center = { x: x + Math.round(W / 2), y: Math.round(d.bounds.height * 0.30) + Math.round(H / 2) };
    wins.push({ v, win });
    x += W + 20;
  }
  await wait(1500);

  const full = path.join(OUTDIR, 'diag-screen.png');
  result.capture = shot(full);
  const menuBar = path.join(OUTDIR, 'diag-menubar.png');
  result.menuBarCapture = shot(menuBar, `0,0,${d.bounds.width},30`);

  result.windows = wins.map(({ v, win }) => {
    const b = win.getBounds();
    return {
      name: v.name,
      bounds: b,
      visible: win.isVisible(),
      expectRgb: v.rgb,
      captured: result.capture.ok ? sample(full, v.center.x, v.center.y, 20) : null
    };
  });

  result.trayBar = result.menuBarCapture.ok
    ? { note: 'look at diag-menubar.png; status item should be at the right end', size: nativeImage.createFromPath(menuBar).getSize() }
    : null;

  console.log('DIAG_JSON ' + JSON.stringify(result, null, 2));
  for (const { win } of wins) { try { win.destroy(); } catch (e) { /* gone */ } }
  tray.destroy();
  app.exit(0);
}).catch((e) => {
  console.log('DIAG_JSON ' + JSON.stringify({ error: String(e && e.stack || e) }));
  app.exit(1);
});
