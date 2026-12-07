/* EYB Desktop - Hijri (Islamic) date, offline.
   UMD: `require('./hijri')` in the main process, `window.EYBHijri` in a page.

   Primary path is the Umm al-Qura calendar that ships inside ICU, which is what
   macOS and Chromium use for `islamic-umalqura`. If ICU does not carry that
   calendar, we fall back to the tabular (arithmetic) Islamic calendar, which can
   differ by a day from a sighting-based calendar. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EYBHijri = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MONTHS_EN = [
    'MUHARRAM', 'SAFAR', 'RABI AL-AWWAL', 'RABI AL-THANI',
    'JUMADA AL-ULA', 'JUMADA AL-AKHIRA', 'RAJAB', 'SHABAN',
    'RAMADAN', 'SHAWWAL', 'DHU AL-QADA', 'DHU AL-HIJJA'
  ];
  var MONTHS_AR = [
    'محرم', 'صفر', 'ربيع الأول', 'ربيع الثاني', 'جمادى الأولى', 'جمادى الآخرة',
    'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
  ];

  function fromICU(date, timeZone) {
    var opts = { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: timeZone || 'UTC' };
    var fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', opts);
    var parts = fmt.formatToParts(date);
    var got = {};
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].type === 'day' || parts[i].type === 'month' || parts[i].type === 'year') {
        got[parts[i].type] = parseInt(parts[i].value, 10);
      }
    }
    if (!got.year || !got.month || !got.day) throw new Error('no umalqura parts');
    return got;
  }

  /* Kuwaiti algorithm (tabular Islamic calendar). */
  function fromArithmetic(date) {
    var jd = Math.floor(date.getTime() / 86400000) + 2440588;
    var l0 = jd - 1948440 + 10632;
    var n = Math.floor((l0 - 1) / 10631);
    l0 = l0 - 10631 * n + 354;
    var j = Math.floor((10985 - l0) / 5316) * Math.floor((50 * l0) / 17719) +
      Math.floor(l0 / 5670) * Math.floor((43 * l0) / 15238);
    l0 = l0 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
      Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
    var month = Math.floor((24 * l0) / 709);
    var day = l0 - Math.floor((709 * month) / 24);
    var year = 30 * n + j - 30;
    return { year: year, month: month, day: day };
  }

  function format(date, timeZone) {
    var got;
    try {
      got = fromICU(date, timeZone);
    } catch (e) {
      got = fromArithmetic(date);
    }
    var m = Math.min(12, Math.max(1, got.month));
    return {
      year: got.year,
      month: m,
      day: got.day,
      monthName: MONTHS_EN[m - 1],
      monthNameAr: MONTHS_AR[m - 1],
      text: got.day + ' ' + MONTHS_EN[m - 1] + ' ' + got.year,
      textAr: got.day + ' ' + MONTHS_AR[m - 1] + ' ' + got.year,
      calendar: 'umalqura'
    };
  }

  return { format: format, MONTHS_EN: MONTHS_EN, MONTHS_AR: MONTHS_AR };
});
