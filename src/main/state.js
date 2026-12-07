'use strict';

const sun = require('../shared/sun');
const prayer = require('../shared/prayer');
const hijri = require('../shared/hijri');
const settings = require('./settings');
const power = require('./power');
const weather = require('./weather');
const scenes = require('./scenes');
const cities = require('../shared/cities');
const sceneText = require('../shared/scene-text');

const VERSION = require('../../package.json').version;

let loc = null;
let lastStats = null;
let sceneCache = { id: null, scene: null };
let sunDay = { key: null, times: null };
let prayerDay = { key: null, data: null };
let hijriDay = { key: null, data: null };

function setLocation(l) { loc = l; }
function getLocation() { return loc; }
function setStats(s) { lastStats = s; }

function dayKey(date, lat, lon, extra) {
  return date.getUTCFullYear() + '-' + date.getUTCMonth() + '-' + date.getUTCDate() +
    '|' + lat.toFixed(3) + '|' + lon.toFixed(3) + '|' + (extra || '');
}

function localZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
}

function build() {
  const now = new Date();
  const cfg = settings.get();

  if (sceneCache.id !== cfg.scene) {
    sceneCache = { id: cfg.scene, scene: scenes.resolve(cfg.scene) };
  }
  const scene = sceneCache.scene;

  const out = {
    now: now.getTime(),
    version: VERSION,
    timezone: localZone(),
    scene: scene ? { id: scene.id, name: scene.name, followSun: scene.followSun } : null,
    clock: { format: (cfg.clock && cfg.clock.format) || '24h' },
    sceneText: sceneText.resolve(cfg.sceneOptions && cfg.sceneOptions.text),
    /* The scene only listens for clicks while the user has asked for it. */
    interactive: !!(cfg.sceneOptions && cfg.sceneOptions.interactive),
    /* The sail mark, on unless it has been turned off. */
    mark: !(cfg.sceneOptions && cfg.sceneOptions.mark === false),
    location: loc,
    power: power.snapshot(),
    performance: { fps: power.frameRate(cfg) },
    stats: lastStats,
    sun: null,
    prayers: null,
    hijri: null,
    weather: null
  };

  if (loc) {
    const pos = sun.position(now, loc.latitude, loc.longitude);
    const key = dayKey(now, loc.latitude, loc.longitude);
    if (sunDay.key !== key) {
      sunDay = { key: key, times: sun.sunTimes(now, loc.latitude, loc.longitude) };
    }
    const t = sunDay.times;
    out.sun = {
      altitude: pos.altitude,
      azimuth: pos.azimuth,
      night: sun.nightFactor(pos.altitude),
      across: sun.azimuthAcrossScene(pos.azimuth),
      sunrise: t.sunrise ? t.sunrise.getTime() : null,
      sunset: t.sunset ? t.sunset.getTime() : null,
      civilDawn: t.civilDawn ? t.civilDawn.getTime() : null,
      civilDusk: t.civilDusk ? t.civilDusk.getTime() : null,
      solarNoon: t.solarNoon ? t.solarNoon.getTime() : null,
      dayLength: t.dayLength,
      polar: t.polar
    };

    const prayerCfg = (cfg.widgets.options && cfg.widgets.options.prayer) || {};
    /* The prayer city is its own setting: it can follow the detected location or
       be a city the user picked, whatever the scene is doing. */
    const prayerCity = prayerCfg.city && prayerCfg.city !== 'auto' ? cities.get(prayerCfg.city) : null;
    const pl = prayerCity || loc;
    const pkey = dayKey(now, pl.latitude, pl.longitude, prayerCfg.method + '|' + prayerCfg.madhab);
    if (prayerDay.key !== pkey) {
      prayerDay = { key: pkey, data: prayer.times(now, pl.latitude, pl.longitude, prayerCfg) };
    }
    const times = prayerDay.data.times;
    let next = prayer.next(times, now);
    if (!next) {
      const tomorrow = new Date(now.getTime() + 86400000);
      next = prayer.next(prayer.times(tomorrow, pl.latitude, pl.longitude, prayerCfg).times, now);
    }
    out.prayers = {
      times: {
        fajr: times.fajr ? times.fajr.getTime() : null,
        sunrise: times.sunrise ? times.sunrise.getTime() : null,
        dhuhr: times.dhuhr ? times.dhuhr.getTime() : null,
        asr: times.asr ? times.asr.getTime() : null,
        maghrib: times.maghrib ? times.maghrib.getTime() : null,
        isha: times.isha ? times.isha.getTime() : null
      },
      next: next ? { name: next.name, time: next.time.getTime() } : null,
      method: prayerDay.data.method,
      methodName: prayerDay.data.methodName,
      madhab: prayerDay.data.madhab,
      city: prayerCity ? prayerCity.id : 'auto',
      place: pl.label || null
    };

    const hkey = dayKey(now, 0, 0) + '|' + localZone();
    if (hijriDay.key !== hkey) {
      hijriDay = { key: hkey, data: hijri.format(now, localZone()) };
    }
    out.hijri = hijriDay.data;
  }

  const wcfg = cfg.widgets.options && cfg.widgets.options.weather ? cfg.widgets.options.weather : {};
  if (cfg.weather && cfg.weather.enabled !== false) {
    out.weather = weather.snapshot(wcfg.units);
  }

  return out;
}

module.exports = { build, setLocation, getLocation, setStats, VERSION };
