'use strict';

/* The scene page asks the app for its state and for pointer events. On a diag run
   there is no app around it, so it gets the same shape with fixed values: a
   sunset sky, the shipped words, and the interactive scene on. */

const state = {
  sun: { night: 0.45, across: 0.5 },
  sceneText: { sail: 'EYB TECH', ship: 'EYBTECH.COM' },
  interactive: true
};

window.eyb = {
  state: () => Promise.resolve(state),
  onState: () => {},
  stats: () => Promise.resolve({}),
  onStats: () => {},
  pointer: () => {},
  onPointer: () => {}
};
