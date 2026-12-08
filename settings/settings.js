'use strict';

/* The settings window. Every control writes one leaf of settings.json through
   `eyb.patch`, and the main process applies the side effect (rebuild the scene,
   reload the widgets, re-resolve the location, change the desktop picture).
   Nothing here holds state of its own: the config the main process returns is
   what gets drawn, so the window can never drift from the file. */
(function () {
  var api = window.eyb || {};
  var cfg = null;
  var cities = [];
  var methods = [];
  var widgets = [];
  var desktopPictureOn = false;
  var loginOn = false;
  var resetArmed = 0;
  var website = '';

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function get(path) {
    return path.split('.').reduce(function (o, k) {
      return o == null ? undefined : o[k];
    }, cfg);
  }

  /* "a.b.c" + value -> { a: { b: { c: value } } } */
  function patchFor(path, value) {
    var keys = path.split('.');
    var out = {};
    var at = out;
    for (var i = 0; i < keys.length - 1; i++) { at[keys[i]] = {}; at = at[keys[i]]; }
    at[keys[keys.length - 1]] = value;
    return out;
  }

  function push(patch) {
    return Promise.resolve(api.patch ? api.patch(patch) : null).then(function (next) {
      if (next) cfg = next;
      draw();
    }).catch(function () { draw(); });
  }

  function opts(select, list, selected) {
    select.innerHTML = '';
    list.forEach(function (item) {
      var o = make('option', null, item.label);
      o.value = item.value;
      if (String(item.value) === String(selected)) o.selected = true;
      select.appendChild(o);
    });
  }

  function fmtRange(id, v) {
    if (id === 'idleAfterSeconds') return Math.round(v / 60) + ' MIN';
    return v + ' FPS';
  }

  /* ---------- drawing ---------- */

  function drawThumbs() {
    var box = $('#thumbs');
    box.innerHTML = '';
    var tones = {
      aswan: ['#7b2f5e', '#1b4a63'],
      cairo: ['#2b2050', '#22304f'],
      dunes: ['#6a3d1f', '#8a6a2a']
    };
    widgets = widgets || [];
    (window.__scenes || []).forEach(function (s) {
      var t = make('button', 'thumb' + (get('scene') === s.id ? ' on' : ''));
      t.setAttribute('data-scene', s.id);
      var tone = tones[s.id] || ['#2b2050', '#22304f'];
      var u = make('u'); u.style.background = tone[0];
      var i = make('i'); i.style.background = tone[1];
      var em = make('em', null, String(s.name || s.id).toUpperCase().split(' ')[0]);
      t.appendChild(u); t.appendChild(i); t.appendChild(em);
      t.addEventListener('click', function () { push({ scene: s.id }); });
      box.appendChild(t);
    });
  }

  function drawWidgets() {
    var box = $('#widgets');
    box.innerHTML = '';
    var on = (get('widgets.enabled') || []);
    widgets.forEach(function (w) {
      var row = make('div', 'row');
      var lbl = make('span', 'lbl');
      lbl.appendChild(make('span', 'grip', '::'));
      lbl.appendChild(document.createTextNode(String(w.name || w.id).toUpperCase()));
      var sw = make('button', 'sw' + (on.indexOf(w.id) !== -1 ? ' on' : ''));
      sw.setAttribute('data-widget', w.id);
      sw.setAttribute('aria-label', w.name || w.id);
      sw.appendChild(make('i'));
      sw.addEventListener('click', function () {
        var isOn = on.indexOf(w.id) !== -1;
        Promise.resolve(api.setWidget(w.id, !isOn)).then(function (list) {
          if (list) cfg.widgets.enabled = list;
          draw();
        });
      });
      row.appendChild(lbl);
      row.appendChild(sw);
      box.appendChild(row);
    });
  }

  function drawControls() {
    $$('[data-path]').forEach(function (node) {
      var path = node.getAttribute('data-path');
      var value = get(path);

      if (node.classList.contains('sw')) {
        node.classList.toggle('on', !!value);
        return;
      }
      if (node.classList.contains('seg')) {
        Array.prototype.forEach.call(node.children, function (b) {
          b.classList.toggle('on', String(b.getAttribute('data-value')) === String(value));
        });
        return;
      }
      if (node.tagName === 'SELECT') {
        if (node.id === 'prayer-city') {
          opts(node, [{ label: 'AUTO (DETECTED LOCATION)', value: 'auto' }].concat(
            cities.map(function (c) { return { label: c.label, value: c.id }; })
          ), value || 'auto');
        } else if (node.id === 'prayer-method') {
          opts(node, methods.map(function (m) { return { label: m.name, value: m.id }; }), value);
        } else if (node.id === 'weather-refresh') {
          opts(node, [10, 20, 60].map(function (m) { return { label: m + ' MIN', value: m }; }), value);
        } else if (node.id === 'updates-interval') {
          opts(node, [12, 24, 48].map(function (h) { return { label: h + ' HOURS', value: h }; }), value);
        } else if (node.id === 'location-city') {
          var loc = get('location') || {};
          var auto = loc.ipLookup !== false && loc.latitude == null;
          var list = [{ label: 'AUTO (TIME ZONE, THEN IP)', value: 'auto' }];
          cities.forEach(function (c) { list.push({ label: c.label, value: c.id }); });
          var current = 'auto';
          if (!auto && loc.latitude != null) {
            cities.forEach(function (c) {
              if (Math.abs(c.latitude - loc.latitude) < 0.001 && Math.abs(c.longitude - loc.longitude) < 0.001) current = c.id;
            });
          }
          opts(node, list, current);
        }
        return;
      }
      if (node.tagName === 'INPUT' && node.type === 'range') {
        node.value = value;
        var lab = $('#' + node.id + '-val');
        if (lab) lab.textContent = fmtRange(node.id, value);
        return;
      }
    });

    var sw = $('[data-desktop-picture]');
    if (sw) sw.classList.toggle('on', desktopPictureOn);
    var login = $('[data-login]');
    if (login) login.classList.toggle('on', !!loginOn);

    var det = $('#detected');
    if (det) {
      var l = get('location') || {};
      det.textContent = l.label ? String(l.label).toUpperCase() : 'FROM TIME ZONE';
    }
  }

  /* The words on the art: cleaned with the same rule the scene prints by, so the
     counter and the preview can never promise something the sail cannot hold. */
  function words() {
    var t = get('sceneOptions.text') || {};
    var rules = window.EYBSceneText;
    return {
      sail: rules ? rules.sail(t.sail) : String(t.sail || ''),
      ship: rules ? rules.ship(t.ship) : String(t.ship || '')
    };
  }

  function drawWords() {
    var w = words();
    var rules = window.EYBSceneText;
    var limits = (rules && rules.LIMITS) || { sail: 8, ship: 17 };
    var sailInput = $('[data-text="sail"]');
    var shipInput = $('[data-text="ship"]');
    if (sailInput) sailInput.value = w.sail;
    if (shipInput) shipInput.value = w.ship;
    if ($('#sail-count')) {
      $('#sail-count').textContent = w.sail.length + ' / ' + limits.sail + '  (3 on the sunset sail)';
    }
    if ($('#ship-count')) $('#ship-count').textContent = w.ship.length + ' / ' + limits.ship;
    previewWords(w);
  }

  /* The preview uses the scene's own 3x5 font, so it is the glyphs he will get. */
  function previewWords(w) {
    var font = window.EYBMicroFont;
    if (!font) return;
    var sail = $('#sail-preview');
    if (sail) {
      var c = sail.getContext('2d');
      c.clearRect(0, 0, sail.width, sail.height);
      /* The sail carries one line now, so the preview shows one line. */
      var line = window.EYBSceneText ? window.EYBSceneText.sail(w.sail) : w.sail;
      var scale = 4;
      var width = font.width(line) * scale;
      font.draw(c, line, Math.round((sail.width - width) / 2), 8, scale, '#f0e6d2');
    }
    var ship = $('#ship-preview');
    if (ship) {
      var s2 = ship.getContext('2d');
      s2.clearRect(0, 0, ship.width, ship.height);
      var width2 = font.width(w.ship) * 3;
      font.draw(s2, w.ship, Math.max(2, Math.round((ship.width - width2) / 2)), 6, 3, '#cfd3f5');
    }
  }

  function draw() {
    if (!cfg) return;
    var v = cfg.version || (window.__version || '');
    if ($('#ver')) $('#ver').textContent = v;
    if ($('#foot-ver')) $('#foot-ver').textContent = 'EYB DESKTOP ' + v;
    if ($('#foot-site') && website) {
      $('#foot-site').textContent = website.replace(/^https?:\/\//, '').toUpperCase();
      $('#foot-site').title = website;
    }
    drawThumbs();
    drawWidgets();
    drawControls();
    drawWords();
  }

  /* ---------- wiring ---------- */

  function onToggle(node) {
    var path = node.getAttribute('data-path');
    push(patchFor(path, !get(path)));
  }

  function onSeg(node, button) {
    var path = node.getAttribute('data-path');
    var value = button && button.getAttribute ? button.getAttribute('data-value') : null;
    if (value == null) return;
    push(patchFor(path, value));
  }

  function onSelect(node) {
    var path = node.getAttribute('data-path');
    var raw = node.value;
    if (path === 'location') {
      if (raw === 'auto') {
        push({ location: { latitude: null, longitude: null, label: null, ipLookup: true } });
      } else {
        var c = cities.filter(function (x) { return x.id === raw; })[0];
        if (c) push({ location: { latitude: c.latitude, longitude: c.longitude, label: c.label, ipLookup: false } });
      }
      return;
    }
    var numeric = path === 'weather.refreshMinutes' || path === 'updates.intervalHours';
    push(patchFor(path, numeric ? Number(raw) : raw));
  }

  function onRange(node, commit) {
    var path = node.getAttribute('data-path');
    var value = Number(node.value);
    var lab = $('#' + node.id + '-val');
    if (lab) lab.textContent = fmtRange(node.id, value);
    if (commit) push(patchFor(path, value));
  }

  function action(name, node) {
    if (name === 'close') { if (api.close) api.close(); return; }
    if (name === 'menubar') { if (api.openSystem) api.openSystem('menubar'); return; }
    if (name === 'website') { if (api.openWebsite) api.openWebsite(); return; }
    if (name === 'reset-sail' || name === 'reset-ship') {
      var which = name === 'reset-sail' ? 'sail' : 'ship';
      var d = (window.EYBSceneText && window.EYBSceneText.DEFAULT_TEXT) || { sail: 'EYB TECH', ship: 'EYBTECH.COM' };
      var patch = { sceneOptions: { text: {} } };
      patch.sceneOptions.text[which] = d[which];
      push(patch);
      return;
    }
    if (name === 'layout') { if (api.editLayout) api.editLayout(); return; }
    if (name === 'reset-layout') { if (api.resetLayout) Promise.resolve(api.resetLayout()).then(draw); return; }
    if (name === 'scenes-folder') { if (api.openScenesFolder) api.openScenesFolder(); return; }
    if (name === 'check-now') {
      var s = $('#update-status');
      if (s) s.textContent = 'CHECKING...';
      if (api.checkNow) {
        Promise.resolve(api.checkNow()).then(function (st) { if (s) s.textContent = statusText(st); });
      }
      return;
    }
    if (name === 'reset-all') {
      var now = Date.now();
      if (!resetArmed || now - resetArmed > 3000) {
        resetArmed = now;
        node.textContent = 'CLICK AGAIN TO RESET';
        setTimeout(function () { node.textContent = 'RESET ALL'; }, 3000);
        return;
      }
      resetArmed = 0;
      node.textContent = 'RESET ALL';
      if (api.resetSettings) Promise.resolve(api.resetSettings()).then(function (next) { if (next) cfg = next; draw(); });
    }
  }

  function statusText(st) {
    if (!st) return '--';
    if (st.error) return String(st.error).toUpperCase().slice(0, 40);
    if (st.available) return 'VERSION ' + st.version + ' IS OUT';
    if (st.version) return 'UP TO DATE (' + st.version + ')';
    return 'UP TO DATE';
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    var node = t.closest ? t.closest('[data-action],[data-path],[data-widget],[data-desktop-picture],[data-login]') : null;
    if (!node) return;
    if (node.hasAttribute('data-action')) { action(node.getAttribute('data-action'), node); return; }
    if (node.hasAttribute('data-widget')) return; /* handled in drawWidgets */
    if (node.hasAttribute('data-desktop-picture')) {
      var next = !desktopPictureOn;
      Promise.resolve(api.setDesktopPicture ? api.setDesktopPicture(next) : null).then(function (r) {
        desktopPictureOn = !!(r && r.on);
        var note = $('[data-desktop-picture-note]');
        if (r && r.denied) {
          if (!note) {
            note = make('div', 'note warn');
            note.setAttribute('data-desktop-picture-note', '1');
            var card = $('[data-desktop-picture]').closest('.card');
            card.appendChild(note);
          }
          note.textContent = 'macOS blocked the picture change. Allow EYB Desktop under Privacy & Security > Automation > System Events, then try again.';
        } else if (note) {
          note.remove();
        }
        draw();
      });
      return;
    }
    if (node.hasAttribute('data-login')) {
      var on = !loginOn;
      Promise.resolve(api.setLoginItem ? api.setLoginItem(on) : null).then(function (r) {
        loginOn = typeof r === 'boolean' ? r : on;
        draw();
      });
      return;
    }
    if (node.classList && node.classList.contains('sw')) { onToggle(node); return; }
    /* The clicked element is the button inside the segment; the node the selector
       matched is the segment itself, which carries the setting path. */
    var seg = node.closest ? node.closest('.seg[data-path]') : null;
    if (seg) { onSeg(seg, t); return; }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.tagName === 'SELECT' && t.hasAttribute('data-path')) onSelect(t);
    if (t.tagName === 'INPUT' && t.type === 'range') onRange(t, true);
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.tagName === 'INPUT' && t.type === 'range') onRange(t, false);
    if (t.tagName === 'INPUT' && t.hasAttribute('data-text')) {
      /* Live: clean as he types so the counter and the preview stay honest, and
         write on every keystroke so the wallpaper changes with the window. */
      var which = t.getAttribute('data-text');
      var rules = window.EYBSceneText;
      var cleaned = rules ? (which === 'sail' ? rules.sail(t.value) : rules.ship(t.value)) : t.value;
      if (cleaned !== t.value) t.value = cleaned;
      var limits = (rules && rules.LIMITS) || { sail: 8, ship: 17 };
      var counter = $('#' + which + '-count');
      if (counter) counter.textContent = cleaned.length + ' / ' + limits[which];
      var preview = { sail: cleaned, ship: cleaned };
      var current = words();
      previewWords(which === 'sail' ? { sail: cleaned, ship: current.ship } : { sail: current.sail, ship: cleaned });
      var patch2 = { sceneOptions: { text: {} } };
      patch2.sceneOptions.text[which] = cleaned;
      push(patch2);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && api.close) api.close();
  });

  /* Which rows mean anything on this OS. The menu bar is macOS's own layer and its
     System Setting has no Windows equivalent, so the row is not shown there; the
     desktop picture has a different caveat on each platform. */
  function applyPlatform() {
    var plat = api.platform || '';
    if (plat === 'darwin') document.body.classList.add('mac');
    if (plat !== 'darwin') {
      $$('[data-macos-only]').forEach(function (n) { n.style.display = 'none'; });
    }
    var slot = $('[data-platform-note]');
    if (slot) {
      slot.textContent = plat === 'darwin'
        ? 'macOS asks once for permission to change the picture.'
        : plat === 'win32'
          ? 'Windows keeps your old wallpaper and puts it back when you switch this off.'
          : '';
    }
  }

  function boot() {
    applyPlatform();
    var loads = [
      api.config ? api.config() : Promise.resolve(null),
      api.cities ? api.cities() : Promise.resolve([]),
      api.prayerMethods ? api.prayerMethods() : Promise.resolve([]),
      api.widgetList ? api.widgetList() : Promise.resolve([]),
      api.scenes ? api.scenes() : Promise.resolve([]),
      api.loginItem ? api.loginItem() : Promise.resolve(false),
      api.updateStatus ? api.updateStatus() : Promise.resolve(null),
      api.links ? api.links() : Promise.resolve(null)
    ];
    Promise.all(loads).then(function (r) {
      cfg = r[0] || {};
      cities = r[1] || [];
      methods = r[2] || [];
      widgets = (r[3] && r[3].widgets) || r[3] || [];
      window.__scenes = r[4] || [];
      loginOn = !!r[5];
      desktopPictureOn = !!(cfg.desktopPicture && cfg.desktopPicture.on);
      var st = $('#update-status');
      if (st) st.textContent = statusText(r[6]);
      website = (r[7] && r[7].website) || '';
      try {
        draw();
      } catch (e) {
        /* A window that draws nothing is worse than one that says why. */
        window.__drawError = String(e && e.stack || e);
        if ($('#foot-ver')) $('#foot-ver').textContent = 'DRAW FAILED: ' + String(e && e.message || e);
      }
      if (api.onConfig) api.onConfig(function (next) { if (next) { cfg = next; draw(); } });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
