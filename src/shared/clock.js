'use strict';

/* One clock format for the whole app: the clock widget, the prayer card and the
   menu bar text icon all read the same setting, so they can never disagree. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EYBClock = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var MODES = ['24h', '12h'];

  function mode(v) { return v === '12h' ? '12h' : '24h'; }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function format(date, m) {
    var d = date instanceof Date ? date : new Date(date);
    if (mode(m) === '12h') {
      var h = d.getHours() % 12;
      if (h === 0) h = 12;
      return h + ':' + pad2(d.getMinutes()) + (d.getHours() < 12 ? ' AM' : ' PM');
    }
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  return { MODES: MODES, mode: mode, format: format, pad2: pad2 };
});
