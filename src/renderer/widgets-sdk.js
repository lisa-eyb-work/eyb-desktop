/* EYB Desktop - widget SDK.
   A widget is a small script that draws one card. Register it and the host page
   places it in the stack, calls `update` on its interval and hands it the live
   state (sun, prayers, Hijri date, weather, system stats).

   Minimum viable widget:

     EYB.widgets.register({
       id: 'hello',
       name: 'Hello',
       interval: 60000,
       update: function (el, api) {
         api.paint(el, { title: 'HELLO', right: 'EYB', value: 'WORLD', sub: 'FROM A WIDGET' });
       }
     });

   The card markup (and therefore the pixel look) comes from api.card / api.paint,
   so a third-party widget looks exactly like the built-in ones. */
(function (root) {
  'use strict';

  var EYB = root.EYB = root.EYB || {};
  var SEG = 14;

  var registry = Object.create(null);
  var instances = [];
  var listeners = [];
  var stats = null;
  var state = null;
  var options = {};
  var catalog = [];
  var mount = null;
  var config = null;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  /* The approved meter: 14 segments, teal, amber from 85%. */
  function meterHTML(pct, warnAt) {
    var on = Math.round((Math.max(0, Math.min(100, pct || 0)) / 100) * SEG);
    var cls = (pct || 0) >= (warnAt == null ? 85 : warnAt) ? 'warn' : 'on';
    var out = '<div class="meter">';
    for (var i = 0; i < SEG; i++) out += '<i class="' + (i < on ? cls : '') + '"></i>';
    return out + '</div>';
  }

  function cardHTML(o) {
    o = o || {};
    var head = '<div class="head"><span>' + esc(o.title) + '</span><span>' + esc(o.right) + '</span></div>';
    var body = o.html != null ? o.html : esc(o.value == null ? '--' : o.value);
    var big = '<div class="big">' + body + (o.unit ? '<small>' + esc(o.unit) + '</small>' : '') + '</div>';
    var meter = o.meter == null ? '' : meterHTML(o.meter, o.meterWarn);
    var sub = o.sub ? '<div class="sub">' + esc(o.sub) + '</div>' : '';
    return '<div class="card">' + head + big + meter + sub + '</div>';
  }

  /* The clock format is a setting: 24h or 12h, for every place a time is shown. */
  function clockFormat() {
    var c = state && state.clock && state.clock.format;
    return c === '12h' ? '12h' : '24h';
  }
  function fmtTime(d) {
    if (typeof EYBClock !== 'undefined' && EYBClock && EYBClock.format) return EYBClock.format(d, clockFormat());
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtDuration(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    if (h > 0) return h + 'H ' + pad2(m) + 'M';
    if (m > 0) return m + 'M ' + pad2(sec) + 'S';
    return sec + 'S';
  }

  function notify(event) {
    for (var i = 0; i < listeners.length; i++) {
      if (listeners[i].event === event) {
        try { listeners[i].cb(event === 'stats' ? stats : state); } catch (e) { /* ignore */ }
      }
    }
  }

  function makeApi(id) {
    return {
      id: id,
      options: options[id] || {},
      now: function () { return new Date(); },
      state: function () { return state; },
      stats: function () { return stats; },
      sun: function () { return state && state.sun; },
      prayers: function () { return state && state.prayers; },
      hijri: function () { return state && state.hijri; },
      weather: function () { return state && state.weather; },
      location: function () { return state && state.location; },
      power: function () { return (state && state.power) || {}; },
      card: cardHTML,
      meter: meterHTML,
      paint: function (el, o) {
        var slot = el.querySelector ? el.querySelector('.slot') : null;
        (slot || el).innerHTML = cardHTML(o);
      },
      fmt: { time: fmtTime, duration: fmtDuration, pad: pad2 },
      on: function (event, cb) { listeners.push({ event: event, cb: cb }); }
    };
  }

  function paused() {
    var p = state && state.power;
    return !!(p && (p.locked || p.suspended));
  }

  function run(inst) {
    if (paused() && inst.def.runWhenLocked !== true) return;
    try {
      inst.def.update(inst.el, inst.api);
    } catch (e) {
      if (root.console) console.error('[eyb] widget "' + inst.id + '" failed:', e);
    }
  }

  function mountWidget(id, def) {
    var el = document.createElement('div');
    el.className = 'widget';
    el.setAttribute('data-widget', id);
    var slot = document.createElement('div');
    slot.className = 'slot';
    el.appendChild(slot);
    mount.appendChild(el);
    var inst = { id: id, def: def, el: el, api: makeApi(id), timer: null };
    instances.push(inst);
    run(inst);
    var every = def.interval === 0 ? 0 : (def.interval || 1000);
    if (every > 0) inst.timer = setInterval(function () { run(inst); }, every);
    return inst;
  }

  function loadScript(src) {
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(true); };
      s.onerror = function () {
        if (s.parentNode) s.parentNode.removeChild(s);
        resolve(false);
      };
      document.head.appendChild(s);
    });
  }

  async function ensureLoaded(id) {
    if (registry[id]) return true;
    var candidates = [];
    for (var i = 0; i < catalog.length; i++) if (catalog[i].id === id) candidates.push(catalog[i].file);
    candidates.push('builtin/' + id + '.js', 'examples/' + id + '.js');
    for (var c = 0; c < candidates.length; c++) {
      if (await loadScript(candidates[c])) return true;
    }
    return false;
  }

  /* Boot the layer: read the config, load the enabled widget scripts, mount them. */
  async function boot(o) {
    o = o || {};
    mount = o.mount || document.getElementById('stack');

    if (root.eyb) {
      try { catalog = ((await root.eyb.catalog()) || {}).widgets || []; } catch (e) { catalog = []; }
      var cfg = null;
      try { cfg = await root.eyb.config(); } catch (e) { cfg = null; }
      config = cfg;
      if (root.eyb.onState) root.eyb.onState(function (s) { state = s; notify('state'); });
      if (root.eyb.onStats) root.eyb.onStats(function (s) { stats = s; notify('stats'); });
      try { state = await root.eyb.state(); } catch (e) { /* keep null */ }
      try { stats = await root.eyb.stats(); } catch (e) { /* keep null */ }
      if (cfg) {
        if (cfg.widgets && cfg.widgets.enabled) o.defaults = cfg.widgets.enabled;
        if (cfg.widgets && cfg.widgets.options) options = cfg.widgets.options;
      }
    }
    if (o.options) options = Object.assign({}, options, o.options);

    var enabled = o.defaults || [];
    for (var i = 0; i < enabled.length; i++) await ensureLoaded(enabled[i]);
    for (var j = 0; j < enabled.length; j++) {
      var def = registry[enabled[j]];
      if (def) mountWidget(enabled[j], def);
    }
    notify('state');
    notify('stats');
    return instances.length;
  }

  EYB.widgets = {
    register: function (def) {
      if (!def || !def.id || typeof def.update !== 'function') {
        throw new Error('EYB.widgets.register needs { id, update(el, api) }');
      }
      registry[def.id] = def;
      return def;
    },
    has: function (id) { return !!registry[id]; },
    list: function () { return Object.keys(registry); },
    boot: boot,
    instances: function () { return instances.slice(); },
    refresh: function () { for (var i = 0; i < instances.length; i++) run(instances[i]); },
    card: cardHTML,
    meter: meterHTML,
    config: function () { return config; },
    state: function () { return state; },
    stats: function () { return stats; }
  };
})(window);
