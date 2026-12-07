'use strict';

const fs = require('fs');
const path = require('path');
const TZ_COORDS = require('../shared/tz-coords');

const IP_PROVIDERS = [
  { url: 'https://ipapi.co/json/', pick: (d) => ({ lat: d.latitude, lon: d.longitude, label: d.city, country: d.country_code }) },
  { url: 'https://ipwho.is/', pick: (d) => ({ lat: d.latitude, lon: d.longitude, label: d.city, country: d.country_code }) }
];

let cacheFile = null;
let cache = null;
let resolved = null;

function init(userDataPath) {
  cacheFile = path.join(userDataPath, 'location-cache.json');
  try {
    cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  } catch (e) {
    cache = null;
  }
}

function saveCache() {
  try {
    fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
  } catch (e) { /* ignore */ }
}

async function fetchJSON(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms || 5000);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function ipLookup() {
  for (const provider of IP_PROVIDERS) {
    try {
      const data = await fetchJSON(provider.url);
      const hit = provider.pick(data);
      if (typeof hit.lat === 'number' && typeof hit.lon === 'number') {
        return { latitude: hit.lat, longitude: hit.lon, label: hit.label || hit.country || 'IP', source: 'ip' };
      }
    } catch (e) { /* try the next provider */ }
  }
  return null;
}

/* Where we think the machine is, cheapest source first:
   1. coordinates in settings.json
   2. the time zone (a bundled table, offline)
   3. a keyless IP geolocation lookup, cached for a week  */
async function resolve(cfg, force) {
  if (resolved && !force) return resolved;

  if (cfg && typeof cfg.latitude === 'number' && typeof cfg.longitude === 'number') {
    resolved = { latitude: cfg.latitude, longitude: cfg.longitude, label: cfg.label || 'MANUAL', source: 'settings' };
    return resolved;
  }

  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch (e) { zone = ''; }
  const table = TZ_COORDS[zone];
  if (table) {
    resolved = { latitude: table[0], longitude: table[1], label: table[2], source: 'timezone', timezone: zone };
    return resolved;
  }

  const fresh = cache && (Date.now() - (cache.fetchedAt || 0) < 7 * 86400000);
  if (fresh) {
    resolved = Object.assign({ source: 'ip-cache' }, cache);
    return resolved;
  }

  if (cfg && cfg.ipLookup === false) return null;

  const hit = await ipLookup();
  if (hit) {
    cache = Object.assign({ fetchedAt: Date.now() }, hit);
    saveCache();
    resolved = hit;
    return resolved;
  }

  if (cache) {
    resolved = Object.assign({ source: 'ip-cache-stale' }, cache);
    return resolved;
  }
  return null;
}

module.exports = { init, resolve };
