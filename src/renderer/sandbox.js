/* Small physics sandbox for the scene: things that can be picked up, thrown into
   the water, and that find their own way back.

   Deliberately not a set of clips. One body, one state machine and one integrator,
   so the same gesture always behaves the same way: throw it hard and it flies
   further, drop it at the edge and it splashes at the edge. Scenes draw whatever
   they like at the body's position; this module owns the motion and the events
   (splash, ripple, shake, back-home) and nothing about pixels.

   Coordinates are scene-buffer pixels, y down, the same space the scenes draw in. */
(function (root) {
  'use strict';

  var GRAVITY = 900;          /* px/s^2 */
  var WATER_DRAG = 3.2;       /* how quickly the water kills vertical speed */
  var SWIM_SPEED = 22;        /* px/s back to the bank */
  var FLOAT_TIME = 1.1;       /* seconds in the water before swimming */
  var SHAKE_TIME = 0.9;
  var WALK_SPEED = 26;
  var EPS = 0.5;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function createWorld(opts) {
    opts = opts || {};
    var world = {
      waterY: opts.waterY != null ? opts.waterY : 120,
      gravity: opts.gravity || GRAVITY,
      bodies: [],
      ripples: [],
      fish: [],
      events: [],
      time: 0
    };

    function emit(type, data) {
      var e = { type: type, at: world.time };
      if (data) for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) e[k] = data[k];
      world.events.push(e);
    }

    world.addBody = function (o) {
      var body = {
        homeX: o.x, homeY: o.y, x: o.x, y: o.y,
        vx: 0, vy: 0, state: 'idle', stateT: 0, bob: 0, heading: 1
      };
      world.bodies.push(body);
      return body;
    };

    world.grab = function (body) {
      body.state = 'held';
      body.stateT = 0;
      body.vx = 0;
      body.vy = 0;
      emit('grab', { body: body });
    };

    /* Let go with a velocity in px/s; the caller works it out from the drag. */
    world.release = function (body, v) {
      body.vx = clamp(v && v.vx || 0, -900, 900);
      body.vy = clamp(v && v.vy || 0, -900, 900);
      body.state = 'flying';
      body.stateT = 0;
      emit('throw', { body: body, vx: body.vx, vy: body.vy });
    };

    world.moveHeld = function (body, x, y) {
      if (body.state !== 'held') return;
      body.x = x;
      body.y = y;
    };

    function splash(body) {
      body.state = 'floating';
      body.stateT = 0;
      body.vy = Math.min(body.vy, 40);
      body.vx *= 0.35;
      emit('splash', { x: body.x, y: world.waterY, strength: Math.min(1, Math.abs(body.vy) / 320) });
      world.ripple(body.x, world.waterY, 1);
    }

    world.ripple = function (x, y, strength) {
      world.ripples.push({ x: x, y: y, r: 0, life: 0, max: 1.6 + 0.8 * (strength || 1), strength: strength || 1 });
      if (world.ripples.length > 40) world.ripples.shift();
    };

    world.jumpFish = function (x) {
      world.fish.push({ x: x, y: world.waterY, vx: (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 12), vy: -(120 + Math.random() * 60), life: 0 });
      emit('fish', { x: x, y: world.waterY });
    };

    world.step = function (dt) {
      if (!(dt > 0)) return;
      world.time += dt;
      var i;

      for (i = 0; i < world.bodies.length; i++) {
        var b = world.bodies[i];
        b.stateT += dt;

        if (b.state === 'held') {
          /* the pointer owns the position */
        } else if (b.state === 'flying') {
          b.vy += world.gravity * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y >= world.waterY) { b.y = world.waterY; splash(b); }
        } else if (b.state === 'floating') {
          var floatY = world.waterY + 4;
          b.vy += (floatY - b.y) * 26 * dt - b.vy * WATER_DRAG * dt;
          b.y += b.vy * dt;
          b.x += b.vx * dt;
          b.vx *= (1 - Math.min(1, 2.4 * dt));
          if (b.stateT > FLOAT_TIME) {
            b.state = 'swimming';
            b.stateT = 0;
            emit('swim', { body: b });
          }
        } else if (b.state === 'swimming') {
          var dx = b.homeX - b.x;
          b.heading = dx < 0 ? -1 : 1;
          b.x += b.heading * SWIM_SPEED * dt;
          b.bob = Math.sin(b.stateT * 7) * 1.2;
          b.y = world.waterY - 1 + b.bob * 0.4;
          if (Math.abs(b.homeX - b.x) <= EPS * 2) {
            b.x = b.homeX;
            b.y = b.homeY;
            b.state = 'shaking';
            b.stateT = 0;
            emit('out', { body: b });
          }
        } else if (b.state === 'shaking') {
          if (b.stateT > SHAKE_TIME) { b.state = 'walking'; b.stateT = 0; }
        } else if (b.state === 'walking') {
          var d = b.homeX - b.x;
          if (Math.abs(d) <= EPS) {
            b.x = b.homeX;
            b.y = b.homeY;
            b.state = 'idle';
            b.stateT = 0;
            emit('home', { body: b });
          } else {
            b.heading = d < 0 ? -1 : 1;
            b.x += b.heading * WALK_SPEED * dt;
            b.bob = Math.sin(b.stateT * 9) > 0 ? 0 : 1;
          }
        }
      }

      for (i = world.ripples.length - 1; i >= 0; i--) {
        var r = world.ripples[i];
        r.life += dt;
        r.r += (26 + 30 * r.strength) * dt;
        if (r.life > r.max) world.ripples.splice(i, 1);
      }

      for (i = world.fish.length - 1; i >= 0; i--) {
        var f = world.fish[i];
        f.life += dt;
        f.vy += world.gravity * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.y >= world.waterY && f.life > 0.1) {
          world.ripple(f.x, world.waterY, 0.6);
          world.fish.splice(i, 1);
        }
      }
    };

    world.drainEvents = function () {
      var list = world.events;
      world.events = [];
      return list;
    };

    return world;
  }

  root.EYBSandbox = { createWorld: createWorld };
})(typeof window !== 'undefined' ? window : globalThis);
