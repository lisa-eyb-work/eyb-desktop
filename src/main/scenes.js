'use strict';

const fs = require('fs');
const path = require('path');

/* A scene is a folder under scenes/ with a scene.json manifest:

   {
     "id": "aswan",                 // must match the folder name
     "name": "Aswan Sunset",
     "author": "EYB Tech",
     "description": "...",
     "entry": "index.html",         // page loaded as the wallpaper
     "width": 320, "height": 200,   // art buffer, used for the pixel scale
     "followSun": true              // scene reads the sun state from window.eyb
   }

   Any HTML/canvas page works as long as it fills the window. */

let root = null;

function init(appPath) {
  root = path.join(appPath, 'scenes');
  return root;
}

function dir() { return root; }

function read(id) {
  const folder = path.join(root, id);
  let manifest = {};
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(folder, 'scene.json'), 'utf8'));
  } catch (e) {
    return null;
  }
  const entry = manifest.entry || 'index.html';
  if (!fs.existsSync(path.join(folder, entry))) return null;
  return {
    id,
    name: manifest.name || id,
    author: manifest.author || '',
    description: manifest.description || '',
    entry,
    width: manifest.width || 320,
    height: manifest.height || 200,
    followSun: manifest.followSun !== false,
    folder,
    url: path.join(folder, entry)
  };
}

function list() {
  let names = [];
  try {
    names = fs.readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  } catch (e) {
    return [];
  }
  return names.map(read).filter(Boolean);
}

function resolve(id) {
  const wanted = read(id);
  if (wanted) return wanted;
  const all = list();
  return all.find((s) => s.id === 'aswan') || all[0] || null;
}

module.exports = { init, dir, list, resolve, read };
