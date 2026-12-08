'use strict';

/* Stage one of the living scene: a fisherman on the bank you can pick up and throw,
   the splash and the ripples he makes, the fish that jumps when you click the
   water, and the swim back to the bank where he wrings out his robe.

   The motion is EYBSandbox's: one body, one integrator, the same gesture always
   behaving the same way. This file only draws it, in the layer's own pixel space
   (1800x982) on a canvas above the art. */

(function () {
  var LAYER_W = 1800, LAYER_H = 982;
  var S = 2;                       /* layer px per logical px */

  function create(opts) {
    var frame = opts.frame;
    var toLayer = opts.toLayer;
    var waterY = opts.waterY * S;          /* layer px */
    var bankY = opts.bankY * S;

    var world = EYBSandbox.createWorld({ waterY: waterY / S });
    var overlay = document.createElement('canvas');
    overlay.width = LAYER_W;
    overlay.height = LAYER_H;
    overlay.className = 'layer';
    overlay.style.pointerEvents = 'none';
    frame.appendChild(overlay);
    var ctx = overlay.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    /* The poses are drawn once at their own size, then blitted where the body is. */
    var poses = {};
    ['idle', 'swim', 'wring', 'fish'].forEach(function (name) {
      var fb = Sprites.draw(name);
      var cv = document.createElement('canvas');
      cv.width = fb.w; cv.height = fb.h;
      fb.blit(cv.getContext('2d'));
      poses[name] = cv;
    });
    /* Anchors as fractions of each pose's own size: the art's measurements are in
       the trimmed PNG's pixels, and the drawn pose is a different size. */
    var anchor = {
      idle: [18 / 94, 98 / 104],
      wring: [22 / 54, 98 / 104],
      swim: [58 / 98, 18 / 40],
      fish: [40 / 70, 30 / 50]
    };

    var home = { x: 600, y: (bankY - 2) / S };
    var body = world.addBody({ x: home.x, y: home.y, state: 'idle' });
    var held = false;
    var last = null;
    var vel = { vx: 0, vy: 0 };
    var shown = false;

    function poseFor(b) {
      if (b.state === 'water' || b.state === 'swim') return 'swim';
      if (b.state === 'shake') return 'wring';
      return 'idle';
    }

    function drawSprite(name, x, y, flip) {
      var cv = poses[name];
      if (!cv) return;
      var a = anchor[name] || [0.5, 1];
      var ax = a[0] * cv.width, ay = a[1] * cv.height;
      var dx = Math.round(x - ax);
      var dy = Math.round(y - ay);
      if (flip) {
        ctx.save();
        ctx.translate(dx + cv.width, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(cv, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(cv, dx, dy);
      }
    }

    function ring(x, y, r, alpha) {
      var steps = Math.max(10, Math.round(r * 4));
      for (var i = 0; i < steps; i++) {
        var a = (i / steps) * Math.PI * 2;
        var px = Math.round(x + Math.cos(a) * r);
        var py = Math.round(y + Math.sin(a) * r * 0.35);
        ctx.fillStyle = 'rgba(226,236,240,' + alpha.toFixed(3) + ')';
        ctx.fillRect(px, py, 2, 2);
      }
    }

    function render() {
      ctx.clearRect(0, 0, LAYER_W, LAYER_H);
      for (var i = 0; i < world.ripples.length; i++) {
        var r = world.ripples[i];
        var t = r.life / r.max;
        ring(r.x * S, r.y * S, 4 + t * 26, Math.max(0, 0.5 * (1 - t)));
      }
      for (var f = 0; f < world.fish.length; f++) {
        var fi = world.fish[f];
        drawSprite('fish', fi.x * S, fi.y * S, fi.vx < 0);
      }
      drawSprite(poseFor(body), body.x * S, body.y * S, body.vx < -2);
    }

    var raf = null;
    var prev = 0;
    function loop(now) {
      var dt = Math.min(0.05, (now - prev) / 1000 || 0.016);
      prev = now;
      if (held && last) world.moveHeld(body, last.x, last.y);
      world.step(dt);
      var events = world.drainEvents();
      for (var i = 0; i < events.length; i++) {
        if (events[i].type === 'back-home') { held = false; }
      }
      render();
      raf = requestAnimationFrame(loop);
    }

    return {
      /* Called by the scene page with the pointer the app forwards. */
      pointer: function (p) {
        if (!p) return;
        var at = toLayer(p);
        var down = !!p.down;
        if (down && !body.__down) {
          var grabX = body.x * S, grabY = body.y * S;
          var near = Math.abs(at.x - grabX) < 70 && Math.abs(at.y - grabY) < 130;
          if (near) {
            held = true;
            world.grab(body);
          } else if (at.y > waterY) {
            /* a click on the water: a ripple, and sometimes a fish */
            world.ripple(at.x / S, waterY / S, 0.8);
            if (Math.random() < 0.6) world.jumpFish(at.x / S);
          }
        }
        if (down && held) {
          last = { x: at.x / S, y: at.y / S };
          if (last.__prev) {
            vel.vx = (last.x - last.__prev.x) * 12;
            vel.vy = (last.y - last.__prev.y) * 12;
          }
        }
        if (!down && body.__down && held) {
          held = false;
          world.release(body, { vx: vel.vx * 30, vy: vel.vy * 30 });
          last = null;
        }
        body.__down = down;
        if (down && held && last) {
          last.__prev = { x: last.x, y: last.y };
        }
      },
      show: function (on) {
        shown = !!on;
        overlay.style.display = shown ? 'block' : 'none';
        if (shown && !raf) { prev = performance.now(); raf = requestAnimationFrame(loop); }
        if (!shown && raf) { cancelAnimationFrame(raf); raf = null; }
      },
      isShown: function () { return shown; },
      /* The overlay is a layer like the art's, so a rebuild of the art stack puts
         new canvases on top of it and the people vanish behind the scene. The
         scene calls raise() after every rebuild to keep them in front. */
      raise: function () { if (overlay.parentNode) frame.appendChild(overlay); },
      element: function () { return overlay; },
      body: function () { return body; },
      world: world,
      /* A hook for the render harness and for a diag run: drive the same path a
         real pointer would, without a real pointer. */
      test: function (p) { this.pointer(p); }
    };
  }

  window.EYBLife = { create: create };
})();
