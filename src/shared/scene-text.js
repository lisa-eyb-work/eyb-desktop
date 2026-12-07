'use strict';

/* The words printed on the scene: the felucca's sail and the cruise ship's hull.

   The scene draws them with a 3x5 pixel font that has Latin capitals, the digits
   and a handful of marks. Anything outside that set is dropped rather than drawn
   as an empty box, and the length is capped at what the printed surface holds, so
   the art never reflows:

     sail  17 px wide printable area on the cloth, 4 px per character, two lines
           -> 4 characters a line, 8 in all
     ship  69 px of hull line, 4 px per character, less a margin at the bow -> 15

   Both are counted after cleaning, so the numbers a person sees in the settings
   window are the numbers that fit. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EYBSceneText = factory();
})(typeof self !== 'undefined' ? self : this, function () {
const LIMITS = { sail: 8, ship: 15 };
const DEFAULT_TEXT = { sail: 'EYB TECH', ship: 'EYBTECH.COM' };
/* Exactly the glyphs in the micro font. */
const ALLOWED = /[A-Z0-9 .\-/&]/;

function clean(value, max) {
  const text = String(value == null ? '' : value).toUpperCase();
  let out = '';
  for (const ch of text) {
    if (ALLOWED.test(ch)) out += ch;
  }
  out = out.replace(/\s+/g, ' ').trim();
  const limit = typeof max === 'number' ? max : 0;
  if (limit > 0 && out.length > limit) {
    /* Cut on a word boundary when the cut would land inside a word, so a long
       line reads as fewer words rather than half a word. */
    const cut = out.slice(0, limit);
    const space = cut.lastIndexOf(' ');
    const keepWords = space >= Math.ceil(limit / 2) && out.charAt(limit) !== ' ';
    out = (keepWords ? cut.slice(0, space) : cut).replace(/\s+$/, '');
  }
  return out;
}

function sail(value) { return clean(value, LIMITS.sail); }
function ship(value) { return clean(value, LIMITS.ship); }

/* Two lines on the sail, split on a space when there is one so the words stay
   whole, otherwise down the middle. */
function sailLines(value) {
  const text = sail(value);
  if (!text) return [];
  if (text.length <= 4) return [text];
  const words = text.split(' ');
  if (words.length > 1) {
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ');
      const b = words.slice(i).join(' ');
      if (a.length <= 4 && b.length <= 4) {
        const score = Math.max(a.length, b.length);
        if (!best || score < best.score) best = { lines: [a, b], score };
      }
    }
    if (best) return best.lines;
  }
  const half = Math.ceil(text.length / 2);
  return [text.slice(0, half).slice(0, 4), text.slice(half).slice(0, 4)].filter(Boolean);
}

/* What the scene should print, with the shipped words when a value is missing. */
function resolve(options) {
  const o = options || {};
  return {
    sail: sail(o.sail == null ? DEFAULT_TEXT.sail : o.sail),
    ship: ship(o.ship == null ? DEFAULT_TEXT.ship : o.ship)
  };
}

return { LIMITS, DEFAULT_TEXT, ALLOWED, clean, sail, ship, sailLines, resolve };
});
