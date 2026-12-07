/* CPU - load percentage and a 14-segment meter. */
EYB.widgets.register({
  id: 'cpu',
  name: 'CPU',
  interval: 2000,
  update: function (el, api) {
    var s = api.stats();
    api.paint(el, {
      title: 'CPU',
      right: s ? s.cores + ' CORES' : '--',
      value: s ? s.cpu : '--',
      unit: '%',
      meter: s ? s.cpu : 0
    });
  }
});
