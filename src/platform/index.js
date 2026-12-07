/* Platform layer: everything that differs between macOS, Windows and Linux lives
   behind this module. The rest of the app asks for window options, the tray icon
   and disk stats here and never checks process.platform itself.
   Phase 3 (Windows) only has to fill in src/platform/win32.js. */
'use strict';

const impl = process.platform === 'darwin' ? require('./darwin')
  : process.platform === 'win32' ? require('./win32')
  : require('./linux');

module.exports = impl;
