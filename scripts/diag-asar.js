'use strict';

/* Proves the menu bar icon can be read from inside a packaged app.
     npx electron scripts/diag-asar.js <path to app.asar>
   The app ships in an asar archive; nativeImage.createFromPath cannot open a path
   inside one, which is why the status item came out empty. fs can, because
   Electron patches it. This prints both results and creates a real Tray from the
   fs-read buffer, so the answer is measured rather than assumed. */

const { app, Tray, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const asarPath = process.argv[2];

app.dock.hide();
app.whenReady().then(async () => {
  const file = path.join(asarPath, 'assets', 'trayTemplate.png');
  const out = { asarPath, file, exists: false };

  let fromFs = null;
  try {
    const buffer = fs.readFileSync(file);
    out.exists = true;
    out.fsBytes = buffer.length;
    fromFs = nativeImage.createEmpty();
    fromFs.addRepresentation({ scaleFactor: 1, width: 18, height: 18, buffer });
  } catch (e) {
    out.fsError = String(e.message);
  }
  out.fsImageEmpty = fromFs ? fromFs.isEmpty() : null;

  try {
    out.pathImageEmpty = nativeImage.createFromPath(file).isEmpty();
  } catch (e) {
    out.pathImageEmpty = 'threw: ' + String(e.message);
  }

  if (fromFs && !fromFs.isEmpty()) {
    fromFs.setTemplateImage(true);
    const tray = new Tray(fromFs);
    tray.setToolTip('EYB asar diag');
    await new Promise((r) => setTimeout(r, 1200));
    out.trayBounds = tray.getBounds();
    out.trayDestroyed = tray.isDestroyed();
    tray.destroy();
  }
  console.log('ASAR_JSON ' + JSON.stringify(out));
  app.exit(0);
}).catch((e) => { console.log('ASAR_JSON ' + JSON.stringify({ error: String(e && e.stack || e) })); app.exit(1); });
