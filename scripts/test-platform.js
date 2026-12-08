#!/usr/bin/env node
/* Platform-layer self-test: the parts of the desktop-picture path that can be
   checked without a Windows machine.

   1.4.2 shipped a Windows build whose wallpaper call was /usr/bin/osascript, so
   every launch on Windows showed "could not change the desktop picture". These
   checks hold the fix in place: the dispatcher never names a command, the Windows
   backend calls SystemParametersInfoW with the right arguments (against a stub
   user32), and nothing offers the feature where it cannot work.

   Run with `node scripts/test-platform.js` (also part of `npm run check`). */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let failures = 0;
function ok(name, condition, detail) {
  if (condition) {
    console.log('  ok   ' + name);
  } else {
    failures++;
    console.log('  FAIL ' + name + (detail ? '  (' + detail + ')' : ''));
  }
}
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

(async () => {
  console.log('desktop picture: the dispatcher');

  const dispatcher = require('../src/main/desktop-picture');
  const onMac = process.platform === 'darwin';
  const source = read('src/main/desktop-picture.js');
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok('the dispatcher names no shell command', !/osascript|powershell|execFile|child_process/.test(code));
  ok('it asks the platform layer instead', /require\('\.\.\/platform'\)/.test(code));
  ok('it reports whether this platform can set a picture', typeof dispatcher.supported() === 'boolean');
  /* Both desktop targets have a way to do it: System Events on macOS, user32 on
     Windows. Everything else has to say no. */
  const expected = process.platform === 'darwin' || process.platform === 'win32';
  ok('this platform answers honestly', dispatcher.supported() === expected, 'supported=' + dispatcher.supported() + ' on ' + process.platform);
  if (!dispatcher.supported()) {
    let msg = '';
    try { await dispatcher.setPicture('/tmp/x.png'); } catch (e) { msg = e.message; }
    ok('an unsupported platform refuses with a reason, not a spawn error',
      !!msg && !/osascript|ENOENT|spawn/i.test(msg), msg);
    ok('the reason names the platform', /Linux|Windows|macOS/.test(dispatcher.reason()), dispatcher.reason());
  }

  console.log('desktop picture: the Windows backend');

  const pic = require('../src/platform/win32-picture');
  const C = pic.constants;
  ok('SPI_SETDESKWALLPAPER is 0x0014', C.SPI_SETDESKWALLPAPER === 0x0014);
  ok('SPI_GETDESKWALLPAPER is 0x0073', C.SPI_GETDESKWALLPAPER === 0x0073);
  ok('both SPIF flags are set (update the profile and broadcast the change)', C.PS_FLAGS === 3);

  const wide = pic._widePath('C:\\Users\\Ahmed\\scene-frame.png');
  ok('a path goes out as UTF-16LE', wide.length === ('C:\\Users\\Ahmed\\scene-frame.png'.length + 1) * 2);
  ok('and is NUL terminated', wide[wide.length - 1] === 0 && wide[wide.length - 2] === 0);
  ok('it round-trips through the wide reader', pic._readWide(wide) === 'C:\\Users\\Ahmed\\scene-frame.png');

  const setCalls = [];
  pic._useApi({
    SystemParametersInfoW(a, b, c, d) { setCalls.push([a, b, c, d]); return 1; }
  });
  const setResult = await pic.set('C:\\Users\\Ahmed\\scene-frame.png');
  ok('set() makes one SystemParametersInfoW call', setCalls.length === 1, String(setCalls.length));
  const call = setCalls[0] || [];
  ok('it uses SPI_SETDESKWALLPAPER', call[0] === 0x0014);
  ok('uiParam is 0 for a set', call[1] === 0);
  ok('it passes the path as a wide buffer', Buffer.isBuffer(call[2]) && pic._readWide(call[2]) === 'C:\\Users\\Ahmed\\scene-frame.png');
  ok('it passes SPIF_UPDATEINIFILE | SPIF_SENDCHANGE', call[3] === 3);
  ok('it reports which path was used', setResult && setResult.via === 'user32', JSON.stringify(setResult));

  const getCalls = [];
  pic._useApi({
    SystemParametersInfoW(a, b, c, d) {
      getCalls.push([a, b, d]);
      if (a === 0x0073) c.write('C:\\old-wallpaper.png\u0000', 'utf16le');
      return 1;
    }
  });
  const current = await pic.current();
  ok('current() uses SPI_GETDESKWALLPAPER', getCalls.length === 1 && getCalls[0][0] === 0x0073);
  ok('it asks for MAX_PATH characters', getCalls[0] && getCalls[0][1] === 260, String(getCalls[0] && getCalls[0][1]));
  ok('it reads the previous wallpaper back', current === 'C:\\old-wallpaper.png', current);

  /* user32 refusing must not read as success, and the test must not fall through to
     PowerShell and set the machine's real wallpaper to a path that does not exist
     (it did, on the first Windows run of this file). */
  pic._useApi({ SystemParametersInfoW() { return 0; } }, { shell: false });
  let refused = '';
  try { await pic.set('C:\\Users\\Ahmed\\scene-frame.png'); } catch (e) { refused = e.message; }
  ok('a refused user32 call never reads as success', /would not take the picture/i.test(refused), refused);
  ok('and the refusal is the Windows message, not a spawn error', !/ENOENT|osascript/.test(refused), refused);
  pic._useApi(null);

  /* The fallback itself is only exercised on a real Windows machine (the CI probe
     does that, and restores the wallpaper afterwards). Here it is a source check:
     running it would change the wallpaper of whoever ran the self-test, which is
     exactly what the first Windows run of this file did. */
  const winSource = read('src/platform/win32-picture.js');
  ok('the PowerShell fallback reports itself, never user32',
    /via: 'powershell'/.test(winSource) && /via: 'user32'/.test(winSource));
  ok('a test can switch the fallback off', /allowShell/.test(winSource) && /shell === false/.test(winSource));
  pic._useApi(null);

  ok('a PowerShell path is single-quoted with the quote doubled',
    pic._psQuote("C:\\it's\\a.png") === "'C:\\it''s\\a.png'", pic._psQuote("C:\\it's\\a.png"));

  console.log('desktop picture: the rest of the app');

  const app = read('src/main/app.js');
  ok('the picture path asks supported() before it runs', /desktopPicture\.supported\(\)/.test(app));
  ok('the launch rebuild only sets a picture where it can', /cfg\.desktopPicture\.on && desktopPicture\.supported\(\)/.test(app));
  ok('the macOS Automation hint is macOS-only', /process\.platform === 'darwin' && \/-1743/.test(app));
  ok('Windows failures get a Windows sentence', /Windows would not take the picture/.test(app));
  ok('the System Settings panes are refused off macOS', /if \(process\.platform !== 'darwin'\) return false;/.test(app));

  const tray = read('src/main/tray.js');
  ok('the tray only offers the switch where it works', /desktopPicture\.supported\(\) \?/.test(tray));

  const darwin = read('src/platform/darwin.js');
  ok('macOS still goes through System Events', /System Events/.test(darwin) && /osascript/.test(darwin));
  ok('the macOS backend advertises support', /desktopPicture: \{\s*supported: true/.test(darwin));

  const win = read('src/platform/win32.js');
  ok('Windows uses the Windows backend', /require\('\.\/win32-picture'\)/.test(win) && /desktopPicture: picture/.test(win));
  ok('the Windows tray icon is the colour .ico', /tray-win\.ico/.test(win));
  ok('the Windows tray image is read with fs, which works inside an asar', /readFileSync\(iconPath\)/.test(win));

  const linux = read('src/platform/linux.js');
  ok('Linux says it cannot, with a reason', /supported: false/.test(linux) && /reason:/.test(linux));

  console.log('desktop picture: the icon file');
  const ico = path.join(ROOT, 'assets', 'tray-win.ico');
  ok('assets/tray-win.ico exists', fs.existsSync(ico));
  if (fs.existsSync(ico)) {
    const buf = fs.readFileSync(ico);
    const count = buf.readUInt16LE(4);
    ok('it is an .ico with 5 sizes', buf.readUInt16LE(0) === 0 && buf.readUInt16LE(2) === 1 && count === 5, 'count=' + count);
    const first = 6 + 16 * (count - 1);
    const size = buf.readUInt32LE(first + 8);
    const off = buf.readUInt32LE(first + 12);
    ok('its largest image is a PNG', size > 0 && off + size <= buf.length && buf.slice(off, off + 4).toString('hex') === '89504e47');
  }

  console.log('settings window');
  const html = read('settings/index.html');
  const page = read('settings/settings.js');
  ok('the menu bar row is marked macOS-only', /data-macos-only/.test(html));
  ok('the desktop picture note has a per-platform slot', /data-platform-note/.test(html));
  ok('the window hides the macOS rows elsewhere', /plat !== 'darwin'/.test(page) && /data-macos-only/.test(page));
  ok('and says what happens to the old wallpaper on Windows', /keeps your old wallpaper/.test(page));

  console.log('');
  if (failures) {
    console.log(failures + ' check(s) failed');
    process.exit(1);
  }
  console.log('all platform checks passed');
})();
