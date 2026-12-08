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
const links = require('../shared/links');
const settingsWindow = require('./settings-window');
const cities = require('../shared/cities');
const prayer = require('../shared/prayer');
const sceneText = require('../shared/scene-text');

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
  windows.buildAll(scene, settings.get());
  broadcastState();
  const cfg = settings.get();
  if (cfg.desktopPicture && cfg.desktopPicture.on && desktopPicture.supported()) {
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
  if (win && !win.isDestroyed()) {
    /* Leaving the editor used to put the layer back to ignoring the mouse, which
       killed the interactive scene until the setting was toggled again. */
    const keepForScene = !ui.layoutMode && windows.lastInteractive();
    win.setIgnoreMouseEvents(!ui.layoutMode && !keepForScene, { forward: true });
  }
  windows.send('eyb:layout-edit', ui.layoutMode);
  tray.build(onChange);
  return ui.layoutMode;
}

/* Screenshot fallback: render the current frame of the scene and give it to the OS
   as the desktop picture, so a screenshot or the lock screen shows the scene even
   where the live window does not. Which command does that is the platform layer's
   business (System Events on macOS, SystemParametersInfoW on Windows); a platform
   with neither answers `supported: false` and is never asked. */
async function useSceneAsDesktopPicture(on) {
  const cfg = settings.get();
  const saved = (cfg.desktopPicture && cfg.desktopPicture.saved) || null;

  /* 1.4.2 called /usr/bin/osascript on Windows and put a dialog in front of the
     user at every launch. Nothing below runs unless the platform has a way to do
     it, and the switch is put back to off rather than left on and inert. */
  if (!desktopPicture.supported()) {
    if (cfg.desktopPicture && (cfg.desktopPicture.on || cfg.desktopPicture.saved)) {
      settings.set({ desktopPicture: { on: false, saved: null } });
    }
    tray.build(onChange);
    return { on: false, error: desktopPicture.reason() };
  }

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
    /* -1743 is macOS refusing the Automation prompt; it means nothing on Windows,
       where the failure is a refused SystemParametersInfoW. */
    const denied = process.platform === 'darwin' && /-1743|not authoriz|not allowed/i.test(message);
    let detail = message;
    if (denied) {
      detail = 'macOS needs permission for this: System Settings -> Privacy & Security -> Automation -> EYB Desktop, and switch on System Events. Then try the menu item again.';
    } else if (process.platform === 'win32') {
      detail = message + '\n\nWindows would not take the picture. The scene itself keeps running; this only affects the still frame kept as the wallpaper.';
    }
    try {
      await dialog.showMessageBox({
        type: 'info',
        message: 'EYB Desktop could not change the desktop picture',
        detail: detail,
        buttons: ['OK']
      });
    } catch (e2) { /* a dialog is a courtesy, not the outcome */ }
    settings.set({ desktopPicture: { on: false, saved } });
    tray.build(onChange);
    return { on: false, error: message, denied };
  }
}

function onChange(what) {
  if (what === 'settings') {
    settingsWindow.open();
  } else if (what === 'desktop-picture-on' || what === 'desktop-picture-off') {
    useSceneAsDesktopPicture(what === 'desktop-picture-on');
  } else if (what === 'interactive') {
    windows.setInteractive(settings.get());
    broadcastState();
  } else if (what === 'scene' || what === 'reload') {
    rebuild();
  } else if (what === 'widgets') {
    /* Widget toggles are read by the widget page when it reloads. */
    const win = windows.widgetWindow();
    if (win && !win.isDestroyed()) win.reload();
  }
  tray.build(onChange);
}

/* ---------- settings ---------- */

/* The sliders are ranges in the page, but a range in a page is not a rule. */
const LIMITS = {
  'performance.fpsAc': [5, 60],
  'performance.fpsBattery': [1, 30],
  'performance.fpsIdle': [1, 10],
  'performance.idleAfterSeconds': [60, 900],
  'weather.refreshMinutes': [5, 240],
  'updates.intervalHours': [1, 168]
};

function clampLimits(patch) {
  const out = JSON.parse(JSON.stringify(patch || {}));
  for (const key of Object.keys(LIMITS)) {
    const keys = key.split('.');
    let at = out;
    for (let i = 0; i < keys.length - 1 && at; i++) at = at[keys[i]];
    const leaf = keys[keys.length - 1];
    if (at && typeof at[leaf] === 'number') {
      const lo = LIMITS[key][0];
      const hi = LIMITS[key][1];
      at[leaf] = Math.min(hi, Math.max(lo, Math.round(at[leaf])));
    }
  }
  return out;
}

function pick(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/* Every control writes a leaf; this is where a leaf turns into the thing it
   actually changes. Called after the file is written, with the config as it was
   before, so a change is acted on once and only for what changed. */
function applyConfig(before) {
  const after = settings.get();
  const changed = (p) => JSON.stringify(pick(before, p)) !== JSON.stringify(pick(after, p));

  if (changed('scene')) rebuild();
  if (changed('sceneOptions.interactive')) windows.setInteractive(after);
  if (changed('widgets.enabled') || changed('widgets.options')) {
    const win = windows.widgetWindow();
    if (win && !win.isDestroyed()) win.reload();
  }
  if (changed('desktopPicture.on')) {
    useSceneAsDesktopPicture(!!(after.desktopPicture && after.desktopPicture.on));
  }
  if (changed('weather.refreshMinutes') || changed('weather.enabled')) startTimers();
  if (changed('location')) {
    resolveLocationAndWeather(true).then(() => {
      if (state.getLocation()) rebuild();
    });
  }

  broadcastState();
  settingsWindow.send('eyb:config-push', after);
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
    /* With the interactive scene on the layer owns the whole display: the scene
       has to receive clicks everywhere, not only over a card. Turning the mouse
       back off here is what made the open desktop and the area beside the icons
       stop responding. */
    if (windows.lastInteractive()) return;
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

  /* ---- settings window ---- */
  ipcMain.handle('eyb:open-settings', () => settingsWindow.open());
  /* The window never gets a general openExternal: it can open this one address. */
  ipcMain.handle('eyb:links', () => ({ website: links.WEBSITE }));
  ipcMain.handle('eyb:open-website', () => shell.openExternal(links.WEBSITE));
  ipcMain.handle('eyb:settings-close', () => { settingsWindow.close(); return true; });
  ipcMain.handle('eyb:patch-settings', (_e, patch) => {
    const before = JSON.parse(JSON.stringify(settings.get()));
    const clean = clampLimits(settings.sanitize(patch));
    if (clean.scene && !scenes.read(clean.scene)) delete clean.scene;
    /* The words on the art go through the same rule the scene prints by, so what
       the window shows is what the sail and the hull will carry. */
    if (clean.sceneOptions && clean.sceneOptions.text) {
      clean.sceneOptions.text = sceneText.resolve(clean.sceneOptions.text);
    }
    const cfg = settings.set(clean);
    applyConfig(before);
    return cfg;
  });
  ipcMain.handle('eyb:reset-settings', () => {
    const before = JSON.parse(JSON.stringify(settings.get()));
    const cfg = settings.reset();
    applyConfig(before);
    rebuild();
    return cfg;
  });
  ipcMain.handle('eyb:cities', () => cities.list());
  /* Only the widgets that ship built in: the two examples in widgets/examples are
     for people writing their own and have no place in a settings list. */
  ipcMain.handle('eyb:widget-list', () => catalog.widgets.filter((w) => String(w.file || '').indexOf('builtin/') === 0));
  ipcMain.handle('eyb:prayer-methods', () => Object.keys(prayer.METHODS).map((id) => ({ id, name: prayer.METHODS[id].name })));
  ipcMain.handle('eyb:scenes', () => scenes.list().map((s) => ({ id: s.id, name: s.name })));
  ipcMain.handle('eyb:login-item', (_e, on) => {
    if (on === undefined) return tray.loginItemOn();
    return tray.setLoginItem(!!on);
  });
  ipcMain.handle('eyb:open-system', (_e, pane) => {
    /* x-apple.systempreferences is a macOS URL: on Windows it opens nothing, so
       the button is hidden there and this refuses instead of doing nothing. */
    if (process.platform !== 'darwin') return false;
    const url = pane === 'menubar'
      ? 'x-apple.systempreferences:com.apple.ControlCenter-Settings.extension'
      : 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension';
    return shell.openExternal(url);
  });
  ipcMain.handle('eyb:edit-layout', () => {
    settingsWindow.close();
    return setLayoutMode(true);
  });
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
      os: require('os').release(),
      desktopPicture: { supported: desktopPicture.supported(), on: !!(settings.get().desktopPicture && settings.get().desktopPicture.on) },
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

/* Diagnostics hook for the Mac runner: with EYB_DIAG_SETTINGS set the app opens
   the real settings window a couple of seconds after launch, so the workflow can
   photograph the window and the menu bar item on a real Mac. Nothing runs without
   the variable, and it changes no setting except the one the runner asks for. */
function diagHook() {
  if (!process.env.EYB_DIAG_SETTINGS) return;
  setTimeout(() => {
    if (process.env.EYB_DIAG_INTERACTIVE === '1') {
      settings.set({ sceneOptions: { interactive: true } });
      windows.setInteractive(settings.get());
    }
    settingsWindow.open();
  }, 2500);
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
    diagHook();

    settings.init(app.getPath('userData'));
    if (!desktopPicture.supported()) {
      const pic = settings.get().desktopPicture || {};
      if (pic.on || pic.saved) settings.set({ desktopPicture: { on: false, saved: null } });
    }
    settingsWindow.init(APP_PATH);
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
