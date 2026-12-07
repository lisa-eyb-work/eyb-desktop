'use strict';

const { app, ipcMain, screen, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const platform = require('../platform');
const settings = require('./settings');
const scenes = require('./scenes');
const location = require('./location');
const weather = require('./weather');
const power = require('./power');
const stats = require('./stats');
const state = require('./state');
const windows = require('./windows');
const tray = require('./tray');
const catalog = require('../../widgets/catalog.json');
const updater = require('./updater');
const desktopPicture = require('./desktop-picture');
const ui = require('./ui-state');

let stateTimer = null;
let statsTimer = null;
let weatherTimer = null;
let APP_PATH = null;

function broadcastState() {
  windows.send('eyb:state-push', state.build());
}

async function broadcastStats() {
  const s = await stats.read();
  state.setStats(s);
  windows.send('eyb:stats-push', s);
}

async function resolveLocationAndWeather(force) {
  const cfg = settings.get();
  const loc = await location.resolve(cfg.location, force);
  state.setLocation(loc);
  if (loc && cfg.weather && cfg.weather.enabled !== false) {
    await weather.refresh(loc, loc.label);
  }
}

function startTimers() {
  clearInterval(stateTimer);
  clearInterval(statsTimer);
  clearInterval(weatherTimer);

  stateTimer = setInterval(broadcastState, 1000);
  statsTimer = setInterval(broadcastStats, 2000);

  const cfg = settings.get();
  const minutes = (cfg.weather && cfg.weather.refreshMinutes) || 20;
  weatherTimer = setInterval(() => { resolveLocationAndWeather(false); }, Math.max(5, minutes) * 60000);
}

function rebuild(sceneId) {
  const scene = scenes.resolve(sceneId || settings.get().scene);
  windows.buildAll(scene);
  broadcastState();
  if (settings.get().desktopPicture && settings.get().desktopPicture.on) {
    setTimeout(() => { useSceneAsDesktopPicture(true); }, 1500);
  }
}

/* The widget layer covers the whole screen but must not swallow clicks meant for
   the desktop icons. It ignores mouse events by default; the page tells us when
   the pointer is over a card, and we stop ignoring only for that. While the layout
   editor is open the whole layer takes the mouse. */
function setLayoutMode(on) {
  ui.layoutMode = !!on;
  const win = windows.widgetWindow();
  if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!ui.layoutMode, { forward: true });
  windows.send('eyb:layout-edit', ui.layoutMode);
  tray.build(onChange);
  return ui.layoutMode;
}

/* Screenshot fallback: render the current frame of the scene and give it to macOS
   as the desktop picture. A still frame, one Automation permission prompt, and the
   scene survives a screenshot even where the live desktop-level window does not. */
async function useSceneAsDesktopPicture(on) {
  const cfg = settings.get();
  const saved = (cfg.desktopPicture && cfg.desktopPicture.saved) || null;

  if (!on) {
    if (saved) {
      try { await desktopPicture.setPicture(saved); } catch (e) { /* nothing to restore to */ }
    }
    settings.set({ desktopPicture: { on: false, saved: null } });
    tray.build(onChange);
    return { on: false };
  }

  const win = windows.sceneWindow();
  if (!win) return { on: false, error: 'No scene window is open.' };
  try {
    const previous = saved || (await desktopPicture.currentPicture());
    const image = await win.webContents.capturePage();
    const file = path.join(app.getPath('userData'), 'scene-frame.png');
    fs.writeFileSync(file, image.toPNG());
    await desktopPicture.setPicture(file);
    settings.set({ desktopPicture: { on: true, saved: previous } });
    tray.build(onChange);
    return { on: true, file };
  } catch (e) {
    const message = String(e && e.message || e);
    const denied = /-1743|not authoriz|not allowed/i.test(message);
    try {
      await dialog.showMessageBox({
        type: 'info',
        message: 'EYB Desktop could not change the desktop picture',
        detail: denied
          ? 'macOS needs permission for this: System Settings -> Privacy & Security -> Automation -> EYB Desktop, and switch on System Events. Then try the menu item again.'
          : message,
        buttons: ['OK']
      });
    } catch (e2) { /* a dialog is a courtesy, not the outcome */ }
    settings.set({ desktopPicture: { on: false, saved } });
    tray.build(onChange);
    return { on: false, error: message, denied };
  }
}

function onChange(what) {
  if (what === 'desktop-picture-on' || what === 'desktop-picture-off') {
    useSceneAsDesktopPicture(what === 'desktop-picture-on');
  } else if (what === 'scene' || what === 'reload') {
    rebuild();
  } else if (what === 'widgets') {
    /* Widget toggles are read by the widget page when it reloads. */
    const win = windows.widgetWindow();
    if (win && !win.isDestroyed()) win.reload();
  }
  tray.build(onChange);
}

function registerIpc() {
  ipcMain.handle('eyb:state', () => state.build());
  ipcMain.handle('eyb:stats', () => stats.read().then((s) => { state.setStats(s); return s; }));
  ipcMain.handle('eyb:config', () => settings.get());
  ipcMain.handle('eyb:catalog', () => catalog);
  ipcMain.handle('eyb:set-widget', (_e, id, on) => {
    settings.toggleWidget(id, !!on);
    return settings.get().widgets.enabled;
  });
  ipcMain.handle('eyb:reload', () => { rebuild(); return true; });
  ipcMain.handle('eyb:open-scenes', () => shell.openPath(scenes.dir()));
  /* Pointer position from the widget layer, forwarded to the scenes. Sent at the
     page's own pace (throttled there), never polled. */
  ipcMain.on('eyb:pointer', (_e, p) => {
    const payload = { x: Number(p && p.x) || 0, y: Number(p && p.y) || 0, down: !!(p && p.down), at: Date.now() };
    for (const win of windows.all()) {
      if (!win || win.isDestroyed() || win === windows.widgetWindow()) continue;
      try { win.webContents.send('eyb:pointer-push', payload); } catch (e) { /* window closing */ }
    }
  });
  ipcMain.on('eyb:pointer-over', (_e, over) => {
    const win = windows.widgetWindow();
    if (!win || win.isDestroyed() || ui.layoutMode) return;
    win.setIgnoreMouseEvents(!over, { forward: true });
  });
  ipcMain.handle('eyb:save-layout', (_e, layout) => {
    settings.set({ widgets: { layout: layout || {} } });
    return true;
  });
  ipcMain.handle('eyb:layout-mode', (_e, on) => setLayoutMode(on));
  ipcMain.handle('eyb:reset-layout', () => {
    settings.set({ widgets: { layout: {} } });
    const win = windows.widgetWindow();
    if (win && !win.isDestroyed()) win.reload();
    return true;
  });
  ipcMain.handle('eyb:desktop-picture', (_e, on) => useSceneAsDesktopPicture(!!on));
  ipcMain.handle('eyb:update-check', () => updater.check(false));
  ipcMain.handle('eyb:update-status', () => updater.status());
}

/* A small file a user can send us when the menu bar item or the wallpaper does
   not appear. It records what the app managed to set up, never anything private. */
function writeDiag() {
  try {
    const fs = require('fs');
    const t = tray.current();
    const win = windows.widgetWindow();
    const info = {
      at: new Date().toISOString(),
      version: app.getVersion(),
      electron: process.versions.electron,
      macOS: require('os').release(),
      arch: process.arch,
      backgroundApp: platform.id === 'darwin' ? 'LSUIElement + accessory' : platform.id,
      tray: t ? { exists: true, bounds: t.getBounds(), empty: t.__eybEmpty === true } : { exists: false },
      sceneWindows: windows.all().length,
      widgetWindow: win && !win.isDestroyed() ? win.getBounds() : null,
      loginItem: (function () { try { return app.getLoginItemSettings().openAtLogin; } catch (e) { return null; } })()
    };
    const file = path.join(app.getPath('userData'), 'diag.json');
    fs.writeFileSync(file, JSON.stringify(info, null, 2));
  } catch (e) { /* diagnostics must never break startup */ }
}

function start() {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {});

  app.whenReady().then(async () => {
    APP_PATH = app.getAppPath();
    /* No Dock icon, no Cmd+Tab entry: a background app whose only presence is the
       menu bar item. LSUIElement in Info.plist is the real switch; this covers a
       build without it and older Electron. */
    platform.goBackground(app);

    settings.init(app.getPath('userData'));
    location.init(app.getPath('userData'));
    weather.init(app.getPath('userData'));
    scenes.init(APP_PATH);
    windows.init(APP_PATH);
    power.init();

    registerIpc();
    /* The menu bar item comes first: whatever happens to a scene afterwards, the
       app stays reachable and quittable. */
    tray.build(onChange);
    rebuild();
    setLayoutMode(false);
    writeDiag();

    const cfg = settings.get();
    if (!cfg.updates || cfg.updates.check !== false) {
      updater.init({
        intervalHours: (cfg.updates && cfg.updates.intervalHours) || 24,
        onChange: () => tray.build(onChange)
      });
    }

    await resolveLocationAndWeather(true);
    broadcastState();
    broadcastStats();
    startTimers();

    screen.on('display-added', () => rebuild());
    screen.on('display-removed', () => rebuild());
    screen.on('display-metrics-changed', () => rebuild());

    app.on('activate', () => { if (windows.all().length === 0) rebuild(); });
    app.on('resume', () => { resolveLocationAndWeather(false); broadcastState(); });
  });

  /* The app lives in the menu bar: closing every window must not quit it. */
  app.on('window-all-closed', (e) => {
    if (e && e.preventDefault) e.preventDefault();
  });
}

module.exports = { start, APP_PATH: () => APP_PATH, setLayoutMode };
