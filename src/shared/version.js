/* Version comparison for the update check.
   "1.10.0" is newer than "1.9.0", which a plain string compare gets wrong, and a
   tag may or may not carry the leading "v". */
'use strict';

function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x - y;
  }
  return 0;
}

function isNewer(candidate, current) { return compareVersions(candidate, current) > 0; }

module.exports = { compareVersions, isNewer };
