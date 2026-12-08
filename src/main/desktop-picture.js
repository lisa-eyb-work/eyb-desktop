'use strict';

/* The desktop picture, as the rest of the app asks for it.

   The app keeps a still frame of the scene as the system wallpaper: a window at the
   desktop level is part of the screen but not part of the user's picture, so a
   screenshot or the lock screen would otherwise show the old wallpaper. Which
   command sets it is a platform question, so it lives in the platform layer:
   System Events on macOS, SystemParametersInfoW on Windows, nothing on Linux.

   1.4.2 shipped a Windows build whose copy of this module still called
   /usr/bin/osascript, which does not exist there: every launch put up a dialog and
   no picture was ever set. Nothing here names a command any more, and `supported`
   is what the callers ask before they try. */

const platform = require('../platform');

const backend = (platform && platform.desktopPicture) || null;

function supported() {
  return !!(backend && backend.supported);
}

function reason() {
  if (backend && backend.reason) return backend.reason;
  return 'Changing the desktop picture is not supported on ' + ((platform && platform.name) || process.platform) + '.';
}

async function currentPicture() {
  if (!supported()) throw new Error(reason());
  return backend.current();
}

async function setPicture(file) {
  if (!supported()) throw new Error(reason());
  return backend.set(file);
}

module.exports = { supported, reason, currentPicture, setPicture };
