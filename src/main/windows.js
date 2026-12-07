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
  /* Clicks belong to the desktop unless the interactive scene is on. */
  if (kind === 'scene') {
    try { win.setIgnoreMouseEvents(true, { forward: true }); } catch (e) { /* not fatal */ }
  }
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
/* The interactive scene setting: when it is off the scene windows ignore the
   mouse entirely, so clicks fall through to the desktop icons; when it is on the
   scene takes them. Pointer movement is forwarded either way. */
let lastInteractive = null;

function setInteractive(cfg) {
  const on = !!(cfg && cfg.sceneOptions && cfg.sceneOptions.interactive);
  lastInteractive = on;

  /* The scene windows sit at the macOS desktop level, behind the desktop icons: a
     click aimed at them lands on the Finder desktop instead (measured on a Mac).
     So the layer that takes the click is the widget layer, which already covers
     the display and already reports the pointer. With the interactive scene on it
     stops ignoring the mouse and moves one level up, above the desktop icons and
     still below normal windows; with it off it goes back to ignoring clicks. */
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    try { widgetWindow.setAlwaysOnTop(on, 'desktopIcon'); } catch (e) { /* not fatal */ }
    try {
      if (on) widgetWindow.setIgnoreMouseEvents(false);
      else widgetWindow.setIgnoreMouseEvents(true, { forward: true });
    } catch (e) { /* not fatal */ }
  }

  /* The scenes themselves never take a click; they read the pointer state. */
  for (const w of sceneWindows) {
    if (!w || w.isDestroyed()) continue;
    try { w.setIgnoreMouseEvents(true, { forward: true }); } catch (e) { /* not fatal */ }
  }
  return on;
}

function buildAll(scene, cfg) {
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
  setInteractive(cfg);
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

module.exports = { init, buildAll, setInteractive, lastInteractive: () => lastInteractive, all, send, raiseWidgets, widgetWindow: () => widgetWindow, sceneWindow };
