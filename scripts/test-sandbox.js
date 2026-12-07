'use strict';

/* Deterministic checks for the scene physics. No browser, no timing: fixed steps,
   so a regression in the integrator or the state machine fails here rather than on
   someone's desktop. */

require('../src/renderer/sandbox.js');
const { createWorld } = globalThis.EYBSandbox;

let failures = 0;
function ok(name, cond, detail) {
  if (cond) console.log('  ok   ' + name);
  else { failures++; console.log('  FAIL ' + name + (detail ? '  -> ' + JSON.stringify(detail) : '')); }
}

function simulate(world, seconds) {
  const dt = 1 / 60;
  const events = [];
  for (let t = 0; t < seconds; t += dt) {
    world.step(dt);
    for (const e of world.drainEvents()) events.push(e);
  }
  return events;
}

{
  const world = createWorld({ waterY: 120 });
  const man = world.addBody({ x: 200, y: 107 });
  world.grab(man);
  world.moveHeld(man, 198, 100);
  world.release(man, { vx: -70, vy: -40 });
  const events = simulate(world, 25);
  const types = events.map((e) => e.type);
  const splash = events.find((e) => e.type === 'splash');

  ok('throw produces a splash', !!splash, types);
  ok('splash happens in the water, left of the bank', !!splash && splash.x < 200 && splash.y === 120, splash);
  ok('body floats before it swims', types.indexOf('splash') < types.indexOf('swim'), types);
  ok('body leaves the water at the bank', types.indexOf('out') > -1, types);
  ok('body shakes off after leaving', types.indexOf('out') < types.indexOf('home'), types);
  ok('body ends up back home', man.state === 'idle' && Math.abs(man.x - man.homeX) < 0.6 && Math.abs(man.y - man.homeY) < 0.6, { x: man.x, y: man.y, state: man.state });
}

{
  function landing(vx) {
    const world = createWorld({ waterY: 120 });
    const man = world.addBody({ x: 200, y: 107 });
    world.release(man, { vx: vx, vy: -30 });
    const splash = simulate(world, 6).find((e) => e.type === 'splash');
    return splash ? splash.x : null;
  }
  const soft = landing(-40);
  const hard = landing(-160);
  ok('a harder throw lands further out', soft !== null && hard !== null && hard < soft - 20, { soft, hard });
}

{
  const world = createWorld({ waterY: 120 });
  const man = world.addBody({ x: 200, y: 107 });
  world.grab(man);
  world.moveHeld(man, 150, 60);
  simulate(world, 2);
  ok('a held body stays where the pointer put it', man.x === 150 && man.y === 60 && man.state === 'held', { x: man.x, y: man.y });
}

{
  const world = createWorld({ waterY: 120 });
  world.ripple(100, 120, 1);
  simulate(world, 4);
  ok('ripples expire', world.ripples.length === 0, world.ripples.length);
}

{
  const world = createWorld({ waterY: 120 });
  world.jumpFish(90);
  const events = simulate(world, 3);
  ok('the fish comes back down', world.fish.length === 0, world.fish.length);
  ok('the fish jump is announced', events.some((e) => e.type === 'fish'));
}

console.log(failures === 0 ? '\nsandbox: all checks passed' : '\nsandbox: ' + failures + ' failure(s)');
process.exit(failures === 0 ? 0 : 1);
