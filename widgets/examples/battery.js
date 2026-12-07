/* A widget that uses live state: battery level, and whether the machine is on the
   battery or on power. `api.power()` comes from the main process (powerMonitor);
   the percentage comes from the page's Battery API, which macOS only exposes on
   machines that have a battery. */
EYB.widgets.register({
  id: 'battery',
  name: 'Battery (example)',
  interval: 5000,
  update: function (el, api) {
    var power = api.power();

    function draw(level) {
      var pct = typeof level === 'number' ? Math.round(level * 100) : null;
      api.paint(el, {
        title: 'BATTERY',
        right: power.onBattery ? 'ON BATTERY' : 'ON POWER',
        value: pct == null ? '--' : pct,
        unit: pct == null ? '' : '%',
        meter: pct == null ? 0 : pct,
        sub: power.locked ? 'SCREEN LOCKED' : ''
      });
    }

    if (el.__level !== undefined) { draw(el.__level); return; }

    if (navigator.getBattery) {
      navigator.getBattery().then(function (b) {
        el.__level = b.level;
        draw(b.level);
        b.addEventListener('levelchange', function () { el.__level = b.level; draw(b.level); });
      }).catch(function () { draw(null); });
    } else {
      draw(null);
    }
  }
});
