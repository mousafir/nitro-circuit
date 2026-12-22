// NITRO CIRCUIT — input. Keyboard (arrows / WASD to drive, Space to drift,
// Shift or left-click to use an item, Enter to start, R to restart) and mouse.
// Produces the {throttle, steer, drift, useItem} object the simulation consumes.
// One job: read the human, ignore everything else.
const keys = Object.create(null);
let mouseItem = false;
let started = false;

export function bindInput(canvas) {
  addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'Enter') started = true;
    if (e.code === 'KeyR') started = 'restart';
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouseItem = true; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function readInput() {
  const up = keys['ArrowUp'] || keys['KeyW'];
  const down = keys['ArrowDown'] || keys['KeyS'];
  const left = keys['ArrowLeft'] || keys['KeyA'];
  const right = keys['ArrowRight'] || keys['KeyD'];
  const drift = keys['Space'];
  const useItem = keys['ShiftLeft'] || keys['ShiftRight'] || mouseItem;
  mouseItem = false;
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: left ? -1 : right ? 1 : 0,
    drift: !!drift,
    useItem: !!useItem,
  };
}

export function consumeStart() {
  if (started === 'restart') { started = true; return 'restart'; }
  if (started) { started = false; return 'start'; }
  return null;
}
