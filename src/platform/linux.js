'use strict';

const path = require('path');

/* Linux is a development fallback so the app can be run and the pages inspected
   without a Mac. It is not a supported target. */
module.exports = {
  id: 'linux',
  name: 'Linux',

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

  attach(win) {
    win.setAlwaysOnTop(false);
    win.setIgnoreMouseEvents(true);
  },

  trayIcon(appPath) {
    return path.join(appPath, 'assets', 'trayTemplate.png');
  },

  prepareTrayImage(nativeImage, iconPath) {
    return nativeImage.createFromPath(iconPath);
  },

  goBackground(app) {
    if (app.dock) app.dock.hide();
  },

  notes: ['Linux is a development fallback only.']
};
