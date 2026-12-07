/* RAM - used percentage, absolute GB in the header. */
EYB.widgets.register({
  id: 'ram',
  name: 'RAM',
  interval: 2000,
  update: function (el, api) {
    var s = api.stats();
    var gb = function (b) { return (b / 1073741824).toFixed(0); };
    var pct = s ? Math.round((s.memUsed / s.memTotal) * 100) : 0;
    api.paint(el, {
      title: 'RAM',
      right: s ? gb(s.memUsed) + '/' + gb(s.memTotal) + 'G' : '--',
      value: s ? pct : '--',
      unit: '%',
      meter: pct
    });
  }
});
