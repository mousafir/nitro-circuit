// NITRO CIRCUIT — the game loop. Wires input -> simulation -> renderer at a fixed
// timestep, follows the player with the camera, and handles restart. In screenshot
// mode (?shot=...) it poses a deterministic scene and paints one frame, then stops.
// One job: run the game.
import { createWorld, stepWorld } from './world.js';
import { makeRenderer } from './render.js';
import { bindInput, readInput, consumeStart } from './input.js';
import { STEP } from './config.js';
import { buildShotScene, shotFromUrl } from './shots.js';

const canvas = document.getElementById('game');
const renderer = makeRenderer(canvas);
bindInput(canvas);

const shot = shotFromUrl();
if (shot) {
  const w = buildShotScene(shot.shot, shot.seed);
  const p = w.karts[0];
  const paint = () => { renderer.resize(); renderer.draw(w, p.x, p.y, 1); };
  paint();                                  // synchronous first paint
  requestAnimationFrame(paint);             // and once more after layout
} else {
  let world = createWorld(1);
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.25) dt = 0.25;
    if (consumeStart() === 'restart') world = createWorld(1);
    acc += dt;
    const input = readInput();
    let n = 0;
    while (acc >= STEP && n < 8) { stepWorld(world, STEP, input); acc -= STEP; n++; }
    const p = world.karts[0];
    renderer.draw(world, p.x, p.y, 1);
  }
  requestAnimationFrame(frame);
}
