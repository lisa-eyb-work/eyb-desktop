'use strict';

const path = require('path');
const { BrowserWindow, screen } = require('electron');
const platform = require('../platform');

let appPath = null;
let sceneWindows = [];
let widgetWindow = null;

function init(root) { appPath = root; }

function create(display, kind, file) {
  const options = platform.windowOptions(display, kind);
  const win = new BrowserWindow(Object.assign({}, options, {
    webPreferences: {
      preload: path.join(appPath, 'src', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  }));
  platform.attach(win, kind);
  win.loadFile(file);
  win.once('ready-to-show', () => { win.showInactive(); });
  return win;
}

/* A new scene window is ordered in front of everything at its level, including the
   widget layer, so the cards vanish behind it and never come back. Every rebuild
   therefore ends by putting the widget layer back on top of the scene. */
function raiseWidgets() {
  if (!widgetWindow || widgetWindow.isDestroyed()) return;
  try { widgetWindow.moveTop(); } catch (e) { /* not fatal */ }
  try { widgetWindow.showInactive(); } catch (e) { /* not fatal */ }
}

/* One scene window per display, plus a single widget layer on the primary display. */
function buildAll(scene) {
  for (const w of sceneWindows) {
    try { w.destroy(); } catch (e) { /* already gone */ }
  }
  sceneWindows = [];
  if (!scene) return;

  for (const display of screen.getAllDisplays()) {
    sceneWindows.push(create(display, 'scene', scene.url));
  }

  if (!widgetWindow || widgetWindow.isDestroyed()) {
    widgetWindow = create(screen.getPrimaryDisplay(), 'widgets', path.join(appPath, 'widgets', 'widgets.html'));
  }
  raiseWidgets();
}

function all() {
  const list = sceneWindows.filter((w) => w && !w.isDestroyed());
  if (widgetWindow && !widgetWindow.isDestroyed()) list.push(widgetWindow);
  return list;
}

function send(channel, payload) {
  for (const win of all()) {
    try { win.webContents.send(channel, payload); } catch (e) { /* window closing */ }
  }
}

function sceneWindow() {
  return sceneWindows.find((w) => w && !w.isDestroyed()) || null;
}

module.exports = { init, buildAll, all, send, raiseWidgets, widgetWindow: () => widgetWindow, sceneWindow };
