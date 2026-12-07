'use strict';

const os = require('os');
const fs = require('fs');

let prev = null;

function cpuTimes() {
  let idle = 0, total = 0;
  for (const c of os.cpus()) {
    for (const t of Object.values(c.times)) total += t;
    idle += c.times.idle;
  }
  return { idle, total };
}

/* fs.statfs is in Node 18.15+ and works the same on macOS, Windows and Linux, so
   there is no shelling out to `df` any more. */
async function diskUsage() {
  try {
    const s = await fs.promises.statfs('/');
    const total = s.blocks * s.bsize;
    const free = s.bavail * s.bsize;
    return { used: total - free, total };
  } catch (e) {
    return { used: 0, total: 0 };
  }
}

async function read() {
  const cur = cpuTimes();
  let cpu = 0;
  if (prev) {
    const idleDelta = cur.idle - prev.idle;
    const totalDelta = cur.total - prev.total;
    if (totalDelta > 0) cpu = Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100)));
  }
  prev = cur;
  const disk = await diskUsage();
  return {
    cpu,
    cores: os.cpus().length,
    memUsed: os.totalmem() - os.freemem(),
    memTotal: os.totalmem(),
    diskUsed: disk.used,
    diskTotal: disk.total,
    time: Date.now()
  };
}

module.exports = { read };
