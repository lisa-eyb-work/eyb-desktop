'use strict';

/* Does a real click on the screen reach a desktop-level scene window?

   The scene window is built exactly the way the app builds it, with the same
   platform.windowOptions, and a click is sent at its centre with AppleScript. The
   page counts pointerdown. With the interactive scene off the window ignores the
   mouse and the count must stay at zero; with it on the count must go up. That is
   the difference the settings switch is supposed to make, measured from outside
   the app.

     npx electron scripts/diag-click.js /tmp/out */

const { app, BrowserWindow, screen } = require('electron');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const platform = require('../src/platform');

const OUT = process.argv[2] || '/tmp';
const PAGE = 'data:text/html,' + encodeURIComponent(
  '<body style="background:#101430;margin:0">' +
  '<script>window.__down=0;window.__move=0;' +
  'addEventListener("pointerdown",function(){window.__down++;});' +
  'addEventListener("pointermove",function(){window.__move++;});</script></body>'
);

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

function osa(script) {
  try {
    return execFileSync('osascript', ['-e', script], { encoding: 'utf8', timeout: 15000 }).trim();
  } catch (e) {
    return 'ERROR ' + String((e.stderr || e.message || e)).split('\n')[0];
  }
}

app.dock.hide();
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const d = screen.getPrimaryDisplay();
  const win = new BrowserWindow(Object.assign({}, platform.windowOptions(d, 'scene'), {
    webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false }
  }));
  platform.attach(win, 'scene');
  await win.loadURL(PAGE);
  win.showInactive();
  await wait(1500);

  const b = win.getBounds();
  const cx = Math.round(b.x + b.width / 2);
  const cy = Math.round(b.y + b.height / 2);
  const result = { electron: process.versions.electron, bounds: b, clickAt: { x: cx, y: cy } };

  async function trial(interactive) {
    win.setIgnoreMouseEvents(!interactive, { forward: true });
    await win.webContents.executeJavaScript('window.__down = 0; window.__move = 0; true;');
    await wait(400);
    const said = osa('tell application "System Events" to click at {' + cx + ', ' + cy + '}');
    await wait(800);
    const down = await win.webContents.executeJavaScript('window.__down');
    const move = await win.webContents.executeJavaScript('window.__move');
    return { interactive: interactive, osascript: said || 'ok', pointerdowns: down, pointermoves: move };
  }

  result.interactiveOff = await trial(false);
  result.interactiveOn = await trial(true);
  result.frontmost = osa('tell application "System Events" to get name of first application process whose frontmost is true');

  try { fs.writeFileSync(path.join(OUT, 'click.json'), JSON.stringify(result, null, 2)); } catch (e) { /* out dir missing */ }
  console.log(JSON.stringify(result, null, 2));
  app.quit();
});
