'use strict';

/* The city list behind the settings pickers. It is the same offline time-zone
   table the app already uses to guess where it is, so the prayer city, the scene
   location and the fallback all agree on coordinates. */
const tz = require('./tz-coords');

function list() {
  return Object.keys(tz).map((id) => {
    const row = tz[id];
    return { id, label: String(row[2] || id).toUpperCase(), latitude: row[0], longitude: row[1] };
  }).sort((a, b) => a.label.localeCompare(b.label));
}

function get(id) {
  const row = id && tz[id];
  if (!row) return null;
  return { id, label: String(row[2] || id).toUpperCase(), latitude: row[0], longitude: row[1] };
}

module.exports = { list, get };
