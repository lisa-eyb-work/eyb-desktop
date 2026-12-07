'use strict';

/* Where does a click on the desktop actually go?

   Three trials, each a real AppleScript click at the centre of a full-screen
   window built exactly the way the app builds it:
     1. the scene window (macOS desktop level, ignoring the mouse off)
     2. the widget layer while the interactive scene is off
     3. the widget layer while it is on: above the desktop icons, not ignoring
   The page counts pointerdown, so the number is the click that arrived.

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
  'addEventListener("mousedown",function(){window.__down++;});' +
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

async function makeWindow(kind, d) {
  const win = new BrowserWindow(Object.assign({}, platform.windowOptions(d, kind), {
    webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false }
  }));
  platform.attach(win, kind);
  await win.loadURL(PAGE);
  win.showInactive();
  return win;
}

app.whenReady().then(async () => {
  const d = screen.getPrimaryDisplay();
  const scene = await makeWindow('scene', d);
  const widgets = await makeWindow('widgets', d);
  await wait(1200);

  const b = d.bounds;
  const cx = Math.round(b.x + b.width / 2);
  const cy = Math.round(b.y + b.height / 2);
  const result = { electron: process.versions.electron, screen: b, clickAt: { x: cx, y: cy } };

  async function trial(name, win, setup) {
    await win.webContents.executeJavaScript('window.__down = 0; window.__move = 0; true;');
    setup();
    await wait(400);
    const said = osa('tell application "System Events" to click at {' + cx + ', ' + cy + '}');
    await wait(700);
    const down = await win.webContents.executeJavaScript('window.__down');
    const move = await win.webContents.executeJavaScript('window.__move');
    result[name] = { osascript: said || 'ok', pointerdowns: down, pointermoves: move };
  }

  /* Control: an ordinary focusable window at the same place. If a click does not
     reach this one either, the measuring method is at fault, not the window. */
  const control = new BrowserWindow({
    x: Math.round(d.bounds.x + d.bounds.width / 4), y: Math.round(d.bounds.y + d.bounds.height / 4),
    width: 600, height: 400, show: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false }
  });
  await control.loadURL(PAGE);
  control.show();
  await wait(900);
  const cb = control.getBounds();
  const ccx = Math.round(cb.x + cb.width / 2);
  const ccy = Math.round(cb.y + cb.height / 2);
  await trial('controlNormalWindow', control, () => {
    result.controlClickAt = { x: ccx, y: ccy };
    /* the click helper always aims at the screen centre, so point the control there */
    control.setBounds({ x: Math.round(d.bounds.x + d.bounds.width / 2) - 300, y: Math.round(d.bounds.y + d.bounds.height / 2) - 200, width: 600, height: 400 });
  });
  control.close();
  await wait(300);

  await trial('sceneWindowDesktopLevel', scene, () => {
    scene.setIgnoreMouseEvents(false);
  });
  await trial('widgetLayerInteractiveOff', widgets, () => {
    widgets.setAlwaysOnTop(false);
    widgets.setIgnoreMouseEvents(true, { forward: true });
  });
  await trial('widgetLayerTakeMouseDesktopLevel', widgets, () => {
    widgets.setAlwaysOnTop(false);
    widgets.setIgnoreMouseEvents(false);
  });
  await trial('widgetLayerInteractiveOn', widgets, () => {
    widgets.setAlwaysOnTop(true, 'desktopIcon');
    widgets.setIgnoreMouseEvents(false);
  });

  result.frontmost = osa('tell application "System Events" to get name of first application process whose frontmost is true');

  try { fs.writeFileSync(path.join(OUT, 'click.json'), JSON.stringify(result, null, 2)); } catch (e) { /* out dir missing */ }
  console.log(JSON.stringify(result, null, 2));
  app.quit();
});
