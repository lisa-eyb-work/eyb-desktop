'use strict';

const path = require('path');
const { execFile } = require('child_process');

/* The desktop picture on macOS, through System Events: the only way to set it from
   an app without native code. It costs one Automation permission prompt the first
   time, and a denial comes back as error -1743, which the caller turns into the
   System Settings hint. */
const OSA = '/usr/bin/osascript';

function osa(script) {
  return new Promise((resolve, reject) => {
    execFile(OSA, ['-e', script], { timeout: 20000 }, (err, stdout, stderr) => {
      if (err) {
        const msg = String(stderr || err.message || '').trim();
        reject(new Error(msg || 'osascript failed'));
        return;
      }
      resolve(String(stdout).trim());
    });
  });
}

function quote(file) {
  return '"' + String(file).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

/* The menu bar icon, embedded so the item can never end up invisible because a
   file was missing or unreadable (the app ships inside an asar archive, and
   nativeImage.createFromPath cannot open a path inside one). 18x18 template PNG. */
const EMBEDDED_TRAY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAABIAAAASCAYAAABWzo5XAAAArUlEQVR42mNgGGpAAYgToFiBXENAmt8D8X8ofg8VI9kl/3FgklzWgMeghgExKAGPQSSH034shuwnN+YKoJr3Q9lUAwJA7ICEBdAlCWkGueY8jjA7D3MtiLMeykG2rQAqjpwg50NjDYbnIyVaFA46hmkOIOBqFHkHNNsc0FJ6AZaYhEUCOLWfR+Zg0XwezYX7kTCyT3B6C1lzPxAb4PCWAVQe7sd+NNv6iQgbOAAA++5l475htq0AAAAASUVORK5CYII=';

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

  /* Set and read the desktop picture. Every display gets the same picture. */
  desktopPicture: {
    supported: true,
    current() {
      return osa('tell application "System Events" to get picture of desktop 1');
    },
    set(file) {
      return osa('tell application "System Events" to tell every desktop to set picture to ' + quote(file))
        .then(() => ({ file, via: 'system-events' }));
    }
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
        /* fs is asar-aware inside Electron, nativeImage.createFromPath is not,
           which is why the icon used to come back empty in the packaged app. */
        const buffer = fs.readFileSync(rep.file);
        img.addRepresentation({ scaleFactor: rep.scaleFactor, width: rep.size, height: rep.size, buffer });
      } catch (e) { /* a missing 2x is not fatal */ }
    }
    if (img.isEmpty()) {
      try {
        img.addRepresentation({ scaleFactor: 1, width: 18, height: 18, buffer: Buffer.from(EMBEDDED_TRAY_PNG, 'base64') });
      } catch (e) { /* nothing left to try */ }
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
