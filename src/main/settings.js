'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  scene: 'aswan',
  sceneOptions: {
    followSun: true,
    /* Used only when the sun cannot be computed (no location at all). */
    fallbackNight: 0.35
  },
  location: {
    /* Leave null to work it out from the time zone, then from a keyless IP lookup. */
    latitude: null,
    longitude: null,
    label: null,
    ipLookup: true
  },
  /* "Use the scene as the desktop picture": a still frame of the current scene,
     so a screenshot shows the scene even where macOS hides the live layer.
     `saved` is the picture that was there before, so switching off can restore it. */
  desktopPicture: {
    on: false,
    saved: null
  },
  widgets: {
    enabled: ['clock', 'cpu', 'ram', 'disk', 'prayer', 'hijri', 'weather'],
    /* Empty means "use the default right-hand column". Filled in by the layout
       editor: { "<widget id>": { "x": 0, "y": 0, "w": 210, "h": 78 } } */
    layout: {},
    options: {
      clock: {},
      cpu: {},
      ram: {},
      disk: {},
      prayer: { method: 'egyptian', madhab: 'shafi', labelLang: 'en' },
      hijri: { labelLang: 'en' },
      weather: { units: 'metric', labelLang: 'en' }
    }
  },
  performance: {
    fpsAc: 30,
    fpsBattery: 8,
    fpsIdle: 2,
    pauseWhenLocked: true,
    idleAfterSeconds: 300
  },
  weather: {
    enabled: true,
    provider: 'open-meteo',
    refreshMinutes: 20
  },
  updates: {
    /* Ask GitHub for the latest release on launch and then every N hours. */
    check: true,
    intervalHours: 24
  }
};

let file = null;
let current = null;

function isPlainObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

function merge(base, over) {
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  if (!isPlainObject(over)) return out;
  for (const key of Object.keys(over)) {
    const b = out[key];
    const o = over[key];
    out[key] = isPlainObject(b) && isPlainObject(o) ? merge(b, o) : o;
  }
  return out;
}

function init(userDataPath) {
  file = path.join(userDataPath, 'settings.json');
  let onDisk = {};
  try {
    onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    /* First run, or a hand-edited file with a typo: start from defaults and write
       a clean copy so there is something to edit. */
    onDisk = {};
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(DEFAULTS, null, 2) + '\n');
    } catch (e2) { /* read-only home: run on defaults */ }
  }
  current = merge(DEFAULTS, onDisk);
  return current;
}

function get() { return current || DEFAULTS; }
function filePath() { return file; }

function set(patch) {
  current = merge(current || DEFAULTS, patch);
  try {
    fs.writeFileSync(file, JSON.stringify(current, null, 2) + '\n');
  } catch (e) { /* ignore */ }
  return current;
}

function toggleWidget(id, on) {
  const list = (get().widgets.enabled || []).slice();
  const at = list.indexOf(id);
  if (on && at === -1) list.push(id);
  if (!on && at !== -1) list.splice(at, 1);
  return set({ widgets: { enabled: list } });
}

module.exports = { DEFAULTS, init, get, set, filePath, toggleWidget, merge };
