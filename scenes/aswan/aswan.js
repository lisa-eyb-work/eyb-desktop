/* Aswan / Qubbet el-Hawa pixel-art scene layers.
 * Logical canvas 900x491, blitted at 2x -> 1800x982.
 * The app window (1512x982) shows the centre crop: logical x 72..828.
 * Each layer PNG is 1800x982 with 144 screen px (72 logical px) of bleed
 * on both sides so the layers can slide for parallax with no visible edge.
 */
var Aswan = (function () {
  'use strict';
  var W = 900, H = 491, S = 2;
  var HILL_BOTTOM = 344, WATER_TOP = 292, BANK_TOP = 276;
  var SHORE = 311;                       /* mean waterline */

  /* ---------- tiny framebuffer ---------- */
  function FB(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  FB.prototype.px = function (x, y, c, a) {
    x = x | 0; y = y | 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    var i = (y * this.w + x) << 2, d = this.d;
    if (a === undefined || a >= 255) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
    if (a <= 0) return;
    var da = d[i + 3] / 255;
    if (da <= 0) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a; return; }
    var af = a / 255, k = da * (1 - af), oa = af + k;
    d[i] = (c[0] * af + d[i] * k) / oa;
    d[i + 1] = (c[1] * af + d[i + 1] * k) / oa;
    d[i + 2] = (c[2] * af + d[i + 2] * k) / oa;
    d[i + 3] = oa * 255;
  };
  FB.prototype.get = function (x, y) {
    x = x | 0; y = y | 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    var i = (y * this.w + x) << 2;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  };
  FB.prototype.rect = function (x, y, w, h, c, a) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.px(x + i, y + j, c, a);
  };
  FB.prototype.hl = function (x0, x1, y, c, a) {
    if (x1 < x0) { var t = x0; x0 = x1; x1 = t; }
    for (var x = Math.round(x0); x <= Math.round(x1); x++) this.px(x, y, c, a);
  };
  FB.prototype.vl = function (x, y0, y1, c, a) {
    if (y1 < y0) { var t = y0; y0 = y1; y1 = t; }
    for (var y = Math.round(y0); y <= Math.round(y1); y++) this.px(x, y, c, a);
  };
  FB.prototype.poly = function (pts, c, a) {
    var lo = 1e9, hi = -1e9, i;
    for (i = 0; i < pts.length; i++) { if (pts[i][1] < lo) lo = pts[i][1]; if (pts[i][1] > hi) hi = pts[i][1]; }
    for (var y = Math.floor(lo); y <= Math.ceil(hi); y++) {
      var yc = y + 0.5, xs = [];
      for (i = 0; i < pts.length; i++) {
        var A = pts[i], B = pts[(i + 1) % pts.length];
        if ((A[1] <= yc && B[1] > yc) || (B[1] <= yc && A[1] > yc))
          xs.push(A[0] + (yc - A[1]) / (B[1] - A[1]) * (B[0] - A[0]));
      }
      xs.sort(function (p, q) { return p - q; });
      for (var k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.round(xs[k]), xb = Math.round(xs[k + 1]);
        for (var x = xa; x < xb; x++) this.px(x, y, c, a);
      }
    }
  };
  FB.prototype.ell = function (cx, cy, rx, ry, c, a) {
    for (var y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        var dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c, a);
      }
  };
  FB.prototype.toCanvas = function () {
    var cv = document.createElement('canvas');
    cv.width = this.w; cv.height = this.h;
    var cx = cv.getContext('2d');
    var img = cx.createImageData(this.w, this.h);
    img.data.set(this.d);
    cx.putImageData(img, 0, 0);
    return cv;
  };
  FB.prototype.blit = function (ctx) {
    var low = this.toCanvas();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(low, 0, 0, this.w, this.h, 0, 0, this.w * S, this.h * S);
  };

  /* ---------- deterministic noise ---------- */
  function h1(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function n1(x) { var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i) * (1 - u) + h1(i + 1) * u; }
  function h2(x, y) { var v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); }
  var B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
  function bay(x, y) { return B4[(y & 3) * 4 + (x & 3)]; }

  /* level: float; picks pal[floor] or pal[floor+1] with ordered dither */
  function band(fb, x, y, pal, level) {
    var i = Math.floor(level), f = level - i;
    if (i < 0) i = 0; if (i > pal.length - 1) i = pal.length - 1;
    var j = i + 1 > pal.length - 1 ? pal.length - 1 : i + 1;
    fb.px(x, y, (f > bay(x, y) ? pal[j] : pal[i]));
  }

  function col(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function pal(list) { return list.map(col); }

  /* ---------- palettes (deliberately small: 12-22 inks per scene) ---------- */
  var PAL = {
    day: {
      sky: pal(['#2e7ec2', '#3f8ecb', '#55a0d5', '#74b4de', '#95cbe8', '#b5dff1', '#d2f0f8']),
      cloud: col('#ffffff'), cloud2: col('#e2f2fb'),
      sand: pal(['#f2dcb0', '#e6cb98', '#d5b47c', '#c19c64', '#a9824e', '#8d6739']),
      rock: pal(['#9c7647', '#7d5a33', '#5f4227']),
      green: pal(['#6b9c46', '#527c33', '#3a5a24', '#28401a']),
      trunk: col('#7a5636'),
      brick: pal(['#dcb98b', '#c39d6d', '#a07c50']),
      cream: col('#f0e6cf'),
      water: pal(['#4d9ccb', '#3a8ec2', '#2c7fb4', '#2270a4', '#1b6193', '#155381', '#10466d', '#0c3a5c']),
      chop: col('#8fc9e6'), spark: col('#e8f7ff'),
      sail: pal(['#fdf8ea', '#f0e6c9', '#d9caa3']), sailShade: col('#b9a87f'),
      hull: pal(['#42423f', '#2a2a28']), hullTrim: col('#cfc9b8'),
      white: col('#ffffff'), dark: col('#22242a'),
      bankGreen: pal(['#5e8c3e', '#456e2d', '#2e4e1f', '#1d3415']),
      palmC: pal(['#4e7a33', '#33501f', '#2c4a20'])
    },
    sunset: {
      sky: pal(['#1d2250', '#2b2a5e', '#453569', '#643d6b', '#86456a', '#a94f60', '#c95e4e', '#e07a41', '#ef9a45', '#f7b95c', '#ffd790']),
      cloudD: pal(['#3a2b52', '#553a5c', '#734663']),
      cloudL: pal(['#e2804f', '#f4a862', '#ffd39a']),
      sand: pal(['#f0b268', '#dc9450', '#c0763a', '#9c5a30', '#7a4429', '#5c3224']),
      sandDark: pal(['#4a2c33', '#3a2229', '#2b1820']),
      green: pal(['#4e8a4c', '#3a6a38', '#274a27', '#1b341c']),
      rock: pal(['#a06a3f', '#7a4a2c', '#55301f']),
      gold: pal(['#ffc857', '#e09a3a', '#fff0c0']),
      cy: pal(['#5fd0d8', '#3aa6b4']),
      trunk: col('#4a3226'),
      brick: pal(['#c98d5c', '#a86f45', '#7d4e33']),
      cream: col('#e8cba0'),
      water: pal(['#c98a58', '#a06450', '#7a4a52', '#5c3a52', '#452c4e', '#331f42', '#241534', '#180e26']),
      warm: pal(['#ffd08a', '#f2a862', '#dd7d45']),
      sail: pal(['#f6e6c4', '#e0c99e', '#b99f76']), sailShade: col('#8a6f52'),
      hull: pal(['#2c2530', '#1a151f']), hullTrim: col('#b8a992'),
      white: col('#fff3dc'), dark: col('#170f18'),
      deck: pal(['#cdb99a', '#a08b70', '#6d5b47']), win: pal(['#ffd98a', '#ffb45c', '#e08040']),
      bankGreen: pal(['#33582f', '#25421f', '#182e15', '#0f200e']),
      palmC: pal(['#2b4526', '#1e3319', '#16240f'])
    },
    night: {
      sky: pal(['#04060f', '#070b1c', '#0a1026', '#0e1531', '#121b3d', '#172248']),
      star: col('#e6efff'), star2: col('#9fb4e0'),
      sand: pal(['#e6bd80', '#c79a5c', '#a87c46', '#7a5730', '#4a3626', '#2b2530']),
      sandDark: pal(['#20222f', '#161822', '#0e1018']),
      rock: pal(['#6a5236', '#4a3a26', '#2e251a']),
      lit: col('#ffd894'), lit2: col('#e0a860'),
      cyan: pal(['#7fe8e0', '#4fd8d0', '#2fa8b0', '#1d7a86']),
      green: pal(['#4fa86a', '#3a8f5a', '#2b6f46', '#1b4a30']),
      trunk: col('#12161f'),
      brick: pal(['#2a3149', '#1c2136', '#12162a']),
      water: pal(['#05080f', '#060a18', '#080d20', '#0a1128', '#0b1330']),
      cy: pal(['#3fd8e0', '#2aa6b4']), gold: pal(['#ffc857', '#e09a3a', '#fff0c0']),
      white: col('#eef6ff'),
      sail: pal(['#2b3242', '#1b2030']), sailShade: col('#11141d'),
      hull: pal(['#12151f', '#0a0c12']), hullTrim: col('#4a5266'),
      deck: pal(['#6f6a5e', '#46433b', '#2a2822']), win: pal(['#ffe9a8', '#fff6d8', '#ffd166']),
      bankGreen: pal(['#0d1526', '#0a1020', '#070c18', '#05080f']),
      palmC: pal(['#0a0e1a', '#080b14', '#05070d']),
      dark: col('#05070d')
    }
  };

  /* ---------- shared geometry ---------- */
  var RIDGE = [[-160, 300], [-100, 297], [-50, 294], [0, 291], [40, 287], [80, 280],
    [115, 270], [150, 258], [182, 244], [212, 229], [242, 214], [270, 199],
    [296, 186], [320, 175], [338, 167], [352, 160], [363, 156], [376, 154],
    [389, 156], [401, 160], [415, 165], [430, 168], [446, 167], [462, 171],
    [480, 177], [500, 183], [525, 190], [555, 197], [590, 204], [630, 211],
    [670, 218], [712, 224], [756, 229], [802, 234], [850, 238], [900, 241],
    [960, 244], [1060, 247]];
  function ridgeY(x) {
    var i = 0;
    while (i < RIDGE.length - 2 && RIDGE[i + 1][0] < x) i++;
    var A = RIDGE[i], B = RIDGE[i + 1];
    var t = (x - A[0]) / (B[0] - A[0]);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var y = A[1] + (B[1] - A[1]) * (t * t * (3 - 2 * t));
    return y + (n1(x * 0.055 + 3) - 0.5) * 5.5 + (n1(x * 0.017 + 21) - 0.5) * 5;
  }
  function shoreY(x) { return SHORE + (n1(x * 0.07 + 5) - 0.5) * 7; }

  /* summit shrine sits on the highest point */
  var SUMMIT_X = 376, SUMMIT_Y = Math.round(ridgeY(376));
  /* shore lamps / lit windows that throw the night streaks */
  var LAMPS = [];
  (function () {
    for (var x = -40; x < 940; x += 23) {
      var jitter = (n1(x * 0.31) - 0.5) * 14;
      LAMPS.push({ x: Math.round(x + jitter), k: n1(x * 0.77 + 4), c: n1(x * 0.13 + 9) });
    }
  })();

  /* ---------- SKY ---------- */
  function drawSky(fb, p, scene) {
    var pal = p.sky, n = pal.length, y, x;
    var horizon = 300;
    for (y = 0; y < H; y++) {
      var t = Math.min(1, y / horizon);
      var lvl = Math.pow(t, 0.92) * (n - 1);
      for (x = 0; x < W; x++) band(fb, x, y, pal, lvl);
    }
    if (scene === 'day') {
      /* thin high wisps */
      var wisp = [[60, 46, 150, 3], [150, 60, 120, 2], [640, 34, 170, 3], [700, 52, 90, 2],
        [430, 74, 210, 2], [300, 92, 130, 2], [820, 88, 120, 3], [-20, 108, 110, 2]];
      for (var i = 0; i < wisp.length; i++) {
        var w = wisp[i], seed = i * 7.3;
        for (var xx = 0; xx < w[2]; xx++) {
          var px0 = w[0] + xx;
          var th = Math.sin(xx / w[2] * Math.PI) * w[3] * (0.6 + 0.6 * n1(xx * 0.09 + seed));
          var ty = Math.round(w[1] + (n1(xx * 0.05 + seed) - 0.5) * 4);
          for (var yy = 0; yy < th; yy++) fb.px(px0, ty + yy, yy < 1 ? p.cloud : p.cloud2, 210);
        }
      }
    }
    if (scene === 'sunset') {
      /* long streaky clouds, lit from below */
      var st = [[-30, 30, 360, 20], [190, 46, 290, 15], [520, 24, 340, 17], [700, 60, 270, 13],
        [40, 100, 450, 22], [520, 108, 410, 17], [-40, 154, 340, 20], [640, 162, 350, 15],
        [120, 200, 550, 18], [560, 214, 410, 13]];
      for (var s = 0; s < st.length; s++) {
        var q = st[s], sd = s * 5.1;
        for (var u = 0; u < q[2]; u++) {
          var gx = q[0] + u;
          var bump = Math.sin(u / q[2] * Math.PI);
          var hgt = Math.max(1, Math.round(q[3] * Math.pow(bump, 0.45) * (0.62 + 0.55 * n1(u * 0.03 + sd))));
          var gy = Math.round(q[1] + (n1(u * 0.03 + sd * 2) - 0.5) * 5);
          for (var v = 0; v < hgt; v++) {
            var cc = v === hgt - 1 ? p.cloudL[s % 3] : p.cloudD[s % 3];
            fb.px(gx, gy + v, cc, v === hgt - 1 ? 235 : 225);
          }
        }
      }
    }
    if (scene === 'night') {
      for (var k = 0; k < 260; k++) {
        var sx = Math.floor(h2(k, 1) * W), sy = Math.floor(Math.pow(h2(k, 2), 1.25) * 268);
        var b = h2(k, 3);
        if (b > 0.965) { fb.px(sx, sy, p.star); fb.px(sx - 1, sy, p.star, 150); fb.px(sx + 1, sy, p.star, 150); fb.px(sx, sy - 1, p.star, 150); fb.px(sx, sy + 1, p.star, 150); }
        else if (b > 0.86) { fb.px(sx, sy, p.star, 230); }
        else if (b > 0.5) { fb.px(sx, sy, p.star2, 150 + b * 80); }
        else { fb.px(sx, sy, p.star2, 90); }
      }
      /* faint haze near the horizon, lit by the floodlit hill */
      for (var yy2 = 200; yy2 < 300; yy2++) {
        var a = (yy2 - 200) / 100 * 26;
        for (var xx2 = 0; xx2 < W; xx2++) fb.px(xx2, yy2, p.lit2, a * (0.4 + 0.6 * n1(xx2 * 0.02)));
      }
    }
  }

  /* ---------- HILL: sand cap over a terraced quarry face ---------- */
  var QUARRY_A = 100, QUARRY_B = 356;
  function terraceDrift(x) { return Math.round((n1(x * 0.011 + 7) - 0.5) * 5 + (n1(x * 0.045 + 2) - 0.5) * 2); }
  function rockTop(x) { return ridgeY(x) + 34 + Math.round(n1(x * 0.02 + 5) * 12); }

  function drawHill(fb, p, scene) {
    var x, y;
    /* 1. base: smooth sand cap over the crest, darker rock lower down */
    for (x = 0; x < W; x++) {
      var ry = ridgeY(x), rt = rockTop(x);
      for (y = Math.floor(ry); y < HILL_BOTTOM; y++) {
        var d = y - ry;
        var lvl;
        if (y < rt) {
          lvl = d < 3 ? 0 : d < 12 ? 0.5 : d < 30 ? 1.1 : 1.8;
          lvl += (n1(x * 0.02 + y * 0.03) - 0.5) * 0.55;
        } else {
          var dr = (y - rt) / 90;
          lvl = 2.4 + Math.min(2.4, dr * 2.6);
          lvl += (n1(x * 0.07 + y * 0.05) - 0.5) * 0.7;
        }
        if (scene === 'night') lvl += 1.7;
        band(fb, x, y, p.sand, lvl);
      }
      fb.px(x, Math.floor(ry), p.sand[0]);
      fb.px(x, Math.floor(ry) + 1, p.sand[0]);
      if (y < 0) { }
      fb.px(x, Math.floor(rt), p.sand[1], 170);
    }

    /* 2. long horizontal terraces cut across the whole face */
    for (y = 150; y < 306; y += 9) {
      for (x = 0; x < W; x++) {
        if (y < ridgeY(x) + 5) continue;
        var ty = y + terraceDrift(x);
        var gap = n1(x * 0.03 + y * 0.7);
        if (gap < 0.3) continue;
        if (x > 430 && n1(x * 0.01 + 60) < 0.45) continue;   /* right flank stays smooth sand */
        if (y < 200 && x > 330) continue;
        var deep = y > rockTop(x);
        fb.px(x, ty, deep ? p.rock[1] : p.sand[2], deep ? 210 : 170);
        fb.px(x, ty + 1, deep ? p.rock[2] : p.sand[3], deep ? 190 : 150);
        fb.px(x, ty - 1, deep ? p.sand[2] : p.sand[1], 150);
      }
    }

    /* 3. the stepped quarry scoop on the left flank: taller steps, dark faces */
    for (y = 176; y < 306; y += 11) {
      var wid = (y - 160) / 146;
      var xa = QUARRY_A + (1 - wid) * 34;
      var xb = QUARRY_A + 46 + wid * (QUARRY_B - QUARRY_A - 40);
      for (x = Math.round(xa); x < Math.round(xb); x++) {
        if (y < ridgeY(x) + 8) continue;
        var ty2 = y + Math.round(terraceDrift(x) * 0.5);
        fb.px(x, ty2 - 1, p.sand[1], 200);
        fb.px(x, ty2, p.rock[0], 225);
        fb.px(x, ty2 + 1, p.rock[1], 230);
        fb.px(x, ty2 + 2, p.rock[1], 200);
        fb.px(x, ty2 + 3, p.rock[2], 210);
        if (h2(x, y) > 0.9) fb.px(x, ty2 + 4, p.rock[2], 190);
      }
      /* tomb doorways tucked under a couple of the ledges */
      if (y % 22 === 0) {
        var dx = Math.round(xa + 30 + n1(y) * 20);
        if (y + 4 > ridgeY(dx) + 10) {
          fb.rect(dx, y + 4, 5, 5, p.rock[2], 235);
          fb.rect(dx + 1, y + 5, 3, 4, p.dark, 250);
        }
      }
    }
    /* 4. vertical cracks + a few rock outcrops so it is not pure stripes */
    for (var k = 0; k < 22; k++) {
      var cx = 40 + h2(k, 3) * 800;
      var cy = ridgeY(cx) + 30 + h2(k, 4) * 60;
      var len = 6 + h2(k, 5) * 18;
      for (var i2 = 0; i2 < len; i2++) fb.px(Math.round(cx + i2 * 0.2), Math.round(cy + i2), p.rock[1], 120);
    }
    for (var o = 0; o < 16; o++) {
      var ox = 30 + h2(o, 8) * 820, oy = ridgeY(ox) + 10 + h2(o, 9) * 40;
      fb.ell(ox, oy, 3 + h2(o, 10) * 5, 1.5 + h2(o, 11) * 2, p.sand[1], 190);
      fb.ell(ox, oy + 1, 2 + h2(o, 12) * 4, 1, p.rock[0], 120);
    }
    /* 4b. a rock cliff just under the summit so the crest is not a smooth dune */
    for (x = 292; x < 420; x++) {
      var cr = Math.round(ridgeY(x) + 4);
      var cb = Math.round(ridgeY(x) + 11 + n1(x * 0.06) * 4);
      for (y = cr; y < cb; y++) {
        var cv = n1(x * 0.11 + y * 0.3);
        fb.px(x, y, cv > 0.5 ? p.rock[0] : p.rock[1]);
      }
      fb.px(x, cr, p.sand[1], 200);
      fb.px(x, cb, p.rock[2], 220);
    }
    for (var cx2 = 300; cx2 < 418; cx2 += 7) {
      var cl = 3 + Math.round(n1(cx2 * 0.4) * 5);
      for (var ci = 0; ci < cl; ci++) fb.px(cx2, Math.round(ridgeY(cx2) + 5 + ci), p.rock[2], 200);
    }
    /* 5. ramp up the face */
    for (var r = 0; r < 96; r++) {
      var rx = 148 + r * 1.85, ry2 = 296 - r * 0.95;
      fb.px(rx, ry2, p.sand[0], 150);
      fb.px(rx + 1, ry2, p.sand[1], 120);
    }

    shrine(fb, p, SUMMIT_X, SUMMIT_Y, scene);
    if (scene === 'sunset') hillSunset(fb, p);
    if (scene === 'night') hillNight(fb, p);
  }

  function shrine(fb, p, x, gy, scene) {
    var body = scene === 'night' ? p.white : p.cream;
    var shade = scene === 'night' ? p.white : p.brick[1];
    fb.rect(x - 9, gy, 19, 3, p.sand[1], 225);
    fb.rect(x - 8, gy - 1, 17, 1, p.sand[0], 235);
    fb.rect(x - 6, gy - 6, 13, 5, body);
    fb.rect(x - 6, gy - 6, 2, 5, shade, 235);
    fb.hl(x - 7, x + 7, gy - 7, body);
    fb.ell(x + 0.5, gy - 8, 6.4, 4.6, body);
    fb.rect(x - 6, gy - 9, 13, 2, body);
    fb.px(x, gy - 14, body); fb.px(x, gy - 13, body);
    fb.px(x + 2, gy - 3, p.dark, 150); fb.px(x + 3, gy - 3, p.dark, 150);
    if (scene === 'night') {
      fb.ell(x + 0.5, gy - 8, 11, 8.5, p.lit, 30);
      fb.ell(x + 0.5, gy - 8, 7, 5.2, p.white, 80);
    }
  }

  function hillSunset(fb, p) {
    var x, y;
    for (y = 130; y < 320; y++) {
      for (x = 0; x < W; x++) {
        if (y < ridgeY(x)) continue;
        var d = y - ridgeY(x);
        var warm = n1(x * 0.012 + 3) * 0.8 + n1(x * 0.05 + y * 0.02) * 0.35;
        var a = (1 - Math.min(1, d / 150)) * 70 * warm;
        if (x > 470) a *= 0.45;
        fb.px(x, y, p.warm[0], a);
      }
    }
    var patches = [[150, 236, 78, 13], [232, 214, 60, 10], [318, 244, 54, 9], [96, 262, 46, 8]];
    for (var i = 0; i < patches.length; i++) {
      var q = patches[i];
      for (var yy = 0; yy < q[3]; yy++) for (var xx = 0; xx < q[2]; xx++) {
        var px0 = q[0] + xx, py0 = q[1] + yy;
        var e = 1 - Math.abs(xx / q[2] - 0.5) * 1.7 - Math.abs(yy / q[3] - 0.5) * 1.1;
        if (e > 0) fb.px(px0, py0, p.green[0], e * 150 * (0.6 + 0.6 * n1(px0 * 0.3 + yy)));
      }
    }
    for (var k = 0; k < 26; k++) {
      var lx = Math.round(60 + h2(k, 7) * 700), ly = Math.round(ridgeY(lx) + 12 + h2(k, 9) * 90);
      fb.px(lx, ly, p.warm[0], 190); fb.px(lx + 1, ly, p.warm[1], 140);
    }
  }

  function hillNight(fb, p) {
    var x, y, i;
    /* darken the whole face first */
    for (y = 130; y < 322; y++) {
      for (x = 0; x < W; x++) {
        if (y < ridgeY(x)) continue;
        fb.px(x, y, p.sandDark[0], 170);
        fb.px(x, y, p.sandDark[1], 120);
      }
    }
    /* four hard up-lights raking the terraces, as in the night photo */
    var lights = [[196, 276, 90, 58, 210], [318, 258, 74, 46, 190], [452, 272, 96, 52, 150], [96, 284, 66, 40, 130]];
    for (i = 0; i < lights.length; i++) {
      var L = lights[i];
      for (y = Math.round(L[1] - L[3]); y < L[1] + L[3]; y++) {
        for (x = Math.round(L[0] - L[2]); x < L[0] + L[2]; x++) {
          if (y < ridgeY(x) + 2) continue;
          var dx = (x - L[0]) / L[2], dy = (y - L[1]) / L[3];
          var r = 1 - (dx * dx + dy * dy);
          if (r <= 0) continue;
          var a = Math.pow(r, 0.65) * L[4];
          a *= 0.6 + 0.7 * n1(x * 0.09 + y * 0.12);
          fb.px(x, y, a > 120 ? p.lit : p.lit2, Math.min(235, a));
        }
      }
    }
    /* faint warm spill over the rest of the face */
    for (y = 130; y < 300; y++) {
      for (x = 0; x < W; x++) {
        if (y < ridgeY(x)) continue;
        var sp = n1(x * 0.02 + 5) * 9 * Math.max(0, 1 - (y - ridgeY(x)) / 150);
        if (sp > 2) fb.px(x, y, p.lit2, sp);
      }
    }
    /* cyan-lit tomb facades in the quarry */
    var bands = [[126, 222, 150, 11], [292, 236, 88, 8], [96, 254, 64, 7]];
    for (var b = 0; b < bands.length; b++) {
      var q = bands[b];
      if (q[1] < ridgeY(q[0] + q[2] / 2) + 14) continue;
      for (var xx = 0; xx < q[2]; xx++) {
        var edge = Math.min(1, Math.min(xx, q[2] - 1 - xx) / 10);
        var fade = 0.35 + 0.65 * edge;
        for (var yy = 0; yy < q[3]; yy++) {
          var v = yy === 0 ? p.cyan[0] : yy === 1 ? p.cyan[1] : yy === q[3] - 1 ? p.cyan[3] : p.cyan[2];
          fb.px(q[0] + xx, q[1] + yy, v, (yy === 0 ? 235 : 190) * fade);
        }
        if (xx % 8 === 0 && edge > 0.3) for (var yy2 = 2; yy2 < q[3] - 1; yy2++) fb.px(q[0] + xx, q[1] + yy2, p.cyan[3], 200);
      }
      fb.hl(q[0] - 2, q[0] + q[2] + 2, q[1] - 1, p.cyan[1], 110);
      fb.hl(q[0] - 2, q[0] + q[2] + 2, q[1] + q[3], p.cyan[3], 90);
    }
    /* green up-lighting low on the terraces */
    var gr = [[132, 274, 104, 18], [242, 286, 74, 13], [54, 288, 56, 11], [336, 292, 64, 11]];
    for (var g = 0; g < gr.length; g++) {
      var sp2 = gr[g];
      for (var gy2 = 0; gy2 < sp2[3]; gy2++) for (var gx = 0; gx < sp2[2]; gx++) {
        var e = 1 - Math.abs(gx / sp2[2] - 0.5) * 1.8 - Math.abs(gy2 / sp2[3] - 0.5) * 1.2;
        if (e > 0) fb.px(sp2[0] + gx, sp2[1] + gy2, p.green[1], e * 150);
      }
    }
  }

  /* ---------- WATER ---------- */
  function drawWater(fb, p, scene, t) {
    var x, y;
    for (y = WATER_TOP; y < H; y++) {
      for (x = 0; x < W; x++) {
        var d = (y - WATER_TOP) / (H - WATER_TOP);          /* 0 at bank, 1 at bottom */
        var lvl = Math.pow(d, 0.8) * (p.water.length - 1);
        lvl += (n1(x * 0.05 + y * 0.3) - 0.5) * 0.55;
        band(fb, x, y, p.water, lvl);
      }
    }
    if (scene === 'day') dayWater(fb, p, t);
    if (scene === 'sunset') sunsetWater(fb, p, t);
    if (scene === 'night') nightWater(fb, p, t);
  }

  function dayWater(fb, p, t) {
    var x, y, i;
    /* soft swell: wide, low-contrast bands that read as the river surface */
    for (y = 300; y < H; y++) {
      var d = (y - 300) / 191;
      for (x = 0; x < W; x++) {
        var sw = Math.sin(y * 0.55 + n1(x * 0.012) * 3.2);
        if (sw > 0.93) fb.px(x, y, p.water[1], 60 + d * 40);
        else if (sw < -0.95) fb.px(x, y, p.water[7], 45 + d * 35);
      }
    }
    /* chop: short bright dashes, sparse in the far field, denser near */
    for (y = 302; y < H; y++) {
      var dd = (y - 302) / 189;
      for (x = 0; x < W; x++) {
        var v = h2(x * 1.7, y * 3.1 + Math.floor(t * 0.2));
        if (v > 0.988 - dd * 0.008) {
          var len = 1 + Math.round(h2(x, y * 7) * (1 + dd * 2));
          for (i = 0; i < len; i++) fb.px(x + i, y, p.chop, 40 + dd * 90);
          if (dd > 0.6 && v > 0.996) fb.px(x, y, p.spark, 170);
        }
      }
    }
    /* a few white caps in the near field */
    for (var k = 0; k < 26; k++) {
      var sx = Math.floor(h2(k, 11) * W), sy = 412 + Math.floor(h2(k, 12) * 74);
      var w = 2 + Math.floor(h2(k, 14) * 4);
      fb.hl(sx, sx + w, sy, p.spark, 150);
      fb.hl(sx + 1, sx + w - 1, sy + 1, p.chop, 90);
    }
    for (y = 300; y < 330; y++) {
      var a2 = (1 - (y - 300) / 30) * 55;
      for (x = 0; x < W; x++) fb.px(x, y, p.green[1], a2 * (0.4 + 0.6 * n1(x * 0.05)));
    }
  }

  function sunsetWater(fb, p, t) {
    var x, y, i;
    var cx = 452;
    /* warm light pooling toward the far shore */
    for (y = 296; y < H; y++) {
      var d = (y - 296) / (H - 296);
      for (x = 0; x < W; x++) {
        var w = 0.4 + 0.6 * n1(x * 0.02 + 4) + 0.25 * n1(x * 0.1 + y * 0.06);
        fb.px(x, y, p.warm[1], Math.max(0, 1 - d * 1.35) * 78 * w);
      }
    }
    /* glitter path under the afterglow: horizontal flecks, denser mid-frame */
    for (y = 300; y < H; y++) {
      var dd = (y - 300) / 191;
      var spread = 30 + dd * 170;
      for (x = 0; x < W; x++) {
        var e = 1 - Math.abs(x - cx) / spread;
        if (e <= 0) continue;
        var v = h2(x, y * 3 + Math.floor(t * 0.3));
        if (v < 0.72) continue;
        var len = 1 + Math.round(h2(x + 7, y) * (1 + dd * 3));
        for (i = 0; i < len; i++)
          fb.px(x + i, y, dd < 0.32 ? p.warm[0] : p.warm[1], Math.min(255, e * (170 - dd * 95) * (v - 0.7) * 3.4));
      }
    }
    /* low swell bands */
    for (y = 300; y < H; y++) {
      var d2 = (y - 300) / 191;
      for (x = 0; x < W; x++) {
        var sw = Math.sin(y * 0.5 + n1(x * 0.01) * 3.4);
        if (sw > 0.95) fb.px(x, y, p.water[0], 40 + d2 * 30);
        else if (sw < -0.96) fb.px(x, y, p.water[7], 50);
      }
    }
  }

  function nightWater(fb, p, t) {
    var i, y, x;
    /* the bank mirrored as a dark band right under the shore */
    for (y = 296; y < 322; y++) {
      var a3 = (1 - (y - 296) / 26) * 120;
      for (x = 0; x < W; x++) fb.px(x, y, p.dark, a3 * (0.5 + 0.5 * n1(x * 0.08)));
    }
    /* broad warm glow of the floodlit hill sitting on the water */
    for (y = 296; y < 392; y++) {
      var a2 = Math.max(0, 1 - (y - 296) / 96) * 34;
      for (x = 0; x < W; x++) fb.px(x, y, p.lit2, a2 * (0.35 + 0.65 * n1(x * 0.014 + 2)));
    }
    /* long vertical reflections: straight bands, bright at the shore, fading down */
    for (i = 0; i < LAMPS.length; i++) {
      var L = LAMPS[i];
      if (L.k < 0.42) continue;
      var top = shoreY(L.x) + 1;
      var c0 = L.c > 0.74 ? p.white : L.c > 0.44 ? p.gold[0] : p.cy[0];
      var c1 = L.c > 0.74 ? p.gold[2] : L.c > 0.44 ? p.gold[1] : p.cy[1];
      var strength = 0.3 + L.k * 0.8;
      /* soft bloom */
      for (y = top; y < H; y++) {
        var db = (y - top) / (H - top);
        var wb = 3 + Math.round(db * 3);
        var wob = Math.round(Math.sin(y * 0.055 + i) * 1.1);
        for (x = -wb; x <= wb; x++) {
          var eb = 1 - Math.abs(x) / (wb + 1);
          fb.px(L.x + x + wob, y, c1, Math.max(0, (1 - db * 0.9) * 26 * strength * eb));
        }
      }
      /* bright core */
      for (y = top; y < H; y++) {
        var d = (y - top) / (H - top);
        var wdt = Math.round(d * 1.8);
        var wo = Math.round(Math.sin(y * 0.055 + i) * 1.1);
        if (h2(i, Math.floor(y * 0.34 + t * 0.3)) > 0.88) continue;
        for (x = -wdt; x <= wdt; x++) {
          var e = 1 - Math.abs(x) / (wdt + 1);
          fb.px(L.x + x + wo, y, x === 0 ? c0 : c1, Math.max(0, (1 - d * 0.78) * 200 * strength * e));
        }
      }
    }
    /* a little horizontal shimmer over the top of the reflections */
    for (y = 316; y < 420; y++) {
      for (x = 0; x < W; x++) {
        if (h2(x * 2.3, y * 5.1) > 0.992) fb.px(x, y, p.white, 60);
      }
    }
  }

  /* ---------- BANK: grass strip, palms, mudbrick houses ---------- */
  function bankTop(x) { return BANK_TOP + (n1(x * 0.055 + 9) - 0.5) * 7 + (n1(x * 0.2 + 3) - 0.5) * 2.5; }

  function drawBank(fb, p, scene) {
    var x, y, k;
    for (x = 0; x < W; x++) {
      var sy = shoreY(x), ty = Math.round(bankTop(x));
      for (y = ty; y < sy; y++) {
        var d = y - ty, hgt = sy - ty;
        var lvl = d < 2 ? 0.5 : d < 6 ? 1.3 : d < hgt - 7 ? 2.0 : 2.6;
        lvl += (n1(x * 0.11 + y * 0.4) - 0.5) * 0.8;
        if (scene === 'night') lvl += 1.2;
        band(fb, x, y, p.bankGreen, lvl);
      }
      /* sunlit grass edge, then the wet mud line at the water */
      fb.px(x, ty, p.bankGreen[scene === 'day' ? 0 : 1], 235);
      fb.px(x, ty + 1, p.bankGreen[scene === 'day' ? 1 : 2], 200);
      for (y = Math.floor(sy) - 2; y < sy + 1; y++) fb.px(x, y, p.brick[1], 240);
      if (n1(x * 0.5) > 0.6) fb.px(x, Math.floor(sy) - 3, p.brick[0], 180);
    }

    /* dark clumps of scrub along the top edge so it never reads as a straight line */
    for (k = 0; k < 120; k++) {
      var cx = -20 + k * 8 + (n1(k * 1.7) - 0.5) * 9;
      var cy = Math.round(bankTop(cx)) + 1;
      var rx = 3 + n1(k * 3.1) * 5, ry = 2 + n1(k * 2.2) * 3;
      fb.ell(cx, cy, rx, ry, p.bankGreen[2], 235);
      fb.ell(cx, cy - 1, rx * 0.7, ry * 0.7, p.bankGreen[1], 200);
    }

    /* back row: houses and tall palms */
    for (k = 0; k < 26; k++) {
      var bx = -30 + k * 36 + (n1(k * 5.7) - 0.5) * 22;
      var bh = 6 + Math.round(n1(k * 4.4) * 7);
      house(fb, p, Math.round(bx), Math.round(bankTop(bx)) + 3 + Math.round(n1(k * 2.9) * 4),
        9 + Math.round(n1(k * 1.3) * 15), bh, k, scene);
    }
    for (k = 0; k < 30; k++) {
      var px0 = -34 + k * 31 + (n1(k * 3.1) - 0.5) * 20;
      var hh = 16 + Math.round(n1(k * 1.7 + 2) * 20);
      palm(fb, p, Math.round(px0), Math.round(bankTop(px0)) + 5, hh, (n1(k * 2.3) - 0.5) * 1.6, k, scene);
    }
    /* front row: the palms right on the water */
    for (k = 0; k < 34; k++) {
      var px1 = -24 + k * 27 + (n1(k * 7.7) - 0.5) * 18;
      var hh2 = 13 + Math.round(n1(k * 2.9 + 5) * 17);
      palm(fb, p, Math.round(px1), Math.round(shoreY(px1)) - 4, hh2, (n1(k * 3.7) - 0.5) * 1.8, k + 40, scene);
    }
    /* a couple of cream buildings with blue trim, as on the corniche */
    house(fb, p, 690, Math.round(shoreY(690)) - 4, 26, 9, 91, scene);
    house(fb, p, 726, Math.round(shoreY(726)) - 4, 18, 7, 92, scene);
    /* moored rowing boats along the edge */
    for (k = 0; k < 11; k++) {
      var mx = 20 + k * 82 + (n1(k * 9.1) - 0.5) * 44;
      moored(fb, p, Math.round(mx), Math.round(shoreY(mx)), k, scene);
    }
    if (scene !== 'day') lamps(fb, p, scene);
  }

  function palm(fb, p, x, baseY, h, lean, seed, scene) {
    var i, f, s2;
    var trunk = scene === 'night' ? p.trunk : p.trunk;
    var leafA = p.palmC[0], leafB = p.palmC[1], leafC = p.palmC[2];
    for (i = 0; i < h; i++) {
      var yy = baseY - i;
      var xx = Math.round(x + lean * Math.pow(i / h, 1.8) * 7);
      fb.px(xx, yy, trunk);
      if (i < h - 3) fb.px(xx + 1, yy, trunk, 230);
      if (i % 5 === 0) fb.px(xx + 1, yy, leafC, 90);
    }
    var cx = Math.round(x + lean * 7), cy = baseY - h;
    /* crown: a dark knot with short fronds drooping out of it */
    for (f = 0; f < 9; f++) {
      var ang = -Math.PI + (f / 8) * Math.PI;
      var len = 4 + Math.round(n1(seed * 3.3 + f) * 4);
      for (s2 = 1; s2 <= len; s2++) {
        var px0 = cx + Math.round(Math.cos(ang) * s2 * 1.15);
        var py0 = cy + Math.round(Math.sin(ang) * s2 * 0.5 + s2 * s2 / (len * 2.6) * 1.6);
        fb.px(px0, py0, s2 > len - 2 ? leafC : leafA);
        if (s2 > 1 && s2 < len - 1 && n1(s2 + seed) > 0.55) fb.px(px0, py0 + 1, leafB, 190);
      }
    }
    fb.ell(cx, cy, 2, 1.4, leafC);
    fb.px(cx, cy - 1, leafA); fb.px(cx - 1, cy - 1, leafB); fb.px(cx + 1, cy - 1, leafB);
    if (scene === 'night') fb.px(cx, cy, p.green[1], 220);
  }

  function house(fb, p, x, y, w, h, seed, scene) {
    var wall = scene === 'night' ? p.brick[0] : p.brick[0];
    var wallD = scene === 'night' ? p.brick[1] : p.brick[1];
    var roof = scene === 'night' ? p.brick[2] : p.cream;
    fb.rect(x, y - h, w, h, wall);
    fb.rect(x + w - 3, y - h, 3, h, wallD);
    fb.hl(x - 1, x + w, y - h - 1, roof, 235);
    fb.hl(x, x + w - 1, y - h, wallD, 200);
    /* door + windows */
    fb.rect(x + 2, y - 3, 2, 3, p.dark, 200);
    for (var i = 0; i < Math.floor(w / 6); i++) {
      var wx = x + 5 + i * 6;
      if (wx > x + w - 4) break;
      var lit = scene !== 'day' && h2(seed, i) > 0.35;
      fb.rect(wx, y - h + 3, 2, 2, lit ? p.win[0] : p.dark, lit ? 240 : 190);
    }
  }

  function moored(fb, p, x, y, seed, scene) {
    var hull = scene === 'night' ? p.hull[0] : (h2(seed, 3) > 0.4 ? p.white : p.brick[0]);
    var len = 8 + Math.round(h2(seed, 1) * 10);
    fb.hl(x, x + len, y - 2, hull);
    fb.hl(x + 1, x + len - 1, y - 1, hull);
    fb.hl(x + 2, x + len - 2, y, scene === 'night' ? p.hull[1] : p.hull[0], 220);
    fb.px(x + len, y - 4, hull); fb.px(x + len, y - 3, hull);
  }

  function lamps(fb, p, scene) {
    for (var i = 0; i < LAMPS.length; i += 2) {
      var L = LAMPS[i], y = Math.round(shoreY(L.x)) - 3;
      var c = L.c > 0.72 ? p.white : L.c > 0.42 ? p.gold[0] : p.cy[0];
      fb.px(L.x, y, c);
      fb.px(L.x, y - 1, c, 200);
      fb.ell(L.x, y, 4, 3, c, scene === 'night' ? 45 : 30);
      fb.px(L.x, y - 6, p.brick[2], 200);
    }
  }

  /* ---------- FELUCCAS ---------- */
  function felucca(fb, p, x, y, s, scene, seed) {
    var sailA = p.sail[0], sailB = p.sail[1], sailC = p.sailShade;
    var hl = Math.round(16 * s), hh = Math.round(7 * s);
    fb.poly([[x - hl, y - hh], [x + hl, y - hh - 1], [x + hl - 4 * s, y], [x - hl + 4 * s, y]], p.hull[0]);
    fb.hl(x - hl + 1, x + hl - 2, y - hh - 1, p.hullTrim, 220);
    fb.hl(x - hl + 3, x + hl - 4, y - 1, p.hull[1]);
    fb.px(x + hl - 1, y - hh - 2, p.hullTrim, 200);
    var mh = Math.round(62 * s);
    var mx = x + Math.round(2 * s);
    fb.vl(mx, y - hh - mh, y - hh, p.hull[0]);
    var A = [x + Math.round(5 * s), y - hh - mh];
    var B = [x - Math.round(17 * s), y - hh - Math.round(3 * s)];
    var C = [x + Math.round(31 * s), y - hh - Math.round(8 * s)];
    var yTop = A[1], yBot = Math.max(B[1], C[1]);
    for (var yy = Math.floor(yTop); yy <= Math.ceil(yBot); yy++) {
      var t = (yy - A[1]) / (B[1] - A[1]);
      if (t < 0 || t > 1) continue;
      var xl = A[0] + (B[0] - A[0]) * t - Math.sin(t * Math.PI) * 3.2 * s;
      var xr = A[0] + (C[0] - A[0]) * t + Math.sin(t * Math.PI) * 2.4 * s;
      for (var xx = Math.round(xl); xx <= Math.round(xr); xx++) {
        var f = (xx - xl) / Math.max(1, xr - xl);
        var c = f > 0.84 ? sailC : f > 0.6 ? sailB : sailA;
        fb.px(xx, yy, c);
        if ((yy - A[1]) % 7 === 0 && f > 0.08) fb.px(xx, yy, sailB, 150);
      }
    }
    fb.vl(mx, y - hh - mh, y - hh, p.hull[0]);
    fb.hl(C[0] - 2, x + hl, C[1], p.hull[0], 180);
    if (scene === 'night') {
      fb.px(x + 2, y - hh - 3, p.win[0], 240);
      fb.ell(x + 2, y - hh - 3, 4, 3, p.win[1], 40);
    }
  }

  function drawFeluccas(fb, p, scene) {
    if (scene === 'day') {
      felucca(fb, p, 196, 330, 1.25, scene, 1);
      felucca(fb, p, 690, 322, 0.55, scene, 2);
      felucca(fb, p, 610, 318, 0.4, scene, 3);
      felucca(fb, p, 300, 318, 0.34, scene, 4);
    } else if (scene === 'sunset') {
      /* foreground rig cropped by the left edge, as in the dusk photo */
      foregroundRig(fb, p, scene);
      felucca(fb, p, 760, 344, 0.85, scene, 5);
      felucca(fb, p, 232, 330, 0.5, scene, 6);
    } else {
      felucca(fb, p, 176, 336, 0.95, scene, 7);
      felucca(fb, p, 700, 326, 0.62, scene, 8);
      felucca(fb, p, 300, 320, 0.4, scene, 9);
      foregroundRig(fb, p, scene);
    }
  }

  /* the big moored felucca whose mast and rigging cut across the left edge */
  function foregroundRig(fb, p, scene) {
    var mastX = 112, y, i;
    var dark = scene === 'night' ? p.hull[1] : p.hull[0];
    var mid = scene === 'night' ? p.hull[0] : p.hull[0];
    var sailA = scene === 'night' ? p.sail[0] : p.sail[0];
    var sailB = scene === 'night' ? p.sail[1] : p.sail[1];
    var sailC = scene === 'night' ? p.sail[1] : p.sail[2];
    /* stays first, thin, behind everything */
    var ropes = [[mastX + 2, 6, 470, 250], [mastX + 2, 96, 372, 330], [mastX + 2, 210, 250, 392]];
    for (var r = 0; r < ropes.length; r++) {
      var A = ropes[r];
      var steps = Math.max(Math.abs(A[2] - A[0]), Math.abs(A[3] - A[1]));
      for (var st = 0; st <= steps; st++) {
        var t = st / steps;
        fb.px(Math.round(A[0] + (A[2] - A[0]) * t), Math.round(A[1] + (A[3] - A[1]) * t),
          scene === 'night' ? p.hullTrim : p.hull[0], 60);
      }
    }
    /* mast: tapered, dark, with a pale highlight on the left edge */
    for (y = -8; y < 470; y++) {
      var w = y > 330 ? 6 : y > 120 ? 5 : 4;
      fb.rect(mastX - (w >> 1), y, w, 1, dark);
      fb.px(mastX - (w >> 1), y, scene === 'night' ? p.hullTrim : p.hullTrim, 55);
      fb.px(mastX + (w >> 1) - 1, y, mid, 140);
    }
    /* furled lateen sail lashed along the mast: a tapered bundle */
    for (y = 40; y < 336; y++) {
      var tt = (y - 40) / 296;
      var rad = 2 + Math.sin(tt * Math.PI) * 3.4;
      var x0 = mastX + 3;
      for (var xx = 0; xx < rad * 2; xx++) {
        var f = xx / (rad * 2);
        fb.px(x0 + xx, y, f < 0.22 ? sailB : f < 0.7 ? sailC : sailB);
      }
      fb.px(x0 - 1, y, dark, 160);
      if (y % 26 === 0) for (xx = 0; xx < rad * 2; xx++) fb.px(x0 + xx, y, dark, 90);
    }
    /* boom sticking out to the right, and the hull edge off the bottom */
    for (i = 0; i < 60; i++) fb.px(mastX + 4 + i, 340 + Math.round(i * 0.12), dark, 200);
    fb.poly([[mastX - 44, 452], [mastX + 52, 444], [mastX + 46, 491], [mastX - 48, 491]], dark);
    fb.hl(mastX - 44, mastX + 52, 445, scene === 'night' ? p.hullTrim : p.hullTrim, 90);
  }

  /* ---------- CRUISE SHIP ---------- */
  function drawShip(fb, p, scene) {
    if (scene === 'day') return;
    var x0 = 300, x1 = 616, y = 318, x, y2, i;
    var hullC = p.hull[0], hullD = p.hull[1];
    var deckC = p.deck[0], deckD = p.deck[1], deckS = p.deck[2];
    var win = p.win[0], win2 = p.win[1], win3 = p.win[2];
    /* reflection under the hull, drawn first */
    for (y2 = y; y2 < y + 60; y2++) {
      var d = (y2 - y) / 60;
      for (x = x0 - 12; x < x1 + 14; x++) {
        if (h2(x, y2) < 0.35 + d * 0.4) continue;
        var e = 1 - Math.abs((x - (x0 + x1) / 2) / ((x1 - x0) / 2 + 12));
        if (e <= 0) continue;
        fb.px(x, y2, h2(x, y2 + 5) > 0.55 ? win : win2, Math.max(0, (1 - d * 1.05) * 130 * e));
      }
    }
    /* hull */
    fb.poly([[x0 - 10, y - 18], [x1 + 12, y - 18], [x1 - 1, y], [x0 + 7, y]], hullC);
    fb.hl(x0 - 9, x1 + 10, y - 18, deckC, 210);
    fb.hl(x0 - 8, x1 + 9, y - 17, hullC, 255);
    fb.hl(x0 - 9, x1 + 10, y - 16, hullD, 200);
    for (x = x0 + 2; x < x1; x += 2) fb.px(x, y - 1, hullD);
    /* portholes on the lower hull */
    for (x = x0 + 6; x < x1 - 4; x += 6) {
      fb.px(x, y - 12, win3, 210);
      fb.px(x, y - 11, win3, 140);
    }
    /* three decks, each stepped in, with a dark band between them */
    var decks = [[y - 34, y - 18, 0], [y - 47, y - 34, 10], [y - 58, y - 47, 20]];
    for (i = 0; i < decks.length; i++) {
      var d0 = decks[i][0], d1 = decks[i][1], ins = decks[i][2];
      var lx = x0 + 2 + ins, rx = x1 - 2 - ins;
      fb.rect(lx, d0, rx - lx, d1 - d0, deckC);
      fb.rect(lx, d0, rx - lx, 1, deckD);
      fb.rect(lx, d1 - 2, rx - lx, 2, deckD);
      fb.vl(lx, d0, d1 - 1, deckD);
      fb.vl(rx - 1, d0, d1 - 1, deckD);
      /* window row */
      for (x = lx + 3; x < rx - 4; x += 4) {
        var lit = h2(x, d0) > (scene === 'sunset' ? 0.35 : 0.1);
        fb.rect(x, d0 + 3, 2, 3, lit ? win : deckS);
        if (lit && h2(x, d0 + 2) > 0.6) fb.px(x, d0 + 3, win2);
      }
      /* promenade rail along the deck edge */
      for (x = lx; x < rx; x += 2) fb.px(x, d1 - 3, deckS, 170);
    }
    /* top deck: rail, funnel, mast */
    var tx0 = x0 + 26, tx1 = x1 - 26;
    fb.hl(tx0, tx1, y - 59, deckD, 220);
    for (x = tx0; x < tx1; x += 3) fb.px(x, y - 60, deckD, 150);
    fb.rect(x0 + 108, y - 70, 16, 11, deckD);
    fb.rect(x0 + 108, y - 72, 16, 2, hullD);
    fb.rect(x0 + 108, y - 70, 16, 1, win3, 190);
    fb.vl(x0 + 54, y - 78, y - 59, hullD);
    fb.px(x0 + 54, y - 79, win, 240);
    for (i = 0; i < 4; i++) fb.px(x0 + 30 + i * 66, y - 62, win, 170);
    /* warm spill at the waterline */
    for (x = x0; x < x1; x++) for (var k = 0; k < 5; k++) fb.px(x, y + k, win, 46 - k * 8);
  }

  /* ---------- public API ---------- */
  function hasLayer(name, scene) {
    if (name === 'ship') return scene !== 'day';
    return true;
  }
  function drawLayer(name, scene, t) {
    var p = PAL[scene], fb = new FB(W, H);
    t = t || 0;
    if (name === 'sky') drawSky(fb, p, scene);
    else if (name === 'hill') drawHill(fb, p, scene);
    else if (name === 'water') drawWater(fb, p, scene, t);
    else if (name === 'bank') drawBank(fb, p, scene);
    else if (name === 'feluccas') drawFeluccas(fb, p, scene);
    else if (name === 'ship') drawShip(fb, p, scene);
    return fb;
  }
  var LAYERS = ['sky', 'hill', 'water', 'bank', 'feluccas', 'ship'];
  return {
    W: W, H: H, S: S, LAYERS: LAYERS, SCENES: ['day', 'sunset', 'night'],
    drawLayer: drawLayer, hasLayer: hasLayer, PAL: PAL,
    shoreY: shoreY, ridgeY: ridgeY, FB: FB
  };
})();
