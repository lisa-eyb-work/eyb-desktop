'use strict';

const fs = require('fs');
const path = require('path');

/* Open-Meteo: a keyless, free weather API (no account, no API key, no signup).
   Docs: https://open-meteo.com/en/docs  Current conditions only, one request per
   refresh interval, and the last good reading is cached to disk so the widget
   still shows something when the machine is offline. */

const CODES = {
  0: 'CLEAR', 1: 'MAINLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST',
  45: 'FOG', 48: 'FROST FOG',
  51: 'LIGHT DRIZZLE', 53: 'DRIZZLE', 55: 'HEAVY DRIZZLE',
  56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE',
  61: 'LIGHT RAIN', 63: 'RAIN', 65: 'HEAVY RAIN',
  66: 'FREEZING RAIN', 67: 'FREEZING RAIN',
  71: 'LIGHT SNOW', 73: 'SNOW', 75: 'HEAVY SNOW', 77: 'SNOW GRAINS',
  80: 'RAIN SHOWERS', 81: 'RAIN SHOWERS', 82: 'HEAVY SHOWERS',
  85: 'SNOW SHOWERS', 86: 'SNOW SHOWERS',
  95: 'THUNDERSTORM', 96: 'THUNDERSTORM', 99: 'THUNDERSTORM'
};

let cacheFile = null;
let reading = null;
let inflight = null;

function init(userDataPath) {
  cacheFile = path.join(userDataPath, 'weather-cache.json');
  try {
    reading = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  } catch (e) {
    reading = null;
  }
}

function label(code) { return CODES[code] || 'UNKNOWN'; }

function snapshot(units) {
  if (!reading) return null;
  const tempC = reading.tempC;
  const temp = units === 'imperial' ? Math.round(tempC * 9 / 5 + 32) : Math.round(tempC);
  return {
    temp: temp,
    unit: units === 'imperial' ? 'F' : 'C',
    code: reading.code,
    label: label(reading.code),
    place: reading.place || null,
    fetchedAt: reading.fetchedAt,
    stale: Date.now() - (reading.fetchedAt || 0) > 3 * 3600000
  };
}

async function refresh(loc, place) {
  if (!loc || inflight) return inflight;
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.latitude.toFixed(3) +
    '&longitude=' + loc.longitude.toFixed(3) +
    '&current=temperature_2m,weather_code&timezone=auto';
  inflight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const cur = data.current || {};
      if (typeof cur.temperature_2m !== 'number') throw new Error('no temperature');
      reading = {
        tempC: cur.temperature_2m,
        code: cur.weather_code,
        place: place || null,
        fetchedAt: Date.now()
      };
      try { fs.writeFileSync(cacheFile, JSON.stringify(reading, null, 2)); } catch (e) { /* ignore */ }
    } catch (e) {
      /* keep the previous reading; `stale` in the snapshot says how old it is */
    } finally {
      clearTimeout(timer);
      inflight = null;
    }
    return reading;
  })();
  return inflight;
}

module.exports = { init, refresh, snapshot, label };
