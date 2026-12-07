'use strict';

const path = require('path');

/* Windows support is phase 3. The window is already borderless, click-through and
   out of the taskbar, so the app runs; what Windows does not give us yet is the
   "behind the desktop icons" placement. Electron has no desktop-level window type
   on Windows, so that needs a native step (parenting a window to the WorkerW
   window behind Explorer's icons, or drawing onto the desktop's own window). Until
   then the scene sits as a normal bottom-most window. */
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
  },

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
    'No desktop-level window type on Windows yet: the scene is a bottom-most window.',
    'Packaging for Windows is wired in package.json (npm run package:win) but untested.'
  ]
};
