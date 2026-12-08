'use strict';

/* Windows probe: what the shell looks like on this machine, and what the desktop
   placement does with a real window. Run under Electron:

     npx electron scripts/diag-win.js out.json

   It prints the same JSON it writes, so a CI log is enough to read it. */

const { app, BrowserWindow, screen } = require('electron');
const fs = require('fs');
const path = require('path');

const outPath = process.argv[2] || path.join(process.cwd(), 'diag-win.json');

function write(report) {
  try { fs.writeFileSync(outPath, JSON.stringify(report, null, 2)); } catch (e) { /* nothing to do */ }
  console.log(JSON.stringify(report, null, 2));
}

app.whenReady().then(async () => {
  const report = {
    platform: process.platform,
    versions: { electron: process.versions.electron, node: process.versions.node, chrome: process.versions.chrome },
    displays: screen.getAllDisplays().map((d) => ({ bounds: d.bounds, scaleFactor: d.scaleFactor }))
  };

  if (process.platform !== 'win32') {
    report.note = 'not Windows: the desktop placement is a Windows-only path';
    write(report);
    app.exit(0);
    return;
  }

  try {
    require('koffi');
    let version = 'unknown';
    try { version = require('koffi/package.json').version; } catch (e) { /* exports map */ }
    report.koffi = { version: version, loaded: true };
  } catch (e) {
    report.koffi = { loaded: false, error: e.message };
  }

  const platform = require('../src/platform/win32');
  const desktop = require('../src/platform/win32-desktop');

  try {
    report.probe = desktop.diagnose();
  } catch (e) {
    report.probe = { ok: false, error: e.message };
  }

  const display = screen.getPrimaryDisplay();
  const win = new BrowserWindow(Object.assign({}, platform.windowOptions(display, 'scene'), {
    show: false,
    webPreferences: { offscreen: false }
  }));
  win.loadURL('data:text/html,<body style="background:%230a0714"></body>');
  await new Promise((r) => setTimeout(r, 800));
  try {
    platform.attach(win, 'scene');
  } catch (e) {
    report.attachError = e.message;
  }
  await new Promise((r) => setTimeout(r, 1500));
  report.attach = platform.desktopStatus();
  report.window = { bounds: win.getBounds(), visible: win.isVisible() };

  /* The wallpaper call, exercised for real. The runner has no Explorer desktop, but
     SystemParametersInfoW is a user32 call either way: if it answers, the FFI shape
     is right, and if it does not, the report says what it said. The old picture is
     put back so the probe leaves the machine as it found it. */
  try {
    const picture = require('../src/platform/win32-picture');
    const probeFile = path.join(process.env.TEMP || process.env.TMP || process.cwd(), 'eyb-wallpaper-probe.png');
    fs.writeFileSync(probeFile, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
    const before = await picture.current();
    const setResult = await picture.set(probeFile);
    const after = await picture.current();
    report.desktopPicture = { supported: picture.supported, before: before, set: setResult, after: after, restored: false };
    if (before) {
      try {
        await picture.set(before);
        report.desktopPicture.restored = true;
      } catch (e) {
        report.desktopPicture.restoreError = e.message;
      }
    }
  } catch (e) {
    report.desktopPicture = { error: (e && e.message) || String(e) };
  }

  write(report);
  try { win.destroy(); } catch (e) { /* already gone */ }
  app.exit(0);
});
