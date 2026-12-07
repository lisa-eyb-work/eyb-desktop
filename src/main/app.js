'use strict';

const { app, ipcMain, screen, shell } = require('electron');
const path = require('path');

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
}

function onChange(what) {
  if (what === 'scene' || what === 'reload') {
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
  ipcMain.handle('eyb:update-check', () => updater.check(false));
  ipcMain.handle('eyb:update-status', () => updater.status());
}

function start() {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {});

  app.whenReady().then(async () => {
    APP_PATH = app.getAppPath();
    if (app.dock && platform.id === 'darwin') app.dock.hide();

    settings.init(app.getPath('userData'));
    location.init(app.getPath('userData'));
    weather.init(app.getPath('userData'));
    scenes.init(APP_PATH);
    windows.init(APP_PATH);
    power.init();

    registerIpc();
    rebuild();
    tray.build(onChange);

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

module.exports = { start, APP_PATH: () => APP_PATH };
