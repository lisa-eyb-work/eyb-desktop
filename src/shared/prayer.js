/* EYB Desktop - prayer times, computed offline from the sun's position.
   UMD: `require('./prayer')` in the main process, `window.EYBPrayer` in a page.
   Standard solar method (the same one most prayer-time services use): each prayer
   is the moment the sun reaches a fixed depression angle below the horizon, except
   Dhuhr (solar noon) and Asr (shadow length). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sun'));
  else root.EYBPrayer = factory(root.EYBSun);
})(typeof self !== 'undefined' ? self : this, function (sun) {
  'use strict';

  var RAD = Math.PI / 180;
  var DEG = 180 / Math.PI;

  /* fajr/isha are sun depression angles in degrees; ishaMinutes is an alternative
     interval after maghrib (used by Umm al-Qura). asrFactor is the shadow-length
     multiplier: 1 = Shafi'i/majority, 2 = Hanafi. */
  var METHODS = {
    egyptian: { name: 'Egyptian General Authority of Survey', fajr: 19.5, isha: 17.5 },
    mwl: { name: 'Muslim World League', fajr: 18, isha: 17 },
    isna: { name: 'Islamic Society of North America', fajr: 15, isha: 15 },
    uaq: { name: 'Umm al-Qura, Makkah', fajr: 18.5, ishaMinutes: 90 },
    karachi: { name: 'University of Islamic Sciences, Karachi', fajr: 18, isha: 18 },
    dubai: { name: 'Dubai', fajr: 18.2, isha: 18.2 },
    turkey: { name: 'Diyanet (Turkey)', fajr: 18, isha: 17 },
    kuwait: { name: 'Kuwait', fajr: 18, isha: 17.5 },
    qatar: { name: 'Qatar', fajr: 18, isha: 90 },
    singapore: { name: 'Singapore (MUIS)', fajr: 20, isha: 18 }
  };

  var NAMES = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

  function minutesToDate(date, minutes) {
    var base = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    return new Date(base + minutes * 60000);
  }

  function atAngle(date, lat, lon, decl, noonMin, angle) {
    var ha = sun.hourAngleForAltitude(angle, lat, decl);
    if (ha === null) return null;
    return { rise: minutesToDate(date, noonMin - 4 * ha), set: minutesToDate(date, noonMin + 4 * ha) };
  }

  /* Returns { times: {fajr, sunrise, dhuhr, asr, maghrib, isha}, method, madhab }.
     Times are UTC instants; null when the sun never reaches that angle. */
  function times(date, lat, lon, opts) {
    opts = opts || {};
    var methodKey = opts.method && METHODS[opts.method] ? opts.method : 'egyptian';
    var method = METHODS[methodKey];
    var asrFactor = opts.madhab === 'hanafi' ? 2 : 1;
    var sp = sun.solarParams(date);
    var decl = sp.declination;
    var noonMin = 720 - 4 * lon - sp.equationOfTime;

    var out = { fajr: null, sunrise: null, dhuhr: null, asr: null, maghrib: null, isha: null };

    var fajr = atAngle(date, lat, lon, decl, noonMin, -method.fajr);
    if (fajr) out.fajr = fajr.rise;

    var rise = atAngle(date, lat, lon, decl, noonMin, -0.833);
    if (rise) { out.sunrise = rise.rise; out.maghrib = rise.set; }

    out.dhuhr = minutesToDate(date, noonMin);

    var asrAlt = Math.atan(1 / (asrFactor + Math.tan(Math.abs(lat - decl) * RAD))) * DEG;
    var asr = atAngle(date, lat, lon, decl, noonMin, asrAlt);
    if (asr) out.asr = asr.set;

    if (method.ishaMinutes) {
      if (out.maghrib) out.isha = new Date(out.maghrib.getTime() + method.ishaMinutes * 60000);
    } else {
      var isha = atAngle(date, lat, lon, decl, noonMin, -method.isha);
      if (isha) out.isha = isha.set;
    }

    return { times: out, method: methodKey, methodName: method.name, madhab: asrFactor === 2 ? 'hanafi' : 'shafi' };
  }

  /* The next prayer after `now` (looking into tomorrow when today's are done). */
  function next(timesByDay, now) {
    for (var i = 0; i < NAMES.length; i++) {
      var name = NAMES[i];
      var t = timesByDay[name];
      if (t && t.getTime() > now.getTime()) return { name: name, time: t };
    }
    return null;
  }

  function label(name) {
    return ({ fajr: 'FAJR', sunrise: 'SUNRISE', dhuhr: 'DHUHR', asr: 'ASR', maghrib: 'MAGHRIB', isha: 'ISHA' })[name] || String(name).toUpperCase();
  }

  return {
    METHODS: METHODS,
    NAMES: NAMES,
    times: times,
    next: next,
    label: label
  };
});
