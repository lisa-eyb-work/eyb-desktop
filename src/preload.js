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
  saveLayout: (layout) => ipcRenderer.invoke('eyb:save-layout', layout),
  setLayoutMode: (on) => ipcRenderer.invoke('eyb:layout-mode', !!on),
  resetLayout: () => ipcRenderer.invoke('eyb:reset-layout'),
  onLayoutEdit: (cb) => ipcRenderer.on('eyb:layout-edit', (_e, on) => cb(on)),

  updateStatus: () => ipcRenderer.invoke('eyb:update-status'),
  checkForUpdates: () => ipcRenderer.invoke('eyb:update-check')
});
