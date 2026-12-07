'use strict';

/* What is actually inside the bundle?

   The package scripts tell electron-packager to leave the art agent's three
   reference stills out. This reads the built app.asar and says whether they are
   in there, and whether the scene the app needs is.

     node scripts/diag-asar-files.js <path to app.asar> */

const asarPath = process.argv[2];
if (!asarPath) {
  console.log('usage: node scripts/diag-asar-files.js <app.asar>');
  process.exit(0);
}

let asar = null;
for (const name of ['@electron/asar', 'asar']) {
  try {
    asar = require(name);
    break;
  } catch (e) {
    /* try the next name */
  }
}
if (!asar) {
  console.log('asar module not found, skipping');
  process.exit(0);
}

const list = (asar.listPackage || asar.list)(asarPath);
const stills = list.filter((p) => /aswan-(day|sunset|night)-1512x982\.png$/.test(p) || /\/previews\//.test(p));
const scene = list.filter((p) => /scenes\/aswan\/(index\.html|life\.js|layers\.json|scene\.json|aswan\.js|sprites\.js)$/.test(p));

console.log('asar entries:', list.length);
console.log('reference stills inside the bundle:', stills.length);
stills.slice(0, 10).forEach((p) => console.log('  ', p));
console.log('scene files inside the bundle:', scene.length);
scene.forEach((p) => console.log('  ', p));
