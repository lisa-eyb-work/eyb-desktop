'use strict';

const { powerMonitor } = require('electron');

/* What the OS will tell us about power and idle state.

   macOS (and Windows) give Electron these signals:
     - on-battery / on-ac         : the machine is running on the battery
     - lock-screen / unlock-screen: the session was locked
     - suspend / resume           : the machine slept
     - getSystemIdleTime()        : seconds since the last keyboard/mouse input
     - getSystemIdleState(n)      : 'active' | 'idle' | 'locked' | 'unknown'

   What macOS does NOT give a normal app: whether the display is asleep or the
   screensaver is running, and it does not expose the battery percentage through
   powerMonitor. So "screen locked" here means the session is locked, and the
   battery percentage comes from the page's Battery API where the machine has a
   battery. Both limits are written up in the README. */

const state = {
  onBattery: false,
  locked: false,
  suspended: false,
  idleSeconds: 0,
  idleState: 'unknown'
};

let timer = null;

function init() {
  state.onBattery = powerMonitor.isOnBatteryPower();
  state.idleSeconds = powerMonitor.getSystemIdleTime();

  powerMonitor.on('on-battery', () => { state.onBattery = true; });
  powerMonitor.on('on-ac', () => { state.onBattery = false; });
  powerMonitor.on('lock-screen', () => { state.locked = true; });
  powerMonitor.on('unlock-screen', () => { state.locked = false; });
  powerMonitor.on('suspend', () => { state.suspended = true; });
  powerMonitor.on('resume', () => { state.suspended = false; });

  timer = setInterval(() => {
    try {
      state.idleSeconds = powerMonitor.getSystemIdleTime();
      state.idleState = powerMonitor.getSystemIdleState(60);
      if (state.idleState === 'locked') state.locked = true;
    } catch (e) { /* not supported on this platform */ }
  }, 5000);
  if (timer.unref) timer.unref();

  return state;
}

function snapshot() {
  return {
    onBattery: state.onBattery,
    locked: state.locked,
    suspended: state.suspended,
    idleSeconds: state.idleSeconds,
    idleState: state.idleState
  };
}

/* Frame rate for the current power state, from the user's settings. */
function frameRate(cfg) {
  const p = (cfg && cfg.performance) || {};
  if (p.pauseWhenLocked !== false && state.locked) return 0;
  if (state.onBattery) return p.fpsBattery || 8;
  const idleAfter = p.idleAfterSeconds || 300;
  if (idleAfter > 0 && state.idleSeconds >= idleAfter) return p.fpsIdle || 2;
  return p.fpsAc || 30;
}

module.exports = { init, snapshot, frameRate };
