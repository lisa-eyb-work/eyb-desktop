#!/usr/bin/env node
/* Self-test for the parts that can run without Electron: the sun maths, the
   prayer-time maths, the Hijri date, and the scene/widget files on disk.
   Run with `npm run check`. No dependencies. */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const sun = require('../src/shared/sun');
const prayer = require('../src/shared/prayer');
const hijri = require('../src/shared/hijri');
const version = require('../src/shared/version');

let failures = 0;
function ok(name, condition, detail) {
  if (condition) {
    console.log('  ok   ' + name);
  } else {
    failures++;
    console.log('  FAIL ' + name + (detail ? '  (' + detail + ')' : ''));
  }
}
function near(name, actual, expected, tolerance, unit) {
  ok(name, Math.abs(actual - expected) <= tolerance,
    'got ' + actual + ', expected ' + expected + ' +/- ' + tolerance + (unit || ''));
}

const TZ = 'Africa/Cairo';
const CAIRO = { latitude: 30.02866, longitude: 31.219194 };
const fmt = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const minutesOf = (d) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const get = (t) => parseInt(p.find((x) => x.type === t).value, 10);
  return get('hour') * 60 + get('minute');
};

console.log('sun');
{
  const day = new Date('2026-12-07T12:00:00Z');
  const t = sun.sunTimes(day, CAIRO.latitude, CAIRO.longitude);
  /* Reference: Open-Meteo daily sunrise/sunset for Cairo, 2026-12-07 */
  near('sunrise 06:37', minutesOf(t.sunrise), 6 * 60 + 37, 3, ' min');
  near('sunset 16:55', minutesOf(t.sunset), 16 * 60 + 55, 3, ' min');
  const noon = sun.position(new Date('2026-12-07T09:46:00Z'), CAIRO.latitude, CAIRO.longitude);
  ok('sun is highest near solar noon', noon.altitude > 30, noon.altitude.toFixed(1) + ' deg');
  ok('day factor at 30 deg altitude', sun.nightFactor(30) === 0);
  ok('night factor at -20 deg altitude', sun.nightFactor(-20) === 1);
  ok('night factor is 0.5 at the horizon', Math.abs(sun.nightFactor(0) - 0.5) < 1e-9);
  ok('azimuth at noon is southerly', noon.azimuth > 150 && noon.azimuth < 220, noon.azimuth.toFixed(0));
  const polar = sun.sunTimes(new Date('2026-12-21T12:00:00Z'), 69.65, 18.96);
  ok('polar night is reported, not a crash', polar.polar === 'polar-night');
  const ac = sun.azimuthAcrossScene(90);
  ok('azimuth mapping starts at 0', Math.abs(ac) < 1e-9);
}

console.log('prayer times');
{
  const day = new Date('2026-12-07T12:00:00Z');
  const p = prayer.times(day, CAIRO.latitude, CAIRO.longitude, { method: 'egyptian' }).times;
  /* Reference: Aladhan API, method 5 (Egyptian General Authority), Cairo */
  near('fajr 05:06', minutesOf(p.fajr), 5 * 60 + 6, 3, ' min');
  near('dhuhr 11:46', minutesOf(p.dhuhr), 11 * 60 + 46, 3, ' min');
  near('asr 14:36', minutesOf(p.asr), 14 * 60 + 36, 3, ' min');
  near('maghrib 16:55', minutesOf(p.maghrib), 16 * 60 + 55, 3, ' min');
  near('isha 18:18', minutesOf(p.isha), 18 * 60 + 18, 3, ' min');
  const hanafi = prayer.times(day, CAIRO.latitude, CAIRO.longitude, { method: 'egyptian', madhab: 'hanafi' }).times;
  ok('hanafi asr is later than shafi asr', hanafi.asr > p.asr);
  const nxt = prayer.next(p, new Date('2026-12-07T13:00:00Z'));
  ok('next prayer after 15:00 local is maghrib', nxt && nxt.name === 'maghrib', nxt && nxt.name);
}

console.log('version compare');
{
  ok('1.10.0 beats 1.9.0', version.isNewer('1.10.0', '1.9.0'));
  ok('v1.2.0 equals 1.2.0', version.compareVersions('v1.2.0', '1.2.0') === 0);
  ok('same version is not newer', !version.isNewer('1.2.0', '1.2.0'));
  ok('older is not newer', !version.isNewer('1.1.9', '1.2.0'));
  ok('patch bump is newer', version.isNewer('v1.2.1', '1.2.0'));
  ok('missing parts count as zero', version.compareVersions('1.2', '1.2.0') === 0);
}

console.log('hijri date');
{
  const h = hijri.format(new Date('2026-12-07T12:00:00Z'), TZ);
  ok('27 Jumada al-Akhira 1448', h.day === 27 && h.month === 6 && h.year === 1448, h.text);
  ok('month name present', h.monthName === 'JUMADA AL-AKHIRA', h.monthName);
  ok('arabic month name present', !!h.monthNameAr);
}

console.log('scenes');
{
  const dir = path.join(ROOT, 'scenes');
  const folders = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  ok('at least three scenes ship', folders.length >= 3, folders.join(', '));
  for (const id of folders) {
    const folder = path.join(dir, id);
    let manifest = null;
    try {
      manifest = JSON.parse(fs.readFileSync(path.join(folder, 'scene.json'), 'utf8'));
    } catch (e) {
      ok(id + ': scene.json parses', false, e.message);
      continue;
    }
    ok(id + ': manifest id matches folder', manifest.id === id, manifest.id);
    ok(id + ': entry exists', fs.existsSync(path.join(folder, manifest.entry || 'index.html')));
    ok(id + ': has width and height', manifest.width > 0 && manifest.height > 0);
  }
}

console.log('widgets');
{
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'widgets', 'catalog.json'), 'utf8'));
  ok('catalog lists widgets', catalog.widgets.length >= 7, String(catalog.widgets.length));
  for (const w of catalog.widgets) {
    const file = path.join(ROOT, 'widgets', w.file);
    if (!fs.existsSync(file)) { ok(w.id + ': file exists', false, w.file); continue; }
    const src = fs.readFileSync(file, 'utf8');
    try {
      new vm.Script(src, { filename: file });
      ok(w.id + ': parses', true);
    } catch (e) {
      ok(w.id + ': parses', false, e.message);
    }
    ok(w.id + ': registers itself', /EYB\.widgets\.register\s*\(/.test(src));
  }
}

console.log('pages');
{
  for (const page of ['widgets/widgets.html', 'main.js', 'src/preload.js']) {
    ok(page + ' exists', fs.existsSync(path.join(ROOT, page)));
  }
  for (const page of ['scenes/aswan/index.html', 'scenes/dunes/index.html', 'scenes/cairo/index.html']) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    ok(page + ' loads the pixel kit', /pixel-kit\.js/.test(html));
    ok(page + ' loads the scene runtime', /scene-runtime\.js/.test(html));
    /* The layered Aswan scene draws its layers from aswan.js; the other two draw
       into a single 320x200 canvas. */
    if (/aswan\.js/.test(html)) {
      ok(page + ' loads the layer art', /aswan\.js/.test(html));
      ok(page + ' has the layer manifest', fs.existsSync(path.join(ROOT, 'scenes', 'aswan', 'layers.json')));
      ok(page + ' prints the scene words', /scene-text\.js/.test(html) && /microfont\.js/.test(html));
    } else {
      ok(page + ' has a 320x200 buffer', /width="320" height="200"/.test(html));
    }
  }
}

/* The scene physics has its own deterministic test; run it here so a broken
   integrator fails the same self-test as everything else. */
{
  const { spawnSync } = require('child_process');
  const run = spawnSync(process.execPath, [path.join(__dirname, 'test-sandbox.js')], { encoding: 'utf8' });
  const lines = String(run.stdout || '').trim().split('\n');
  for (const line of lines) {
    if (/^\s+(ok|FAIL)/.test(line)) console.log(line.replace(/^\s+/, '  '));
  }
  ok('scene physics (sandbox) passes', run.status === 0, run.stderr || run.stdout);
}

/* The settings window's own checks: values, clock format, cities, and that every
   setting has a control or is written down as internal. */
{
  const { spawnSync } = require('child_process');
  const run = spawnSync(process.execPath, [path.join(__dirname, 'test-settings.js')], { encoding: 'utf8' });
  ok('settings window (test-settings) passes', run.status === 0, run.stderr || run.stdout);
  console.log('  ' + String(run.stdout || '').trim());
}

/* The settings window has to ship: the page, its script and its stylesheet. */
{
  for (const f of ['settings/index.html', 'settings/settings.js', 'settings/settings.css']) {
    ok(f + ' exists', fs.existsSync(path.join(ROOT, f)));
  }
  const html = fs.readFileSync(path.join(ROOT, 'settings', 'index.html'), 'utf8');
  ok('settings page loads its script', /<script src="settings\.js"><\/script>/.test(html));
  const main = fs.readFileSync(path.join(ROOT, 'src', 'main', 'app.js'), 'utf8');
  ok('settings window is wired to a menu item', /eyb:open-settings/.test(main) && /'settings'/.test(main));
}

/* The living scene: the people are part of the picture, and the interactive
   layer has to keep the mouse while it is on. Both were broken in 1.4.1. */
{
  const scene = fs.readFileSync(path.join(ROOT, 'scenes', 'aswan', 'index.html'), 'utf8');
  ok('the people are drawn whatever the interactive setting is', /life\.show\(true\)/.test(scene));
  ok('a rebuilt scene puts the people back in front', /if \(life\) life\.raise\(\);/.test(scene));
  ok('the life layer can be raised', /raise: function/.test(fs.readFileSync(path.join(ROOT, 'scenes', 'aswan', 'life.js'), 'utf8')));
  const main = fs.readFileSync(path.join(ROOT, 'src', 'main', 'app.js'), 'utf8');
  const over = main.slice(main.indexOf("ipcMain.on('eyb:pointer-over'"), main.indexOf("ipcMain.on('eyb:pointer-over'") + 600);
  ok('the card-hover rule does not disarm the interactive scene', /windows\.lastInteractive\(\)/.test(over));
  ok('the tray can turn the interactive scene on',
    /Interactive scene/.test(fs.readFileSync(path.join(ROOT, 'src', 'main', 'tray.js'), 'utf8')));
}

/* Windows: the desktop placement module has to load on any platform and say why
   it did not attach, rather than throw. */
{
  let desktop = null;
  let threw = null;
  try { desktop = require('../src/platform/win32-desktop'); } catch (e) { threw = e.message; }
  ok('the windows desktop module loads anywhere', !!desktop && !threw, threw || '');
  if (desktop) {
    let st = null;
    try { st = desktop.status(); } catch (e) { st = { reason: 'threw: ' + e.message }; }
    ok('it reports a reason when it cannot attach', !!st && typeof st.attached === 'boolean' && (st.attached || !!st.reason), JSON.stringify(st));
    ok('nothing was attached on this platform', !st.attached);
  }
  const win = fs.readFileSync(path.join(ROOT, 'src', 'platform', 'win32.js'), 'utf8');
  ok('the windows platform places scene windows on the desktop', /win32-desktop/.test(win) && /desktop\.attach\(/.test(win));
  const flow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'build-mac.yml'), 'utf8');
  ok('the build workflow has a windows row', /windows-latest/.test(flow) && /EYB-Desktop-win\.zip/.test(flow));
  ok('the release step only runs on a tag', /if: startsWith\(github\.ref, 'refs\/tags\/'\)/.test(flow));
}

console.log('');
if (failures) {
  console.log(failures + ' check(s) failed');
  process.exit(1);
}
console.log('all checks passed');
