'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  scene: 'aswan',
  /* Clock format for the clock widget, the prayer card and the menu bar text
     icon: "24h" or "12h". */
  clock: { format: '24h' },
  sceneOptions: {
    followSun: true,
    /* The words printed on the art: the felucca's sail and the cruise ship's hull.
       Latin capitals and digits only, cut to what the printed surface holds. */
    text: { sail: 'EYB TECH', ship: 'EYBTECH.COM' },
    /* Off by default: clicks belong to the desktop unless this is on. */
    interactive: false,
    mark: true,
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
    on: true,
    /* Whether the user has touched the switch. Written before the settings window
       existed, so a file without it is taken as "never chose" and migrated once. */
    chosen: true,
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
      prayer: { city: 'auto', method: 'egyptian', madhab: 'shafi', labelLang: 'en' },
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
  /* 1.4.0 made the scene as desktop picture the default and put the switch in the
     settings window. A settings.json from before has no record of a choice, so it
     is moved to the new default once; the switch marks `chosen` from then on. */
  if (!onDisk.desktopPicture || onDisk.desktopPicture.chosen !== true) {
    current.desktopPicture = merge(current.desktopPicture, { on: true, chosen: true });
    try { fs.writeFileSync(file, JSON.stringify(current, null, 2) + '\n'); } catch (e2) { /* read-only home */ }
  }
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

/* Only keys that exist in the defaults survive, with the same kind of value, so a
   page can never invent a setting or turn a number into a string. */
function sanitize(patch, base) {
  const out = {};
  const shape = base || DEFAULTS;
  if (!isPlainObject(patch)) return out;
  for (const key of Object.keys(patch)) {
    if (!(key in shape)) continue;
    const want = shape[key];
    const got = patch[key];
    if (isPlainObject(want)) {
      /* widget layout is a free-form map of id -> rect */
      if (key === 'layout' && isPlainObject(got)) { out.layout = got; continue; }
      const sub = sanitize(got, want);
      if (Object.keys(sub).length) out[key] = sub;
    } else if (Array.isArray(want)) {
      if (Array.isArray(got)) out[key] = got.slice();
    } else if (want === null) {
      if (got === null || typeof got === 'number' || typeof got === 'string') out[key] = got;
    } else if (typeof want === typeof got) {
      out[key] = got;
    }
  }
  return out;
}

/* Back to the shipped defaults, as a real file rather than a merge. */
function reset() {
  current = merge(DEFAULTS, {});
  try { fs.writeFileSync(file, JSON.stringify(current, null, 2) + '\n'); } catch (e) { /* ignore */ }
  return current;
}

module.exports = { DEFAULTS, init, get, set, reset, sanitize, filePath, toggleWidget, merge };
