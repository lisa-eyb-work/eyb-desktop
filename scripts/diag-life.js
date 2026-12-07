'use strict';

/* Film the fisherman on a Mac.

   The CI Mac refuses AppleScript clicks (-25204), so this drives the scene
   through the same pointer path the app's bridge feeds it: EYBSceneTest.pointer
   takes the normalised point the widget layer sends. The frames are plain
   `screencapture` stills, one per step, assembled afterwards.

     npx electron scripts/diag-life.js /tmp/diag/life */

const { app, BrowserWindow, screen } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const platform = require('../src/platform');

const OUT = process.argv[2] || '/tmp/diag/life';
fs.mkdirSync(OUT, { recursive: true });

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

let n = 0;
function frame() {
  const file = path.join(OUT, String(n++).padStart(2, '0') + '.png');
  try {
    execFileSync('screencapture', ['-x', file], { timeout: 20000 });
  } catch (e) {
    console.log('screencapture failed', String(e.message).split('\n')[0]);
  }
}

app.dock.hide();
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const d = screen.getPrimaryDisplay();
  const win = new BrowserWindow(Object.assign({}, platform.windowOptions(d, 'scene'), {
    webPreferences: {
      preload: path.join(__dirname, 'diag-life-preload.js'),
      contextIsolation: false,
      backgroundThrottling: false
    }
  }));
  platform.attach(win, 'scene');
  await win.loadFile(path.join(__dirname, '..', 'scenes', 'aswan', 'index.html'));
  win.showInactive();
  await wait(2500);

  const js = (s) => win.webContents.executeJavaScript(s);
  const point = (x, y, down) => js('window.EYBSceneTest.pointer(' + JSON.stringify({ x: x, y: y, down: down }) + ')');

  await js('window.EYBSceneTest.setInteractive(true)');
  frame();

  /* grab him on the bank and throw him at the water */
  await point(0.6984, 0.6089, true);
  for (let i = 1; i <= 4; i++) {
    await point(0.6984 - i * 0.03, 0.6089 - i * 0.025, true);
    frame();
  }
  await point(0.55, 0.48, false);
  for (let i = 0; i < 3; i++) { frame(); await wait(60); }
  for (let i = 0; i < 6; i++) { frame(); await wait(240); }

  /* a click on the open water: a ripple and a fish */
  await point(0.45, 0.70, true);
  await point(0.45, 0.70, false);
  for (let i = 0; i < 3; i++) { frame(); await wait(120); }

  const state = await js('JSON.stringify(window.EYBSceneTest.body() && {state: window.EYBSceneTest.body().state, x: Math.round(window.EYBSceneTest.body().x), y: Math.round(window.EYBSceneTest.body().y)})');
  console.log('body', state);
  console.log('frames', n);
  app.exit(0);
});
