'use strict';

/* The fallback for screenshots.

   A window at the macOS desktop level is part of the screen but not part of the
   user's picture: while the screenshot UI is open macOS shows the real wallpaper,
   so a capture can come out with the scene missing. The reliable answer is to put
   the scene itself into the system desktop picture: the app renders the current
   frame, saves it, and asks macOS to use it. It is a still frame, and it costs one
   Automation permission prompt the first time.

   Everything here goes through System Events, which is the only way to set the
   desktop picture from a sandboxed-ish app without native code. */

const { execFile } = require('child_process');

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

/* The picture currently set on the main desktop, so switching off can put it back. */
function currentPicture() {
  return osa('tell application "System Events" to get picture of desktop 1');
}

/* Every display gets the same picture. */
function setPicture(file) {
  return osa('tell application "System Events" to tell every desktop to set picture to ' + quote(file));
}

module.exports = { currentPicture, setPicture };
