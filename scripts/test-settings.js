'use strict';

/* Checks for the settings window: the values it writes, the clock format every
   time display shares, the city table behind the pickers, and - the one that
   matters most - that every setting in settings.js has a control in the window
   or is written down here as deliberately internal. */

const fs = require('fs');
const path = require('path');

const settings = require('../src/main/settings');
const clock = require('../src/shared/clock');
const cities = require('../src/shared/cities');
const prayer = require('../src/shared/prayer');

let pass = 0;
const fails = [];
function check(name, ok, detail) {
  if (ok) { pass++; return; }
  fails.push(name + (detail ? ' (' + detail + ')' : ''));
}

/* ---- clock format ---- */
const at = (h, m) => new Date(2026, 11, 7, h, m, 0);
check('24h is HH:MM', clock.format(at(20, 5), '24h') === '20:05', clock.format(at(20, 5), '24h'));
check('12h is H:MM AM', clock.format(at(9, 5), '12h') === '9:05 AM', clock.format(at(9, 5), '12h'));
check('12h afternoon is PM', clock.format(at(20, 5), '12h') === '8:05 PM', clock.format(at(20, 5), '12h'));
check('12h midnight is 12 AM', clock.format(at(0, 5), '12h') === '12:05 AM', clock.format(at(0, 5), '12h'));
check('12h noon is 12 PM', clock.format(at(12, 0), '12h') === '12:00 PM', clock.format(at(12, 0), '12h'));
check('unknown format falls back to 24h', clock.format(at(7, 30), 'nonsense') === '07:30');

/* ---- defaults ---- */
const D = settings.DEFAULTS;
check('default clock is 24h', D.clock && D.clock.format === '24h');
check('default prayer city is auto', D.widgets.options.prayer.city === 'auto');
check('desktop picture defaults on', D.desktopPicture.on === true);

/* ---- sanitize: the window can only write what settings.js knows ---- */
const clean = settings.sanitize({
  scene: 'cairo',
  clock: { format: '12h' },
  bogus: 1,
  performance: { fpsAc: 'fast', fpsBattery: 12 },
  widgets: { enabled: ['clock'], layout: { clock: { x: 1, y: 2, w: 3, h: 4 } }, options: { prayer: { city: 'Africa/Cairo' } } },
  location: { latitude: 1.5, label: 'X' }
});
check('known string kept', clean.scene === 'cairo');
check('nested value kept', clean.clock && clean.clock.format === '12h');
check('unknown key dropped', !('bogus' in clean));
check('wrong type dropped', !(clean.performance && 'fpsAc' in clean.performance));
check('right type kept beside it', clean.performance && clean.performance.fpsBattery === 12);
check('array kept', Array.isArray(clean.widgets.enabled));
check('layout map kept', clean.widgets.layout && clean.widgets.layout.clock.w === 3);
check('prayer city kept', clean.widgets.options.prayer.city === 'Africa/Cairo');
check('null-allowed leaf kept', clean.location.latitude === 1.5);
check('non-object patch is empty', Object.keys(settings.sanitize('nope')).length === 0);

/* ---- cities ---- */
const list = cities.list();
check('city list is not empty', list.length > 50, String(list.length));
check('cities are sorted', list.every((c, i) => i === 0 || list[i - 1].label <= c.label));
const cairo = cities.get('Africa/Cairo');
check('Cairo is in the table', !!cairo && cairo.label === 'CAIRO' && Math.abs(cairo.latitude - 30.04) < 0.2);
check('unknown city is null', cities.get('Mars/Olympus') === null);

/* The prayer city has to actually move the times. */
const day = new Date(2026, 11, 7);
const opts = { method: 'egyptian', madhab: 'shafi' };
const cairoTimes = prayer.times(day, cairo.latitude, cairo.longitude, opts).times;
const dubai = cities.get('Asia/Dubai');
check('Dubai is in the table', !!dubai);
const dubaiTimes = prayer.times(day, dubai.latitude, dubai.longitude, opts).times;
check('a different city gives different times',
  cairoTimes.maghrib.getTime() !== dubaiTimes.maghrib.getTime());

/* ---- every setting has a control, or is listed as internal ---- */
const html = fs.readFileSync(path.join(__dirname, '..', 'settings', 'index.html'), 'utf8');
const covered = new Set();
const attr = /data-path="([^"]+)"/g;
let m;
while ((m = attr.exec(html))) covered.add(m[1]);

/* Controls that are not a plain data-path. */
['scene', 'widgets.enabled', 'widgets.layout', 'location', 'desktopPicture.on'].forEach((p) => covered.add(p));
/* The scene-text fields carry their setting in data-text rather than data-path. */
const textField = /data-text="([^"]+)"/g;
while ((m = textField.exec(html))) covered.add('sceneOptions.text.' + m[1]);

/* Settings that are real but deliberately not a control, with the reason. */
const INTERNAL = {
  'sceneOptions.fallbackNight': 'used only when there is no location at all',
  'desktopPicture.saved': 'the picture that was there before, restored on switch off',
  'desktopPicture.chosen': 'migration marker for the default',
  'weather.provider': 'only open-meteo is implemented',
  'widgets.options.clock': 'empty options bag, no options yet',
  'widgets.options.cpu': 'empty options bag, no options yet',
  'widgets.options.ram': 'empty options bag, no options yet',
  'widgets.options.disk': 'empty options bag, no options yet',
  'weather.enabled': 'follows the weather widget: no separate switch to get out of step'
};

function leaves(obj, prefix, out) {
  for (const key of Object.keys(obj)) {
    const value = obj[key];
    const p = prefix ? prefix + '.' + key : key;
    if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length) leaves(value, p, out);
    else out.push(p);
  }
  return out;
}

const all = leaves(D, '', []);
const coveredPrefixes = ['widgets.enabled', 'widgets.layout', 'location', 'desktopPicture.on', 'scene'];
const missing = all.filter((p) => {
  if (covered.has(p)) return false;
  if (INTERNAL[p]) return false;
  return !coveredPrefixes.some((c) => p === c || p.indexOf(c + '.') === 0);
});
check('every setting has a control', missing.length === 0, missing.join(', '));

/* And the other way: no control points at a setting that does not exist. */
const dangling = [...covered].filter((p) => {
  const head = p.split('.')[0];
  return !(head in D);
});
check('no control points at a missing setting', dangling.length === 0, dangling.join(', '));

/* ---- the words printed on the art ---- */
const text = require('../src/shared/scene-text');
check('shipped sail text', text.resolve({}).sail === 'EYB TECH');
check('shipped ship text', text.resolve({}).ship === 'EYBTECH.COM');
check('missing values fall back to the shipped words',
  text.resolve({ sail: null, ship: undefined }).ship === 'EYBTECH.COM');
check('non-Latin is dropped, not drawn', text.clean('EYB TECH \u2605 \u0645\u0631\u062d\u0628\u0627 123', 17) === 'EYB TECH 123');
check('lowercase is raised', text.ship('eybtech.com') === 'EYBTECH.COM');
check('the sail is cut to what the cloth holds', text.sail('A'.repeat(40)).length === text.LIMITS.sail);
check('the hull is cut to what the line holds', text.ship('A'.repeat(40)).length === text.LIMITS.ship);
check('two words split on the space', text.sailLines('EYB TECH').join('|') === 'EYB|TECH');
check('one long word splits down the middle', text.sailLines('EYBTECH').join('|') === 'EYBT|ECH');
check('a short word stays one line', text.sailLines('EYB').length === 1);
check('no text is no lines', text.sailLines('').length === 0);
check('only the glyphs the font has survive', text.clean('A@#$%^B', 17) === 'AB');
const micro = require('../src/shared/microfont');
check('the preview font is the same size', micro.width('EYB') === 11 && micro.width('') === 0);
check('fit never returns more than the surface holds', micro.width(micro.fit('EYBTECH.COM', 17)) <= 17, micro.fit('EYBTECH.COM', 17));
check('four characters fit the sail surface', micro.width('EYBT') <= 17 && micro.width('EYBTX') > 17);
check('fifteen characters fit the hull line with a margin', micro.width('A'.repeat(15)) <= 69 && micro.width('A'.repeat(18)) > 69);
check('the sanitiser keeps the scene text', (function () {
  const clean = settings.sanitize({ sceneOptions: { text: { sail: 'HELLO', ship: 'SHIP' } } });
  return clean.sceneOptions && clean.sceneOptions.text.sail === 'HELLO' && clean.sceneOptions.text.ship === 'SHIP';
})());
check('the sanitiser keeps the interactive switch', (function () {
  const clean = settings.sanitize({ sceneOptions: { interactive: true } });
  return clean.sceneOptions && clean.sceneOptions.interactive === true;
})());
check('the defaults carry the interactive switch', D.sceneOptions.interactive === false);

/* ---- the company site in the footer ---- */
check('the footer carries the company site', /data-action="website"/.test(html));
const links = require('../src/shared/links');
check('the site address is one constant', /^https:\/\/[a-z0-9.-]+$/i.test(links.WEBSITE), links.WEBSITE);

/* The hull line is the company site, so it is read from that one constant
   instead of being typed a second time. */
const site = links.WEBSITE.replace(/^https?:\/\//i, '').toUpperCase();
check('the hull prints the company site', text.resolve({}).ship === site, text.resolve({}).ship);
check('the sail keeps its two words', text.resolve({}).sail === 'EYB TECH');

/* The art agent's reference stills belong in the repo, not in his download. */
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const workflow = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'build-mac.yml'), 'utf8');
const previews = ['aswan-day-1512x982.png', 'aswan-sunset-1512x982.png', 'aswan-night-1512x982.png'];
const ignoreOf = (src) => (src.match(/--ignore='([^']+)'/) || [])[1];
const macIgnore = ignoreOf(pkg.scripts['package:mac']);
check('the packager drops the reference stills',
  !!macIgnore && previews.every((f) => new RegExp(macIgnore).test('/scenes/aswan/' + f)
    && new RegExp(macIgnore).test('scenes/aswan/' + f)), macIgnore || 'none');
check('the windows package drops them too', ignoreOf(pkg.scripts['package:win']) === macIgnore);
check('the release build drops them too', ignoreOf(workflow) === macIgnore);
check('the reference stills stay in the repo',
  previews.every((f) => fs.existsSync(path.join(__dirname, '..', 'scenes', 'aswan', f))));
const appMain = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'app.js'), 'utf8');
check('the site opens through the main process',
  /eyb:open-website/.test(appMain) && /links\.WEBSITE/.test(appMain));

if (fails.length) {
  console.error('test-settings: ' + fails.length + ' failed');
  for (const f of fails) console.error('  FAIL ' + f);
  process.exit(1);
}
console.log('test-settings: ' + pass + ' checks passed');
