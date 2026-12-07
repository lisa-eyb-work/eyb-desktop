/* EYB Desktop - scene runtime.
   One call at the top of a scene page wires it to the app:

     var scene = EYBScene.start({ location: { latitude: 30.04, longitude: 31.23 } });
     scene.sun();    // { night: 0..1, across: 0..1, altitude, azimuth, ... }
     scene.fps();    // frame rate the power state allows, 0 = paused
     scene.onUpdate(function (state) { ... });

   It reads window.eyb (the app bridge, or the fallback when the page is opened on
   its own) and gives every scene the same tiny surface, so a scene never has to
   know about Electron. */
(function (root) {
  'use strict';

  function start(opts) {
    opts = opts || {};
    var listeners = [];
    var current = null;

    var DEFAULT_SUN = { night: 0.35, across: 0.5, altitude: -6, azimuth: 180 };
    /* Pointer in 0..1 across the display, or null until it first moves. The scene
       decides what to do with it; nothing here assumes an effect. */
    var pointer = null;
    var pointerListeners = [];

    if (root.eyb && root.eyb.onPointer) {
      root.eyb.onPointer(function (p) {
        if (!p) return;
        pointer = {
          x: Math.max(0, Math.min(1, p.x)),
          y: Math.max(0, Math.min(1, p.y)),
          down: !!p.down,
          at: p.at || 0
        };
        for (var j = 0; j < pointerListeners.length; j++) {
          try { pointerListeners[j](pointer); } catch (e) { /* a scene bug must not stop the rest */ }
        }
      });
    }

    function sunOf(state) {
      if (state && state.sun) return state.sun;
      return DEFAULT_SUN;
    }

    function adopt(state) {
      current = state;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](state); } catch (e) { /* a scene bug must not kill the loop */ }
      }
    }

    if (root.eyb) {
      if (root.eyb.state) {
        root.eyb.state().then(adopt).catch(function () {});
      }
      if (root.eyb.onState) root.eyb.onState(adopt);
    }

    return {
      state: function () { return current; },
      sun: function () { return sunOf(current); },
      night: function () { return sunOf(current).night; },
      across: function () { return sunOf(current).across; },
      power: function () { return (current && current.power) || {}; },
      fps: function () {
        var p = current && current.performance;
        var fps = p && typeof p.fps === 'number' ? p.fps : (opts.fps || 30);
        var power = (current && current.power) || {};
        if (power.suspended) return 0;
        return fps;
      },
      onUpdate: function (cb) { listeners.push(cb); if (current) cb(current); },
      pointer: function () { return pointer; },
      onPointer: function (cb) { pointerListeners.push(cb); if (pointer) cb(pointer); }
    };
  }

  root.EYBScene = { start: start };
})(window);
