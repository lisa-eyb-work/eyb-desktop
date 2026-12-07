'use strict';

const path = require('path');

module.exports = {
  id: 'darwin',
  name: 'macOS',

  /* A borderless window pinned at the macOS desktop level: it sits behind the
     desktop icons and below every normal window, on every Space. */
  windowOptions(display, kind) {
    const { x, y, width, height } = display.bounds;
    const base = {
      x, y, width, height,
      type: 'desktop',
      frame: false,
      hasShadow: false,
      focusable: false,
      skipTaskbar: true,
      enableLargerThanScreen: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      show: false
    };
    if (kind === 'scene') {
      base.transparent = false;
      base.backgroundColor = '#0a0714';
    } else {
      base.transparent = true;
      base.backgroundColor = '#00000000';
    }
    return base;
  },

  attach(win, kind) {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
    win.setIgnoreMouseEvents(true, { forward: false });
  },

  trayIcon(appPath) {
    return path.join(appPath, 'assets', 'trayTemplate.png');
  },

  /* The tray image is drawn as a template image so macOS tints it for light and
     dark menu bars. */
  prepareTrayImage(nativeImage, iconPath) {
    let img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return img;
    img = img.resize({ width: 18, height: 18 });
    img.setTemplateImage(true);
    return img;
  },

  notes: [
    'Scene windows use type: "desktop", which only exists on macOS.',
    'The app hides its Dock icon (app.dock.hide()).'
  ]
};
