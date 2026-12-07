'use strict';

const { app, shell, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const https = require('https');

/* Update check, deliberately small and dependency-free.

   There is no auto-update library here (no electron-updater, no Squirrel). The
   app asks GitHub for the latest release of this repository, compares that tag
   with its own version, and when the tag is newer it says so and downloads the
   release asset for you. Installing stays a Finder action: quit, unzip, replace.
   That is a deliberate choice - it keeps the app one file of plain code, and it
   does not need a signed build or an Apple Developer account. */

const OWNER = 'lisa-eyb-work';
const REPO = 'eyb-desktop';
const API = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/releases/latest';
const RELEASES_PAGE = 'https://github.com/' + OWNER + '/' + REPO + '/releases/latest';

const state = {
  status: 'idle',        /* idle | checking | current | available | downloading | downloaded | error */
  current: null,
  latest: null,
  releaseUrl: RELEASES_PAGE,
  asset: null,
  error: null,
  progress: 0,
  file: null,
  checkedAt: 0,
  notifiedFor: null
};

let onchange = () => {};
let timer = null;

function set(patch) {
  Object.assign(state, patch);
  try { onchange(state); } catch (e) { /* tray rebuild failed; not fatal */ }
}

/* "1.10.0" is newer than "1.9.0", which a string compare gets wrong. */
function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x - y;
  }
  return 0;
}

function getJSON(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'user-agent': 'EYB-Desktop/' + app.getVersion(),
        accept: 'application/vnd.github+json'
      },
      timeout: 10000
    }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error('HTTP ' + res.statusCode));
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { body += d; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

async function check(quiet) {
  set({ status: 'checking', error: null });
  try {
    const release = await getJSON(API);
    const tag = release.tag_name || release.name || '';
    const asset = (release.assets || []).find((a) => /mac.*\.zip$/i.test(a.name)) || (release.assets || [])[0] || null;
    const newer = compareVersions(tag, app.getVersion()) > 0;
    set({
      current: app.getVersion(),
      latest: tag,
      releaseUrl: release.html_url || RELEASES_PAGE,
      asset: asset ? { name: asset.name, size: asset.size, url: asset.browser_download_url } : null,
      checkedAt: Date.now(),
      status: newer ? 'available' : 'current'
    });

    if (newer && !quiet && state.notifiedFor !== tag && Notification.isSupported()) {
      state.notifiedFor = tag;
      new Notification({
        title: 'EYB Desktop ' + tag + ' is available',
        body: 'You are on ' + app.getVersion() + '. Open the menu bar icon to download it.'
      }).show();
    }
    return state;
  } catch (e) {
    set({ status: 'error', error: e.message, checkedAt: Date.now() });
    return state;
  }
}

/* Stream the release asset to ~/Downloads. Resumable isn't worth it for 100 MB
   over a home connection; what matters is that a partial file never looks done. */
function download() {
  return new Promise((resolve, reject) => {
    if (!state.asset || !state.asset.url) { reject(new Error('nothing to download')); return; }
    const dir = app.getPath('downloads');
    const target = path.join(dir, state.asset.name);
    const temp = target + '.part';

    set({ status: 'downloading', progress: 0, error: null });

    const req = https.get(state.asset.url, {
      headers: { 'user-agent': 'EYB-Desktop/' + app.getVersion(), accept: 'application/octet-stream' },
      timeout: 30000
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        https.get(res.headers.location, { headers: { 'user-agent': 'EYB-Desktop/' + app.getVersion() } }, handle(res));
        return;
      }
      handle(res);
    });

    function handle(res) {
      if (res.statusCode !== 200) {
        res.resume();
        fail(new Error('HTTP ' + res.statusCode));
        return;
      }
      const total = parseInt(res.headers['content-length'] || state.asset.size || '0', 10);
      let got = 0;
      const out = fs.createWriteStream(temp);
      res.on('data', (chunk) => {
        got += chunk.length;
        if (total) set({ progress: Math.min(1, got / total) });
      });
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          if (total && got !== total) { fail(new Error('incomplete download')); return; }
          try {
            fs.renameSync(temp, target);
          } catch (e) { fail(e); return; }
          set({ status: 'downloaded', progress: 1, file: target });
          shell.showItemInFolder(target);
          if (Notification.isSupported()) {
            new Notification({
              title: 'EYB Desktop ' + state.latest + ' downloaded',
              body: 'Quit EYB Desktop, unzip the file and replace the app in Applications.'
            }).show();
          }
          resolve(target);
        });
      });
      out.on('error', fail);
      res.on('error', fail);
    }

    function fail(e) {
      try { fs.unlinkSync(temp); } catch (e2) { /* already gone */ }
      set({ status: 'error', error: e.message });
      reject(e);
    }

    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', fail);
  });
}

function status() { return state; }

function init(opts) {
  onchange = (opts && opts.onChange) || (() => {});
  const hours = (opts && opts.intervalHours) || 24;
  /* First check a few seconds after launch so it never delays the wallpaper. */
  setTimeout(() => { check(true); }, 15000);
  timer = setInterval(() => { check(true); }, Math.max(1, hours) * 3600000);
  if (timer.unref) timer.unref();
}

function stop() { if (timer) clearInterval(timer); }

module.exports = { init, stop, check, download, status, compareVersions, RELEASES_PAGE };
