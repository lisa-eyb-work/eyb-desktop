const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, shell } = require('electron');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

let sceneWindows = [];
let widgetWindow = null;
let tray = null;
let timer = null;
let prevCpu = null;

const RES = path.join(__dirname, 'assets');

function cpuTimes() {
  let idle = 0, total = 0;
  for (const c of os.cpus()) {
    for (const t of Object.values(c.times)) total += t;
    idle += c.times.idle;
  }
  return { idle, total };
}

function diskUsage() {
  return new Promise((resolve) => {
    execFile('df', ['-k', '/'], (err, stdout) => {
      if (err || !stdout) return resolve({ used: 0, total: 0 });
      const line = stdout.trim().split('\n').pop().split(/\s+/);
      const total = parseInt(line[1], 10) * 1024;
      const used = parseInt(line[2], 10) * 1024;
      resolve({ used, total });
    });
  });
}

async function stats() {
  const cur = cpuTimes();
  let cpu = 0;
  if (prevCpu) {
    const idleDelta = cur.idle - prevCpu.idle;
    const totalDelta = cur.total - prevCpu.total;
    if (totalDelta > 0) cpu = Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100)));
  }
  prevCpu = cur;
  const d = await diskUsage();
  return {
    cpu,
    cores: os.cpus().length,
    memUsed: os.totalmem() - os.freemem(),
    memTotal: os.totalmem(),
    diskUsed: d.used,
    diskTotal: d.total,
    time: Date.now()
  };
}

function desktopWindow(display, file, transparent) {
  const { x, y, width, height } = display.bounds;
  const win = new BrowserWindow({
    x, y, width, height,
    type: 'desktop',
    frame: false,
    transparent: !!transparent,
    backgroundColor: transparent ? '#00000000' : '#0b0a1f',
    hasShadow: false,
    focusable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.setIgnoreMouseEvents(true, { forward: false });
  win.loadFile(file);
  win.once('ready-to-show', () => { win.showInactive(); });
  win.on('closed', () => {});
  return win;
}

function buildAll() {
  for (const w of sceneWindows) { try { w.destroy(); } catch (e) {} }
  sceneWindows = [];
  const displays = screen.getAllDisplays();
  for (const d of displays) {
    sceneWindows.push(desktopWindow(d, path.join(__dirname, 'scene', 'index.html'), false));
  }
  if (!widgetWindow || widgetWindow.isDestroyed()) {
    widgetWindow = desktopWindow(screen.getPrimaryDisplay(), path.join(__dirname, 'widgets', 'widgets.html'), true);
  }
}

function pushStats() {
  stats().then((s) => {
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      widgetWindow.webContents.send('eyb:stats-push', s);
    }
  }).catch(() => {});
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {});
  app.whenReady().then(() => {
    if (app.dock) app.dock.hide();
    ipcMain.handle('eyb:stats', () => stats());
    buildAll();
    pushStats();
    timer = setInterval(pushStats, 2000);

    screen.on('display-added', buildAll);
    screen.on('display-removed', buildAll);
    screen.on('display-metrics-changed', buildAll);

    const iconPath = path.join(__dirname, 'assets', 'trayTemplate.png');
    let img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) { img = img.resize({ width: 18, height: 18 }); img.setTemplateImage(true); }
    tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    if (img.isEmpty()) tray.setTitle('EYB');
    tray.setToolTip('EYB Desktop');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'EYB Desktop', enabled: false },
      { type: 'separator' },
      { label: 'Reload', click: () => { buildAll(); pushStats(); } },
      { label: 'Open app folder', click: () => shell.showItemInFolder(__filename) },
      { type: 'separator' },
      { label: 'Quit EYB Desktop', click: () => app.quit() }
    ]));

    app.on('activate', () => { if (sceneWindows.length === 0) buildAll(); });
  });

  app.on('window-all-closed', (e) => { e.preventDefault && e.preventDefault(); });
}
