'use strict';

const { contextBridge, ipcRenderer } = require('electron');

/* The only bridge between the pages and the main process. Scenes get the sun,
   power and timing state; widgets get that plus system stats. Everything is a
   plain object, nothing from Node is exposed. */
contextBridge.exposeInMainWorld('eyb', {
  apiVersion: 1,
  platform: process.platform,

  state: () => ipcRenderer.invoke('eyb:state'),
  onState: (cb) => ipcRenderer.on('eyb:state-push', (_e, data) => cb(data)),

  stats: () => ipcRenderer.invoke('eyb:stats'),
  onStats: (cb) => ipcRenderer.on('eyb:stats-push', (_e, data) => cb(data)),

  config: () => ipcRenderer.invoke('eyb:config'),
  catalog: () => ipcRenderer.invoke('eyb:catalog'),
  setWidget: (id, on) => ipcRenderer.invoke('eyb:set-widget', id, on),
  reload: () => ipcRenderer.invoke('eyb:reload'),
  openScenesFolder: () => ipcRenderer.invoke('eyb:open-scenes'),

  pointerOver: (over) => ipcRenderer.send('eyb:pointer-over', !!over),
  /* The pointer is tracked once, by the layer that sits on top, and pushed to the
     scenes: moving the mouse over the wallpaper must not need the scene window to
     take clicks. */
  pointer: (p) => ipcRenderer.send('eyb:pointer', p),
  onPointer: (cb) => ipcRenderer.on('eyb:pointer-push', (_e, p) => cb(p)),
  saveLayout: (layout) => ipcRenderer.invoke('eyb:save-layout', layout),
  setLayoutMode: (on) => ipcRenderer.invoke('eyb:layout-mode', !!on),
  resetLayout: () => ipcRenderer.invoke('eyb:reset-layout'),
  onLayoutEdit: (cb) => ipcRenderer.on('eyb:layout-edit', (_e, on) => cb(on)),

  updateStatus: () => ipcRenderer.invoke('eyb:update-status'),
  checkForUpdates: () => ipcRenderer.invoke('eyb:update-check'),

  /* Settings window: one generic patch, and the lists the pickers need. */
  patch: (patch) => ipcRenderer.invoke('eyb:patch-settings', patch),
  onConfig: (cb) => ipcRenderer.on('eyb:config-push', (_e, data) => cb(data)),
  cities: () => ipcRenderer.invoke('eyb:cities'),
  prayerMethods: () => ipcRenderer.invoke('eyb:prayer-methods'),
  widgetList: () => ipcRenderer.invoke('eyb:widget-list'),
  scenes: () => ipcRenderer.invoke('eyb:scenes'),
  openSettings: () => ipcRenderer.invoke('eyb:open-settings'),
  links: () => ipcRenderer.invoke('eyb:links'),
  openWebsite: () => ipcRenderer.invoke('eyb:open-website'),
  close: () => ipcRenderer.invoke('eyb:settings-close'),
  resetSettings: () => ipcRenderer.invoke('eyb:reset-settings'),
  loginItem: (on) => ipcRenderer.invoke('eyb:login-item', on),
  openSystem: (pane) => ipcRenderer.invoke('eyb:open-system', pane),
  editLayout: () => ipcRenderer.invoke('eyb:edit-layout'),
  checkNow: () => ipcRenderer.invoke('eyb:update-check')
});
