/* EYB Desktop - widget layout editor.
   Turns the fixed right-hand column into free placement: drag a card anywhere,
   drag its bottom-right corner to resize, and the layout is saved to settings.json
   when you leave edit mode. Opened from the menu bar (Widgets -> Edit widget
   layout); until the first edit the stack stays exactly as it always looked.

   Loaded after widgets-sdk.js. Call EYB.layout.attach() once the widgets are
   mounted. */
(function (root) {
  'use strict';

  var EYB = root.EYB = root.EYB || {};
  var GRID = 8;          /* snapping, in CSS pixels */
  var MIN_W = 150;
  var MIN_H = 56;

  var stack = null;
  var insts = [];
  var boxes = {};
  var free = false;
  var editing = false;
  var saveTimer = null;
  var lastOver = false;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function byId(id) {
    for (var i = 0; i < insts.length; i++) if (insts[i].id === id) return insts[i];
    return null;
  }

  function place(id) {
    var b = boxes[id];
    var inst = byId(id);
    if (!b || !inst) return;
    inst.el.style.left = b.x + 'px';
    inst.el.style.top = b.y + 'px';
    inst.el.style.width = b.w + 'px';
    inst.el.style.height = b.h + 'px';
  }

  /* Measure the flex column once and freeze it into absolute boxes, so the first
     drag starts from exactly what is on screen. */
  function ensureFree() {
    if (free) return;
    var measured = insts.map(function (inst) {
      var r = inst.el.getBoundingClientRect();
      return { id: inst.id, x: r.left, y: r.top, w: r.width, h: r.height };
    });
    stack.classList.add('free');
    free = true;
    measured.forEach(function (m) {
      if (!boxes[m.id]) boxes[m.id] = { x: Math.round(m.x), y: Math.round(m.y), w: Math.round(m.w), h: Math.round(m.h) };
      place(m.id);
    });
  }

  function persist(now) {
    clearTimeout(saveTimer);
    function send() {
      if (root.eyb && root.eyb.saveLayout) {
        try { root.eyb.saveLayout(boxes); } catch (e) { /* nothing to do */ }
      }
    }
    if (now) send(); else saveTimer = setTimeout(send, 400);
  }

  function setEditing(on) {
    editing = !!on;
    if (editing) ensureFree();
    root.document.body.classList.toggle('editing', editing);
    if (!editing) persist(true);
  }

  function onDragStart(inst, e) {
    if (!editing) return;
    if (e.target && e.target.className === 'resize') return;
    var startX = e.clientX, startY = e.clientY;
    var box = boxes[inst.id];
    if (!box) return;
    var originX = box.x, originY = box.y;

    function move(ev) {
      var nx = Math.round((originX + ev.clientX - startX) / GRID) * GRID;
      var ny = Math.round((originY + ev.clientY - startY) / GRID) * GRID;
      box.x = clamp(nx, 0, root.innerWidth - 80);
      box.y = clamp(ny, 0, root.innerHeight - 40);
      place(inst.id);
    }
    function up() {
      root.document.removeEventListener('mousemove', move, true);
      root.document.removeEventListener('mouseup', up, true);
      persist(false);
    }
    root.document.addEventListener('mousemove', move, true);
    root.document.addEventListener('mouseup', up, true);
    e.preventDefault();
    e.stopPropagation();
  }

  function onResizeStart(inst, e) {
    if (!editing) return;
    var startX = e.clientX, startY = e.clientY;
    var box = boxes[inst.id];
    if (!box) return;
    var originW = box.w, originH = box.h;

    function move(ev) {
      var w = Math.round((originW + ev.clientX - startX) / GRID) * GRID;
      var h = Math.round((originH + ev.clientY - startY) / GRID) * GRID;
      box.w = clamp(w, MIN_W, root.innerWidth - box.x);
      box.h = clamp(h, MIN_H, root.innerHeight - box.y);
      place(inst.id);
    }
    function up() {
      root.document.removeEventListener('mousemove', move, true);
      root.document.removeEventListener('mouseup', up, true);
      persist(false);
    }
    root.document.addEventListener('mousemove', move, true);
    root.document.addEventListener('mouseup', up, true);
    e.preventDefault();
    e.stopPropagation();
  }

  /* Tell the main process when the pointer is over a card, so the desktop-level
     layer stops ignoring the mouse only then. */
  function watchPointer() {
    root.document.addEventListener('mousemove', function (e) {
      if (editing) return;
      var over = !!(e.target && e.target.closest && e.target.closest('.widget'));
      if (over !== lastOver) {
        lastOver = over;
        if (root.eyb && root.eyb.pointerOver) root.eyb.pointerOver(over);
      }
    }, true);
    root.document.addEventListener('mouseleave', function () {
      if (!lastOver) return;
      lastOver = false;
      if (root.eyb && root.eyb.pointerOver) root.eyb.pointerOver(false);
    });
  }

  function addHint() {
    if (root.document.getElementById('hint')) return;
    var el = root.document.createElement('div');
    el.id = 'hint';
    el.textContent = 'DRAG TO MOVE · CORNER TO RESIZE · MENU BAR TO FINISH';
    root.document.body.appendChild(el);
  }

  function attach() {
    stack = root.document.getElementById('stack');
    insts = EYB.widgets.instances();
    if (!stack || !insts.length) return;

    var cfg = EYB.widgets.config && EYB.widgets.config();
    var saved = (cfg && cfg.widgets && cfg.widgets.layout) || {};

    insts.forEach(function (inst) {
      var handle = root.document.createElement('i');
      handle.className = 'resize';
      inst.el.appendChild(handle);
      inst.el.addEventListener('mousedown', function (e) { onDragStart(inst, e); });
      handle.addEventListener('mousedown', function (e) { onResizeStart(inst, e); });
    });

    if (Object.keys(saved).length) {
      ensureFree();
      Object.keys(saved).forEach(function (id) {
        var b = saved[id];
        if (!b || !byId(id)) return;
        boxes[id] = { x: b.x, y: b.y, w: b.w, h: b.h };
        place(id);
      });
    }

    addHint();
    watchPointer();

    if (root.eyb && root.eyb.onLayoutEdit) root.eyb.onLayoutEdit(setEditing);
  }

  EYB.layout = {
    attach: attach,
    setEditing: setEditing,
    boxes: function () { return boxes; },
    reset: function () {
      boxes = {};
      stack.classList.remove('free');
      free = false;
      insts.forEach(function (inst) {
        inst.el.style.left = inst.el.style.top = inst.el.style.width = inst.el.style.height = '';
      });
    }
  };
})(window);
