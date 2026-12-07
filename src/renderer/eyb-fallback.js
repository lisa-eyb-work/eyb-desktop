/* Stand-in for the bridge when a page is opened outside the app (a scene opened
   straight in a browser, or a headless render). It gives the pages the same
   window.eyb shape, with the sun, prayers and Hijri date computed in the page.
   Inside the app the real preload bridge exists and this file does nothing.

   Query parameters understood here:
     ?lat=30.04&lon=31.24   coordinates to use (default Cairo)
     ?night=0.35            force the night factor, 0 = day, 1 = night
     ?across=0.5            force the sun's position across the scene, 0..1
     ?t=120                 freeze the animation at t seconds
     ?fps=30                frame rate
*/
(function (root) {
  'use strict';
  if (root.eyb) return;

  var params = new URLSearchParams(root.location.search);
  function num(name, fallback) {
    if (!params.has(name)) return fallback;
    var v = parseFloat(params.get(name));
    return isFinite(v) ? v : fallback;
  }

  var lat = num('lat', 30.0444);
  var lon = num('lon', 31.2357);
  var forcedNight = params.has('night') ? num('night', 0) : null;
  var forcedAcross = params.has('across') ? num('across', 0.5) : null;
  var forcedFps = num('fps', 30);
  var listeners = [];

  function zone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
  }

  function build() {
    var now = new Date();
    var sun = root.EYBSun ? root.EYBSun.position(now, lat, lon) : null;
    var times = root.EYBSun ? root.EYBSun.sunTimes(now, lat, lon) : null;
    var state = {
      now: now.getTime(),
      version: 'dev',
      timezone: zone(),
      location: { latitude: lat, longitude: lon, label: 'LOCAL', source: 'fallback' },
      scene: null,
      power: { onBattery: false, locked: false, suspended: false, idleSeconds: 0, idleState: 'active' },
      performance: { fps: forcedFps },
      stats: null,
      sun: sun ? {
        altitude: sun.altitude,
        azimuth: sun.azimuth,
        night: forcedNight == null ? root.EYBSun.nightFactor(sun.altitude) : forcedNight,
        across: forcedAcross == null ? root.EYBSun.azimuthAcrossScene(sun.azimuth) : forcedAcross,
        sunrise: times.sunrise ? times.sunrise.getTime() : null,
        sunset: times.sunset ? times.sunset.getTime() : null,
        civilDawn: times.civilDawn ? times.civilDawn.getTime() : null,
        civilDusk: times.civilDusk ? times.civilDusk.getTime() : null,
        solarNoon: times.solarNoon ? times.solarNoon.getTime() : null,
        dayLength: times.dayLength,
        polar: times.polar
      } : null,
      prayers: null,
      hijri: null,
      weather: null
    };

    if (root.EYBPrayer) {
      var p = root.EYBPrayer.times(now, lat, lon, { method: 'egyptian' });
      var t = p.times;
      var nxt = root.EYBPrayer.next(t, now);
      state.prayers = {
        times: {
          fajr: t.fajr && t.fajr.getTime(),
          sunrise: t.sunrise && t.sunrise.getTime(),
          dhuhr: t.dhuhr && t.dhuhr.getTime(),
          asr: t.asr && t.asr.getTime(),
          maghrib: t.maghrib && t.maghrib.getTime(),
          isha: t.isha && t.isha.getTime()
        },
        next: nxt ? { name: nxt.name, time: nxt.time.getTime() } : null,
        method: p.method,
        methodName: p.methodName,
        madhab: p.madhab
      };
    }
    if (root.EYBHijri) state.hijri = root.EYBHijri.format(now, zone());
    return state;
  }

  var current = build();
  setInterval(function () {
    current = build();
    for (var i = 0; i < listeners.length; i++) listeners[i](current);
  }, 1000);

  root.eyb = {
    apiVersion: 0,
    platform: 'browser',
    fallback: true,
    state: function () { return Promise.resolve(current); },
    onState: function (cb) { listeners.push(cb); },
    stats: function () { return Promise.resolve(null); },
    onStats: function () {},
    config: function () { return Promise.resolve(null); },
    catalog: function () { return Promise.resolve(null); },
    setWidget: function () { return Promise.resolve([]); },
    reload: function () {},
    openScenesFolder: function () {}
  };
})(window);
