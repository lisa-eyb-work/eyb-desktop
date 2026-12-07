'use strict';

const path = require('path');
const { BrowserWindow } = require('electron');

/* The settings window: an ordinary resizable window, opened from the menu bar
   item. It is the only place the config is meant to be edited; settings.json
   stays readable for support but nothing in the app asks the user to open it. */

let appPath = null;
let win = null;

function init(root) { appPath = root; }

function isOpen() { return !!(win && !win.isDestroyed()); }

function open() {
  if (isOpen()) {
    win.show();
    win.focus();
    return true;
  }
  win = new BrowserWindow({
    width: 1060,
    height: 860,
    minWidth: 780,
    minHeight: 560,
    show: false,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#07061a',
    title: 'EYB Desktop Settings',
    webPreferences: {
      preload: path.join(appPath, 'src', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(appPath, 'settings', 'index.html'));
  win.once('ready-to-show', () => { win.show(); win.focus(); });
  win.on('closed', () => { win = null; });
  return true;
}

function close() {
  if (isOpen()) win.close();
}

function send(channel, payload) {
  if (!isOpen()) return;
  try { win.webContents.send(channel, payload); } catch (e) { /* closing */ }
}

module.exports = { init, open, close, isOpen, send };
