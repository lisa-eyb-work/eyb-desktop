/* Reports where the pointer is to the app, so scenes can react to movement without
   the scene window ever taking a click. The widget layer covers the display and
   already receives mouse moves while it ignores clicks, which makes it the natural
   place to watch from.

   Nothing is polled: this listens, throttles to about 30 a second, and stays silent
   when the pointer is still. */
(function () {
  'use strict';

  var api = window.eyb;
  if (!api || !api.pointer) return;

  var last = 0;
  var lastX = -1;
  var lastY = -1;
  var INTERVAL = 33;

  function send(e, down) {
    var now = Date.now();
    var x = e.clientX / Math.max(1, window.innerWidth);
    var y = e.clientY / Math.max(1, window.innerHeight);
    if (!down && now - last < INTERVAL) return;
    if (Math.abs(x - lastX) < 0.0005 && Math.abs(y - lastY) < 0.0005 && !down) return;
    last = now;
    lastX = x;
    lastY = y;
    api.pointer({ x: x, y: y, down: !!down });
  }

  window.addEventListener('mousemove', function (e) { send(e, false); }, { passive: true });
  window.addEventListener('mousedown', function (e) { send(e, true); }, { passive: true });
  window.addEventListener('mouseup', function (e) { send(e, false); }, { passive: true });
})();
