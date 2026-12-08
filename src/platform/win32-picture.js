'use strict';

/* The desktop picture on Windows.

   macOS has System Events, which is why desktop-picture.js used to shell out to
   osascript. Windows has one call for it: SystemParametersInfoW with
   SPI_SETDESKWALLPAPER. The 1.4.2 Windows build still went through the macOS path,
   so the first launch put up "could not change the desktop picture / spawn
   /usr/bin/osascript ENOENT" and nothing else happened.

   user32.dll is reached with koffi, the same dependency the desktop placement
   already uses, so nothing has to be compiled at install time. If koffi or user32
   cannot be loaded, the same call goes through PowerShell and Add-Type, which
   needs nothing installed on a normal Windows machine. Both paths are best-effort:
   a failure comes back as a rejected promise with a message worth showing, never as
   a crash, and never as a macOS command on Windows. */

const { execFile } = require('child_process');

const MAX_PATH = 260;
const SPI_GETDESKWALLPAPER = 0x0073;
const SPI_SETDESKWALLPAPER = 0x0014;
const SPIF_UPDATEINIFILE = 0x01;
const SPIF_SENDCHANGE = 0x02;
const PS_FLAGS = SPIF_UPDATEINIFILE | SPIF_SENDCHANGE;

let api = null;
let loadError = null;
/* The PowerShell fallback is real, so a self-test that wants to see what a refused
   user32 call does must be able to switch it off: otherwise the test would set the
   machine's actual wallpaper. On by default, off only for the test seam. */
let allowShell = true;

function load() {
  if (api || loadError) return api;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    api = {
      SystemParametersInfoW: user32.func('int SystemParametersInfoW(uint32 uiAction, uint32 uiParam, void *pvParam, uint32 fWinIni)')
    };
  } catch (e) {
    loadError = (e && e.message) || String(e);
    api = null;
  }
  return api;
}

/* UTF-16LE with the terminating NUL: what a Windows wide-string argument expects. */
function widePath(file) {
  return Buffer.from(String(file) + '\u0000', 'utf16le');
}

/* A wallpaper path comes back as a wide string in a fixed buffer. */
function readWide(buffer) {
  let end = buffer.length;
  for (let i = 0; i + 1 < buffer.length; i += 2) {
    if (buffer[i] === 0 && buffer[i + 1] === 0) { end = i; break; }
  }
  return buffer.toString('utf16le', 0, end);
}

/* PowerShell takes the path inside a single-quoted string, where the only escape
   is a doubled quote. */
function psQuote(file) {
  return "'" + String(file).replace(/'/g, "''") + "'";
}

function psSet(file) {
  const script = [
    "$ErrorActionPreference='Stop'",
    'Add-Type -TypeDefinition ' +
      "'using System.Runtime.InteropServices; public static class EYBWallpaper {" +
      " [DllImport(\"user32.dll\", CharSet=CharSet.Unicode, SetLastError=true)]" +
      ' public static extern int SystemParametersInfoW(int uAction, int uParam, string lpvParam, int fuWinIni);' +
      " }'",
    'if ([EYBWallpaper]::SystemParametersInfoW(' + SPI_SETDESKWALLPAPER + ', 0, ' + psQuote(file) + ', ' + PS_FLAGS + ') -eq 0) { exit 1 }'
  ].join('; ');
  return runPowerShell(script);
}

function psGet() {
  const script = [
    "$ErrorActionPreference='Stop'",
    "$v = (Get-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name 'WallPaper' -ErrorAction SilentlyContinue).WallPaper",
    'if ($null -eq $v) { exit 0 }',
    '[Console]::Out.Write($v)'
  ].join('; ');
  return runPowerShell(script);
}

function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    const exe = process.env.SystemRoot ? require('path').join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe') : 'powershell.exe';
    execFile(exe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout: 20000, windowsHide: true }, (err, stdout, stderr) => {
        if (err) {
          const msg = String(stderr || err.message || '').trim();
          reject(new Error(msg || 'powershell failed'));
          return;
        }
        resolve(String(stdout || '').trim());
      });
  });
}

async function setPicture(file) {
  const a = load();
  if (a) {
    try {
      const ok = a.SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, widePath(file), PS_FLAGS);
      if (ok) return { file, via: 'user32' };
      throw new Error('SystemParametersInfoW returned 0 for ' + file);
    } catch (e) {
      /* Fall through to PowerShell: a 0 from user32 and a broken koffi both land
         here, and PowerShell either works or gives a message worth showing. */
      if (!allowShell) {
        throw new Error('Windows would not take the picture: ' + ((e && e.message) || e));
      }
      try {
        await psSet(file);
        return { file, via: 'powershell' };
      } catch (e2) {
        throw new Error('Windows would not take the picture: ' + ((e && e.message) || e) + ' / ' + ((e2 && e2.message) || e2));
      }
    }
  }
  if (!allowShell) throw new Error('Windows would not take the picture: user32 could not be loaded (' + (loadError || 'unknown') + ')');
  await psSet(file);
  return { file, via: 'powershell' };
}

async function currentPicture() {
  const a = load();
  if (a) {
    try {
      const buffer = Buffer.alloc(MAX_PATH * 2 + 2);
      if (a.SystemParametersInfoW(SPI_GETDESKWALLPAPER, MAX_PATH, buffer, 0)) {
        const p = readWide(buffer);
        if (p) return p;
      }
    } catch (e) { /* the registry below is the fallback */ }
  }
  if (!allowShell) return '';
  return psGet();
}

module.exports = {
  supported: true,
  set: setPicture,
  current: currentPicture,
  /* Test seam: the CI runner is Linux, so the argument shapes are checked against
     a stub user32 rather than the real one. `{ shell: false }` keeps a test from
     touching the machine's real wallpaper through the PowerShell fallback. */
  _useApi(a, opts) {
    api = a;
    if (a) loadError = null;
    allowShell = !(opts && opts.shell === false);
  },
  _widePath: widePath,
  _readWide: readWide,
  _psQuote: psQuote,
  _loadError() { return loadError; },
  constants: { SPI_GETDESKWALLPAPER, SPI_SETDESKWALLPAPER, SPIF_UPDATEINIFILE, SPIF_SENDCHANGE, PS_FLAGS, MAX_PATH }
};
