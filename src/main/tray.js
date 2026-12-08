'use strict';

const { Tray, Menu, nativeImage, shell, app } = require('electron');
const path = require('path');
const platform = require('../platform');
const settings = require('./settings');
const clock = require('../shared/clock');
const scenes = require('./scenes');
const catalog = require('../../widgets/catalog.json');
const updater = require('./updater');
const desktopPicture = require('./desktop-picture');
const ui = require('./ui-state');

let tray = null;
let trayEmpty = false;
let titleTimer = null;

/* With no icon to draw, the item is a text title, and a clock is the most useful
   thing a text title can be. It follows the same 24h/12h setting as the widgets. */
function titleText() {
  const cfg = settings.get();
  return clock.format(new Date(), (cfg.clock && cfg.clock.format) || '24h');
}

function startTitleClock() {
  if (titleTimer) return;
  titleTimer = setInterval(() => {
    if (!tray || !trayEmpty) return;
    try { tray.setTitle(titleText()); } catch (e) { /* tray gone */ }
  }, 20000);
  if (titleTimer.unref) titleTimer.unref();
}

function loginItemOn() {
  try { return !!app.getLoginItemSettings().openAtLogin; } catch (e) { return false; }
}

function setLoginItem(on) {
  try {
    app.setLoginItemSettings({ openAtLogin: !!on });
    return !!app.getLoginItemSettings().openAtLogin;
  } catch (e) { return false; }
}

function build(onChange) {
  const cfg = settings.get();
  const sceneList = scenes.list();

  const sceneItems = sceneList.map((s) => ({
    label: s.name + (s.author ? '  ·  ' + s.author : ''),
    type: 'radio',
    checked: cfg.scene === s.id,
    click: () => {
      settings.set({ scene: s.id });
      onChange('scene');
    }
  }));

  const widgetItems = catalog.widgets.map((w) => ({
    label: w.name,
    type: 'checkbox',
    checked: (cfg.widgets.enabled || []).indexOf(w.id) !== -1,
    click: (item) => {
      settings.toggleWidget(w.id, item.checked);
      onChange('widgets');
    }
  }));

  const up = updater.status();
  const updateItems = [];
  if (up.status === 'available') {
    updateItems.push({ label: 'Download ' + up.latest, click: () => { updater.download().catch(() => {}); } });
  } else if (up.status === 'downloading') {
    updateItems.push({ label: 'Downloading ' + Math.round((up.progress || 0) * 100) + '%', enabled: false });
  } else if (up.status === 'downloaded') {
    updateItems.push({ label: 'Downloaded - open the Downloads folder', click: () => shell.showItemInFolder(up.file) });
  } else if (up.status === 'current') {
    updateItems.push({ label: 'Up to date', enabled: false });
  } else if (up.status === 'error') {
    updateItems.push({ label: 'Check failed: ' + up.error, enabled: false });
  }
  updateItems.push({ type: 'separator' });
  updateItems.push({ label: 'Check for updates now', click: () => { updater.check(false); } });
  updateItems.push({ label: 'Release notes', click: () => shell.openExternal(up.releaseUrl) });

  const template = [
    { label: 'Settings…', click: () => onChange('settings') },
    { type: 'separator' },
    { label: 'EYB Desktop ' + app.getVersion(), enabled: false },
    { label: up.status === 'available' ? 'Update available: ' + up.latest : 'Updates', submenu: updateItems },
    { type: 'separator' },
    { label: 'Scene', submenu: sceneItems.length ? sceneItems : [{ label: 'No scenes found', enabled: false }] },
    { label: 'Widgets', submenu: widgetItems },
    { label: 'Interactive scene (people react to the mouse)', type: 'checkbox', checked: !!(cfg.sceneOptions && cfg.sceneOptions.interactive), click: (item) => { settings.set({ sceneOptions: { interactive: !!item.checked } }); onChange('interactive'); } },
    { label: 'Edit widget layout', type: 'checkbox', checked: !!ui.layoutMode, click: (item) => onChange(item.checked ? 'layout-on' : 'layout-off') },
    { label: 'Reset widget layout', click: () => onChange('layout-reset') },
    ...(desktopPicture.supported() ? [{ label: 'Use scene as desktop picture', type: 'checkbox', checked: !!(cfg.desktopPicture && cfg.desktopPicture.on), click: (item) => onChange(item.checked ? 'desktop-picture-on' : 'desktop-picture-off') }] : []),
    { type: 'separator' },
    { label: 'Reload', click: () => onChange('reload') },
    { label: 'Open scenes folder', click: () => shell.openPath(scenes.dir()) },
    { label: 'Open widgets folder', click: () => shell.openPath(path.join(app.getAppPath(), 'widgets')) },
    { label: 'Open settings file', click: () => shell.openPath(settings.filePath()) },
    { type: 'separator' },
    { label: 'Launch at login', type: 'checkbox', checked: loginItemOn(), click: (item) => { setLoginItem(item.checked); onChange('login'); } },
    { type: 'separator' },
    { label: 'Quit EYB Desktop', click: () => app.quit() }
  ];

  const iconPath = platform.trayIcon(app.getAppPath());
  const img = platform.prepareTrayImage(nativeImage, iconPath);

  if (!tray) {
    trayEmpty = img.isEmpty();
    tray = new Tray(trayEmpty ? nativeImage.createEmpty() : img);
    tray.setToolTip('EYB Desktop');
    /* If the image could not be loaded, the item still has to be findable and
       clickable: a text title is better than an invisible status item. */
    if (trayEmpty) { tray.setTitle(titleText()); startTitleClock(); }
    tray.setIgnoreDoubleClickEvents(true);
    tray.__eybEmpty = trayEmpty;
  }
  tray.setContextMenu(Menu.buildFromTemplate(template));
  return tray;
}

module.exports = { build, current: () => tray, loginItemOn, setLoginItem };
