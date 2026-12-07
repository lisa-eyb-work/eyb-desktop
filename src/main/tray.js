'use strict';

const { Tray, Menu, nativeImage, shell, app } = require('electron');
const path = require('path');
const platform = require('../platform');
const settings = require('./settings');
const scenes = require('./scenes');
const catalog = require('../../widgets/catalog.json');

let tray = null;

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

  const template = [
    { label: 'EYB Desktop ' + app.getVersion(), enabled: false },
    { type: 'separator' },
    { label: 'Scene', submenu: sceneItems.length ? sceneItems : [{ label: 'No scenes found', enabled: false }] },
    { label: 'Widgets', submenu: widgetItems },
    { type: 'separator' },
    { label: 'Reload', click: () => onChange('reload') },
    { label: 'Open scenes folder', click: () => shell.openPath(scenes.dir()) },
    { label: 'Open widgets folder', click: () => shell.openPath(path.join(app.getAppPath(), 'widgets')) },
    { label: 'Open settings file', click: () => shell.openPath(settings.filePath()) },
    { type: 'separator' },
    { label: 'Quit EYB Desktop', click: () => app.quit() }
  ];

  const iconPath = platform.trayIcon(app.getAppPath());
  const img = platform.prepareTrayImage(nativeImage, iconPath);

  if (!tray) {
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    if (img.isEmpty()) tray.setTitle('EYB');
    tray.setToolTip('EYB Desktop');
  }
  tray.setContextMenu(Menu.buildFromTemplate(template));
  return tray;
}

module.exports = { build };
