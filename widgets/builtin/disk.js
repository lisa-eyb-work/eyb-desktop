/* DISK - used percentage of the boot volume. */
EYB.widgets.register({
  id: 'disk',
  name: 'Disk',
  interval: 2000,
  update: function (el, api) {
    var s = api.stats();
    var gb = function (b) { return (b / 1073741824).toFixed(0); };
    var pct = s && s.diskTotal ? Math.round((s.diskUsed / s.diskTotal) * 100) : 0;
    api.paint(el, {
      title: 'DISK',
      right: s ? gb(s.diskUsed) + '/' + gb(s.diskTotal) + 'G' : '--',
      value: s ? pct : '--',
      unit: '%',
      meter: pct
    });
  }
});
