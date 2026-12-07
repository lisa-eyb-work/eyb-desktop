/* Aswan sprites: the bank fisherman in three poses, plus a jumping fish.
 * Same pixel scale as the scenes (1 logical px, shown at 2x) and the same inks.
 * Every pose comes back on its own transparent framebuffer, already outlined so
 * it reads on the bright sand, the dark water and the night sky alike. */
var Sprites = (function () {
  'use strict';
  var FB = Aswan.FB;
  function c(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }

  var INK = {
    skin: c('#c98d5f'), skinD: c('#a06a42'), skinL: c('#e0ab7c'),
    robe: c('#ece0c4'), robeD: c('#c2ad88'), robeL: c('#fbf6e8'), robeLine: c('#a8906c'),
    sash: c('#2f4a6a'), sashD: c('#22374e'),
    cap: c('#fbf6e8'), capD: c('#cfc2a4'),
    rod: c('#5e4029'), line: c('#dfeefc'), float: c('#d94f3d'),
    foot: c('#42332a'), outline: c('#5a4230'),
    wet: c('#a8bcc4'), wetL: c('#c8d8de'), wetD: c('#7c949e'),
    fishBack: c('#3f5f52'), fishMid: c('#8aa79c'), fishBelly: c('#eef2f4'),
    fishFin: c('#2f4a3e'), eye: c('#141614'), drop: c('#cfeaf8')
  };

  /* 1px outline around everything already drawn */
  function outline(fb, col) {
    var src = fb.d.slice(), w = fb.w, h = fb.h;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) << 2;
        if (src[i + 3] > 40) continue;
        var near = false;
        if (x > 0 && src[i - 4 + 3] > 200) near = true;
        if (!near && x < w - 1 && src[i + 4 + 3] > 200) near = true;
        if (!near && y > 0 && src[i - w * 4 + 3] > 200) near = true;
        if (!near && y < h - 1 && src[i + w * 4 + 3] > 200) near = true;
        if (near) fb.px(x, y, col, 235);
      }
    }
  }

  function head(fb, x, y) {
    fb.rect(x, y, 6, 6, INK.skin);
    fb.rect(x + 5, y + 1, 1, 5, INK.skinD);
    fb.px(x + 1, y + 1, INK.skinL);
    fb.px(x + 4, y + 2, INK.eye);
    fb.px(x + 4, y + 4, INK.skinD);
    fb.px(x, y + 5, INK.skinD);
    fb.rect(x - 1, y - 2, 8, 2, INK.cap);
    fb.rect(x - 1, y, 8, 1, INK.capD);
    fb.px(x - 2, y - 1, INK.cap);
    fb.px(x + 6, y - 1, INK.capD);
  }

  function robeBody(fb, cx, top, bot, wTop, wBot) {
    for (var y = top; y < bot; y++) {
      var t = (y - top) / (bot - top);
      var w = Math.round(wTop + (wBot - wTop) * t);
      var x0 = cx - (w >> 1);
      fb.rect(x0, y, w, 1, INK.robe);
      fb.px(x0, y, INK.robeL);
      fb.rect(x0 + w - 2, y, 2, 1, INK.robeD);
      if (y % 6 === 0 && y > top + 2) fb.px(x0 + 2, y, INK.robeLine, 130);
    }
    fb.hl(cx - (wBot >> 1), cx + (wBot >> 1) - 1, bot - 1, INK.robeD);
    fb.hl(cx - (wBot >> 1) - 1, cx + (wBot >> 1), bot - 2, INK.robeL, 190);
  }

  function legs(fb, cx, feet) {
    fb.rect(cx - 3, feet - 4, 2, 4, INK.skinD);
    fb.rect(cx + 2, feet - 4, 2, 4, INK.skinD);
    fb.rect(cx - 4, feet, 3, 2, INK.foot);
    fb.rect(cx + 2, feet, 3, 2, INK.foot);
  }

  /* ---------- 1. standing on the bank with a rod ---------- */
  function idle() {
    var fb = new FB(64, 68);
    var cx = 22, feet = 60;
    legs(fb, cx, feet);
    robeBody(fb, cx, 22, feet - 2, 11, 16);
    fb.rect(cx - 6, 34, 13, 3, INK.sash);
    fb.hl(cx - 6, cx + 6, 34, INK.sashD);
    head(fb, cx - 2, 14);
    fb.rect(cx, 20, 4, 2, INK.skin);
    /* left arm hanging along the body */
    fb.rect(cx - 8, 24, 3, 8, INK.robeD);
    fb.rect(cx - 8, 31, 3, 3, INK.skin);
    /* right arm out front, holding the rod */
    fb.rect(cx + 5, 25, 4, 3, INK.robeD);
    fb.rect(cx + 8, 26, 3, 3, INK.skin);
    /* rod, line, float */
    var rx = cx + 10, ry = 27;
    for (var i = 0; i < 26; i++) {
      fb.px(rx + i, ry - Math.round(i * 0.58), INK.rod);
      if (i < 6) fb.px(rx + i, ry - Math.round(i * 0.58) + 1, INK.rod);
    }
    var tipX = rx + 25, tipY = ry - 14;
    for (var j = 1; j < 20; j++) fb.px(tipX, tipY + j, INK.line, 200);
    fb.px(tipX, tipY + 20, INK.line);
    fb.rect(tipX - 1, tipY + 21, 3, 2, INK.float);
    fb.px(tipX, tipY + 21, c('#f27a63'));
    outline(fb, INK.outline);
    return fb;
  }

  /* ---------- 2. swimming ---------- */
  function swim() {
    var fb = new FB(60, 36);
    var cx = 30, cy = 16;
    /* water: a broken surface line with splash */
    for (var k = -16; k <= 16; k += 2) fb.px(cx + k, 25 + (k % 4 === 0 ? 1 : 0), INK.drop, 190);
    for (var s = 0; s < 14; s++) {
      var sx = cx - 16 + Math.round(Math.sin(s * 2.1) * 14);
      fb.px(sx, 21 - (s % 4), INK.drop, 170);
    }
    /* body lying in the water, head to the right */
    fb.poly([[cx - 14, cy + 2], [cx - 13, cy - 2], [cx - 4, cy - 4], [cx + 4, cy - 3],
    [cx + 7, cy], [cx + 6, cy + 4], [cx - 6, cy + 5], [cx - 13, cy + 5]], INK.robe);
    fb.hl(cx - 13, cx + 5, cy + 4, INK.robeD);
    fb.hl(cx - 12, cx + 3, cy - 3, INK.robeL);
    fb.hl(cx - 6, cx + 4, cy + 1, INK.robeD, 120);
    /* head */
    head(fb, cx + 6, cy - 6);
    /* arm reaching forward, other trailing */
    fb.rect(cx + 10, cy - 2, 8, 2, INK.skin);
    fb.px(cx + 18, cy - 3, INK.skin);
    fb.rect(cx + 2, cy - 5, 6, 2, INK.skin);
    /* legs kicking behind */
    fb.rect(cx - 19, cy - 1, 6, 2, INK.skinD);
    fb.rect(cx - 19, cy + 3, 6, 2, INK.skinD);
    fb.rect(cx - 23, cy - 3, 4, 2, INK.skin);
    fb.rect(cx - 23, cy + 5, 4, 2, INK.skin);
    /* feet splash */
    fb.px(cx - 25, cy - 4, INK.drop, 220); fb.px(cx - 24, cy + 6, INK.drop, 220);
    outline(fb, INK.outline);
    return fb;
  }

  /* ---------- 3. wringing out the galabeya ---------- */
  function wring() {
    var fb = new FB(56, 68);
    var cx = 22, feet = 60;
    legs(fb, cx, feet);
    robeBody(fb, cx, 22, feet - 2, 11, 16);
    fb.rect(cx - 6, 34, 13, 3, INK.sash);
    fb.hl(cx - 6, cx + 6, 34, INK.sashD);
    head(fb, cx - 2, 14);
    fb.rect(cx, 20, 4, 2, INK.skin);
    /* the cloth, held out in front and twisted */
    var cxp = cx + 4;
    for (var y = 26; y < 52; y++) {
      var t = (y - 26) / 26;
      var w = 6 + Math.round(Math.sin(t * 3.4) * 4);
      var off = Math.round(Math.sin(t * 7.4) * 2);
      fb.rect(cxp + off, y, w, 1, INK.wet);
      fb.px(cxp + off, y, INK.wetL);
      fb.px(cxp + off + w - 1, y, INK.wetD);
      if (y % 5 === 0) fb.hl(cxp + off, cxp + off + w - 1, y, INK.wetD, 200);
    }
    /* arms: both sleeves out, hands on the cloth */
    fb.rect(cx - 10, 23, 4, 5, INK.robeD);
    fb.rect(cx - 10, 27, 9, 3, INK.skin);
    fb.rect(cx + 7, 23, 4, 5, INK.robeD);
    fb.rect(cx + 3, 27, 10, 3, INK.skin);
    fb.hl(cx - 10, cx + 12, 29, INK.skinD, 180);
    /* droplets from the twist */
    fb.px(cxp - 4, 53, INK.drop, 230); fb.px(cxp + 6, 54, INK.drop, 200);
    fb.px(cxp + 1, 56, INK.drop, 170); fb.px(cxp + 4, 59, INK.drop, 130);
    fb.px(cxp - 7, 57, INK.drop, 120);
    outline(fb, INK.outline);
    return fb;
  }

  /* ---------- 4. jumping fish ---------- */
  function fish() {
    var fb = new FB(50, 32);
    var cx = 24, cy = 17;
    var body = [[cx - 13, cy + 1], [cx - 10, cy - 3], [cx - 4, cy - 6], [cx + 3, cy - 6],
    [cx + 8, cy - 4], [cx + 11, cy - 1], [cx + 11, cy + 2], [cx + 6, cy + 4],
    [cx - 2, cy + 5], [cx - 9, cy + 4], [cx - 12, cy + 3]];
    fb.poly(body, INK.fishMid);
    for (var x = cx - 13; x < cx + 12; x++) {
      for (var y = cy - 7; y < cy + 6; y++) {
        var g = fb.get(x, y);
        if (!g || g[3] < 200) continue;
        if (y < cy - 2) fb.px(x, y, INK.fishBack);
        else if (y > cy + 1) fb.px(x, y, INK.fishBelly);
        else if (y < cy) fb.px(x, y, INK.fishMid);
      }
    }
    /* scales: a couple of light ticks on the flank */
    fb.px(cx - 4, cy - 1, INK.fishMid); fb.px(cx, cy, INK.fishMid); fb.px(cx + 3, cy - 1, INK.fishMid);
    fb.poly([[cx - 13, cy + 1], [cx - 19, cy - 4], [cx - 17, cy + 1], [cx - 19, cy + 6]], INK.fishFin);
    fb.poly([[cx - 2, cy - 6], [cx + 2, cy - 11], [cx + 5, cy - 6]], INK.fishFin);
    fb.poly([[cx - 1, cy + 4], [cx + 3, cy + 8], [cx + 5, cy + 3]], INK.fishFin);
    fb.px(cx + 8, cy - 2, INK.eye); fb.px(cx + 9, cy - 2, INK.eye);
    fb.px(cx + 8, cy - 3, INK.fishBelly);
    fb.hl(cx + 6, cx + 9, cy + 3, INK.fishBack, 190);
    fb.px(cx + 11, cy, INK.fishBack);
    /* droplets flying off the jump */
    fb.px(cx - 6, cy - 12, INK.drop, 220); fb.px(cx - 4, cy - 14, INK.drop, 170);
    fb.px(cx + 6, cy - 13, INK.drop, 200); fb.px(cx + 9, cy - 15, INK.drop, 140);
    fb.px(cx - 16, cy - 8, INK.drop, 180); fb.px(cx + 14, cy - 7, INK.drop, 160);
    fb.px(cx + 1, cy + 9, INK.drop, 150);
    outline(fb, INK.outline);
    return fb;
  }

  var POSES = { idle: idle, swim: swim, wring: wring, fish: fish };
  return { POSES: POSES, INK: INK, draw: function (n) { return POSES[n](); } };
})();
