/* EYB Desktop - solar position math.
   UMD: `require('./sun')` in the main process, `window.EYBSun` in a page.
   Algorithm: NOAA solar position (spreadsheet formulation), accurate to about a
   minute for sunrise/sunset at ordinary latitudes. No dependencies, no network. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EYBSun = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RAD = Math.PI / 180;
  var DEG = 180 / Math.PI;
  var MS_PER_MIN = 60000;

  function norm360(d) { d = d % 360; return d < 0 ? d + 360 : d; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function julianDay(date) { return date.getTime() / 86400000 + 2440587.5; }

  function utcMinutes(date) {
    return date.getUTCHours() * 60 + date.getUTCMinutes() +
      date.getUTCSeconds() / 60 + date.getUTCMilliseconds() / MS_PER_MIN;
  }

  /* declination (deg), equation of time (minutes) */
  function solarParams(date) {
    var jd = julianDay(date);
    var T = (jd - 2451545.0) / 36525;
    var L0 = norm360(280.46646 + T * (36000.76983 + 0.0003032 * T));
    var M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    var e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    var C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
      Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) +
      Math.sin(3 * M * RAD) * 0.000289;
    var omega = 125.04 - 1934.136 * T;
    var lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
    var eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    var eps = eps0 + 0.00256 * Math.cos(omega * RAD);
    var decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) * DEG;
    var y = Math.tan(eps * RAD / 2);
    var y2 = y * y;
    var eqTime = 4 * DEG * (
      y2 * Math.sin(2 * L0 * RAD) -
      2 * e * Math.sin(M * RAD) +
      4 * e * y2 * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) -
      0.5 * y2 * y2 * Math.sin(4 * L0 * RAD) -
      1.25 * e * e * Math.sin(2 * M * RAD)
    );
    return { declination: decl, equationOfTime: eqTime };
  }

  /* Sun altitude/azimuth now. azimuth: 0 = north, 90 = east, 180 = south, 270 = west. */
  function position(date, lat, lon) {
    var sp = solarParams(date);
    var tst = utcMinutes(date) + sp.equationOfTime + 4 * lon;
    var ha = tst / 4 - 180;
    var latR = lat * RAD, declR = sp.declination * RAD, haR = ha * RAD;
    var cosZ = Math.sin(latR) * Math.sin(declR) + Math.cos(latR) * Math.cos(declR) * Math.cos(haR);
    var zenith = Math.acos(clamp(cosZ, -1, 1)) * DEG;
    var az = Math.atan2(
      Math.sin(haR),
      Math.cos(haR) * Math.sin(latR) - Math.tan(declR) * Math.cos(latR)
    ) * DEG + 180;
    return {
      altitude: 90 - zenith,
      azimuth: norm360(az),
      declination: sp.declination,
      equationOfTime: sp.equationOfTime
    };
  }

  /* Hour angle (deg) at which the sun reaches `alt`, or null when it never does. */
  function hourAngleForAltitude(alt, lat, decl) {
    var c = (Math.sin(alt * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD)) /
      (Math.cos(lat * RAD) * Math.cos(decl * RAD));
    if (!isFinite(c) || c > 1 || c < -1) return null;
    return Math.acos(c) * DEG;
  }

  function utcMinutesToDate(date, minutes) {
    var base = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    return new Date(base + minutes * MS_PER_MIN);
  }

  function solarNoonMinutes(date, lon) {
    return 720 - 4 * lon - solarParams(date).equationOfTime;
  }

  /* Sunrise/sunset/twilight for the UTC day that contains `date`. */
  function sunTimes(date, lat, lon) {
    var sp = solarParams(date);
    var noon = 720 - 4 * lon - sp.equationOfTime;
    var out = {
      solarNoon: utcMinutesToDate(date, noon),
      sunrise: null,
      sunset: null,
      civilDawn: null,
      civilDusk: null,
      dayLength: 0,
      polar: null
    };
    var rise = hourAngleForAltitude(-0.833, lat, sp.declination);
    if (rise === null) {
      out.polar = position(date, lat, lon).altitude > 0 ? 'midnight-sun' : 'polar-night';
    } else {
      out.sunrise = utcMinutesToDate(date, noon - 4 * rise);
      out.sunset = utcMinutesToDate(date, noon + 4 * rise);
      out.dayLength = 8 * rise;
    }
    var civil = hourAngleForAltitude(-6, lat, sp.declination);
    if (civil !== null) {
      out.civilDawn = utcMinutesToDate(date, noon - 4 * civil);
      out.civilDusk = utcMinutesToDate(date, noon + 4 * civil);
    }
    return out;
  }

  function smoothstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /* How "night" the scene should look, from the sun's altitude.
     0 = full day sky (sun 8 deg or higher), 1 = full night (8 deg or lower). */
  function nightFactor(altitude) { return smoothstep(8, -8, altitude); }

  /* Where the sun sits across the scene, 0..1 from the east edge to the west edge.
     Derived from the azimuth so the light really travels as the day passes. */
  function azimuthAcrossScene(azimuth) {
    return clamp((norm360(azimuth) - 90) / 180, 0, 1);
  }

  return {
    position: position,
    sunTimes: sunTimes,
    solarParams: solarParams,
    solarNoonMinutes: solarNoonMinutes,
    hourAngleForAltitude: hourAngleForAltitude,
    nightFactor: nightFactor,
    azimuthAcrossScene: azimuthAcrossScene,
    smoothstep: smoothstep
  };
});
