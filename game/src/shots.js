// NITRO CIRCUIT — screenshot scenes. Builds a deterministic world state for each
// shot the maker captures (?shot=start|play|end&seed=N). The simulation is driven
// by the rival AI (autopilot) so the same seed always reproduces the same frame.
// One job: pose the world for a camera.
import { createWorld, stepWorld } from './world.js';
import { STEP } from './config.js';

export function shotFromUrl() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  const seed = parseInt(q.get('seed') || '1', 10) || 1;
  return { shot, seed };
}

export function buildShotScene(name, seed) {
  const w = createWorld(seed);
  const idle = { throttle: 0, steer: 0, drift: false, useItem: false };
  if (name === 'start') {
    // karts sitting on the grid during the countdown — pose as-is
    return w;
  }
  if (name === 'play') {
    // drive ~9s under autopilot so the field is spread and mid-race
    const steps = Math.round(9 / STEP);
    for (let i = 0; i < steps; i++) stepWorld(w, STEP, idle, true);
    return w;
  }
  if (name === 'end') {
    // drive until the player crosses the finish; cap the sim, then pose at the line
    let guard = Math.round(150 / STEP);
    while (w.state !== 'finished' && guard-- > 0) stepWorld(w, STEP, idle, true);
    if (w.state !== 'finished') {
      const p = w.karts[0];
      p.lap = w.laps; p.finished = true; p.finishTime = w.time;
      w.winner = p; w.state = 'finished';
    }
    return w;
  }
  return w;
}
