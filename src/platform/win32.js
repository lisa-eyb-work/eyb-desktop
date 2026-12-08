'use strict';

const path = require('path');
const desktop = require('./win32-desktop');

/* Windows has no desktop-level window type, so the scene window is reparented
   into the WorkerW window Explorer keeps behind the desktop icons; see
   win32-desktop.js. When that is not possible the scene stays a normal bottom-most
   window, which still works, and status() says why. */
module.exports = {
  id: 'win32',
  name: 'Windows',

  windowOptions(display, kind) {
    const { x, y, width, height } = display.bounds;
    return {
      x, y, width, height,
      frame: false,
      hasShadow: false,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false,
      transparent: kind !== 'scene',
      backgroundColor: kind === 'scene' ? '#0a0714' : '#00000000'
    };
  },

  attach(win, kind) {
    /* Not always-on-top: it should sit at the bottom of the stack. */
    win.setAlwaysOnTop(false);
    win.setIgnoreMouseEvents(true);
    win.setVisibleOnAllWorkspaces(true);
    /* The scene belongs behind the desktop icons. Everything else (the widget
       layer) is a normal window and stays one. */
    if (kind === 'scene') {
      try { desktop.attach(win); } catch (e) { /* stays a bottom-most window */ }
    }
  },

  /* What happened to the desktop placement, for the settings window and the
     diagnostics run. */
  desktopStatus() { return desktop.status(); },

  trayIcon(appPath) {
    return path.join(appPath, 'assets', 'trayTemplate.png');
  },

  prepareTrayImage(nativeImage, iconPath) {
    return nativeImage.createFromPath(iconPath);
  },

  goBackground(app) {
    /* A Windows build has no LSUIElement; the tray keeps the app alive and the
       taskbar button is hidden per window (skipTaskbar). */
    if (app.dock) app.dock.hide();
  },

  notes: [
    'The scene window is reparented into Explorer\'s WorkerW window, so it sits behind the desktop icons.',
    'If Explorer has no WorkerW (a locked-down session), the scene stays a bottom-most window.'
  ]
};
