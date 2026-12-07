/* EYB Desktop - pixel kit.
   The small shared layer every scene is built on: a 32-bit pixel buffer, the
   4x4 ordered dither, and the two pieces of plumbing that must behave the same
   everywhere - filling the window with no letterboxing, and running the frame
   loop at the rate the power state allows.

   Load it with a plain script tag: <script src="../src/renderer/pixel-kit.js"></script>
   then use window.EYBPixel. */
(function (root) {
  'use strict';

  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function rgb(r, g, b) { return (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function bayer(x, y) { return BAYER[((y & 3) << 2) | (x & 3)]; }

  /* A pixel buffer backed by an ImageData on `ctx`. */
  function buffer(ctx, W, H) {
    var img = ctx.createImageData(W, H);
    var buf = new Uint32Array(img.data.buffer);

    function px(x, y, c) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      buf[y * W + x] = c;
    }
    function rect(x, y, w, h, c) {
      var x0 = clamp(x | 0, 0, W), x1 = clamp((x + w) | 0, 0, W);
      var y0 = clamp(y | 0, 0, H), y1 = clamp((y + h) | 0, 0, H);
      for (var j = y0; j < y1; j++) {
        var o = j * W;
        for (var i = x0; i < x1; i++) buf[o + i] = c;
      }
    }
    function hline(x, y, w, c) { rect(x, y, w, 1, c); }
    function vline(x, y, h, c) { rect(x, y, 1, h, c); }
    function fill(c) { for (var i = 0; i < buf.length; i++) buf[i] = c; }
    function commit() { ctx.putImageData(img, 0, 0); }

    return {
      W: W, H: H, buf: buf, data: img,
      px: px, rect: rect, hline: hline, vline: vline, fill: fill, commit: commit,
      bayer: bayer
    };
  }

  /* Cover the window with the art buffer: pick the smallest integer scale that
     reaches both edges, centre it and crop what spills outside. Every art pixel
     stays a whole number of screen pixels, and there are never bars at the edges.

     opts: { canvas, wrap, W, H, topBias, bottomBias }
     Returns { apply, scale, dpr }. */
  function fit(opts) {
    var canvas = opts.canvas;
    var wrap = opts.wrap;
    var W = opts.W, H = opts.H;
    var topBias = opts.topBias == null ? 58 : opts.topBias;
    var bottomBias = opts.bottomBias == null ? 20 : opts.bottomBias;
    var out = { scale: 1, dpr: 1, artRowsOutside: 0 };

    function apply() {
      var dpr = root.devicePixelRatio || 1;
      var dw = Math.round(root.innerWidth * dpr);
      var dh = Math.round(root.innerHeight * dpr);
      var s = Math.max(1, Math.ceil(Math.max(dw / W, dh / H)));
      var cw = W * s, ch = H * s;
      canvas.style.width = (cw / dpr) + 'px';
      canvas.style.height = (ch / dpr) + 'px';

      var outside = (ch - dh) / s;                       /* art rows outside the window */
      var bottomArt = Math.min(outside * 0.26, bottomBias);
      var topArt = Math.min(outside - bottomArt, topBias);
      if (topArt + bottomArt < outside - 0.001) bottomArt = outside - topArt;
      var dy = (outside / 2 - topArt) * s / dpr;         /* +ve = crop more off the top */
      if (wrap) wrap.style.transform = 'translateY(' + dy.toFixed(2) + 'px)';

      out.scale = s;
      out.dpr = dpr;
      out.artRowsOutside = outside;
      out.canvasWidth = cw / dpr;
      out.canvasHeight = ch / dpr;
      return out;
    }

    apply();
    root.addEventListener('resize', apply);
    root.addEventListener('orientationchange', apply);
    return out;
  }

  /* Frame loop. `fps` can change at any moment (battery, lock, idle); 0 pauses.
     opts: { render(t), fps, onTick? }  returns { start, stop, setFps, fps, now } */
  function loop(opts) {
    var fps = opts.fps || 30;
    var raf = 0;
    var last = 0;
    var t0 = performance.now();
    var frozen = opts.frozenAt;

    function now() { return (performance.now() - t0) / 1000 + (frozen || 0); }

    function frame(ts) {
      raf = requestAnimationFrame(frame);
      if (fps <= 0) return;
      var step = 1000 / fps;
      if (ts - last < step - 1) return;
      last = ts - ((ts - last) % step);
      opts.render(now());
    }

    function start() {
      if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
    }
    function stop() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    return {
      start: start,
      stop: stop,
      setFps: function (v) { fps = v; },
      fps: function () { return fps; },
      now: now,
      running: function () { return !!raf; }
    };
  }

  root.EYBPixel = {
    rgb: rgb,
    clamp: clamp,
    lerp: lerp,
    smoothstep: smoothstep,
    bayer: bayer,
    buffer: buffer,
    fit: fit,
    loop: loop
  };
})(window);
