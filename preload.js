const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('eyb', {
  stats: () => ipcRenderer.invoke('eyb:stats'),
  onStats: (cb) => ipcRenderer.on('eyb:stats-push', (_e, d) => cb(d))
});
