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

  /* The tray image is a template image, so macOS tints it for light and dark menu
     bars. Both resolutions are read with fs (which works whether or not the app is
     packed into an asar) and added as representations, so the item is sharp on a
     Retina display and never empty because one path failed. */
  prepareTrayImage(nativeImage, iconPath) {
    const fs = require('fs');
    const img = nativeImage.createEmpty();
    const reps = [
      { scaleFactor: 1, file: iconPath, size: 18 },
      { scaleFactor: 2, file: iconPath.replace(/\.png$/, '@2x.png'), size: 36 }
    ];
    for (const rep of reps) {
      try {
        const buffer = fs.readFileSync(rep.file);
        img.addRepresentation({ scaleFactor: rep.scaleFactor, width: rep.size, height: rep.size, buffer });
      } catch (e) { /* a missing 2x is not fatal */ }
    }
    if (img.isEmpty()) return img;
    img.setTemplateImage(true);
    return img;
  },

  /* A background app, three ways: LSUIElement in Info.plist (the real one, set at
     build time), the activation policy at runtime, and app.dock.hide() as the
     fallback for a build whose plist predates this. */
  goBackground(app) {
    try { if (app.setActivationPolicy) app.setActivationPolicy('accessory'); } catch (e) { /* older electron */ }
    try { if (app.dock) app.dock.hide(); } catch (e) { /* not macOS */ }
  },

  notes: [
    'Scene windows use type: "desktop", which only exists on macOS.',
    'The app is a background app: LSUIElement is set in Info.plist at build time.'
  ]
};
