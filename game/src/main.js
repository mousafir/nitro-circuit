// VELOX — Neon Kart GP: bootstrap, world and game loop.
// States: title → countdown → racing → (paused) → finished. The same canvas
// renders the world and the HUD. Shot mode (?shot=...) paints one deterministic
// frame synchronously so screenshots never come out blank.

import { makeRng } from './rng.js';
import { KART_SPECS, Kart, LAPS_TOTAL } from './kart.js';
import { AiDriver } from './ai.js';
import { ItemField } from './items.js';
import { ParticleField } from './particles.js';
import { SoundDeck } from './audio.js';
import {
  TRACK_POINTS, TRACK_BOUNDS, SECTOR_COUNT, CENTERLINE,
  nearestIndex, sectorOf, gridSlot, drawTrack, drawBackdrop,
} from './track.js';
import {
  drawHud, drawTitle, drawCountdown, drawPause, drawResults, drawVignette,
} from './hud.js';
import { buildScene } from './shots.js';

const ALL_SECTORS = (1 << SECTOR_COUNT) - 1;
const COAST = { throttle: 0, brake: 0.25, steer: 0, drift: false, useItem: false };

class World {
  constructor() {
    this.rng = makeRng(20261223);
    this.particles = new ParticleField();
    this.sound = new SoundDeck();
    this.karts = KART_SPECS.map((_, i) => new Kart(i));
    this.itemField = new ItemField(this);
    this.ai = this.karts.filter((k) => !k.isPlayer).map((k) => new AiDriver(k, this));
    this.skids = [];
    this.timer = 0;
    this.visualTime = 0;
    this.state = 'title';
    this.countdown = 0;
    this.playerProgress = 0;
    this.shakeMag = 0;
    this.camX = 0;
    this.camY = 0;
    this.finishedCount = 0;
    this.finishDelay = 0;
    this.bounds = {
      minX: TRACK_BOUNDS.minX - 240,
      minY: TRACK_BOUNDS.minY - 240,
      maxX: TRACK_BOUNDS.maxX + 240,
      maxY: TRACK_BOUNDS.maxY + 240,
    };
    this.newRace(20261223);
    this.state = 'title';
  }

  newRace(seed) {
    this.rng = makeRng((seed >>> 0) || 1);
    this.timer = 0;
    this.finishedCount = 0;
    this.finishDelay = 0;
    this.skids.length = 0;
    this.particles.list.length = 0;
    this.itemField.reset();
    // grid: the player takes pole; rivals fill the staggered rows behind
    const slots = [gridSlot(0, 0), gridSlot(0, 1), gridSlot(1, 0), gridSlot(1, 1)];
    this.karts.forEach((k, i) => k.placeOnGrid(slots[i]));
    this.playerProgress = 0;
    this.camX = this.karts[0].x;
    this.camY = this.karts[0].y;
    this.shakeMag = 0;
  }

  startCountdown() {
    this.state = 'countdown';
    this.countdown = 3.0;
    this.sound.countdownStep(3);
    this.sound.startEngine();
  }

  shake(mag) {
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  // Sector-gated lap counting: a lap only counts if all 8 sectors were visited
  // in order, so shortcuts and reverse-driving cannot cheat the counter.
  registerProgress(kart) {
    const idx = nearestIndex(kart.x, kart.y, kart.progressIdx);
    kart.progressIdx = idx;
    const s = sectorOf(idx);
    if (s !== kart.lastSector) {
      const forward = s === (kart.lastSector + 1) % SECTOR_COUNT;
      const backward = s === (kart.lastSector - 1 + SECTOR_COUNT) % SECTOR_COUNT;
      if (forward) {
        kart.seen |= 1 << s;
        if (s === 0 && kart.lastSector === SECTOR_COUNT - 1 && kart.seen === ALL_SECTORS && !kart.finished) {
          kart.seen = 0;
          kart.lap++;
          const lapTime = this.timer - kart.lapStart;
          kart.lapStart = this.timer;
          kart.lapTimes.push(lapTime);
          if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
          if (kart.lap >= LAPS_TOTAL) {
            kart.finished = true;
            kart.finishTime = this.timer;
            this.finishedCount++;
            kart.place = this.finishedCount;
            if (kart.isPlayer) {
              this.sound.finishFanfare();
              this.particles.confetti(kart.x, kart.y - 24, 80, this.rng);
              this.finishDelay = 1.4;
            }
          } else if (kart.isPlayer) {
            this.sound.lap();
          }
        }
      }
      if (forward || backward) kart.lastSector = s;
    }
    if (kart.isPlayer) this.playerProgress = kart.lap * TRACK_POINTS + kart.progressIdx;
  }

  standings() {
    const order = [...this.karts];
    order.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return (b.lap * TRACK_POINTS + b.progressIdx) - (a.lap * TRACK_POINTS + a.progressIdx);
    });
    return order;
  }

  update(dt, input) {
    this.visualTime += dt;
    if (this.shakeMag > 0) this.shakeMag = Math.max(0, this.shakeMag - dt * 22);

    if (this.state === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after >= 0) this.sound.countdownStep(after);
      if (this.countdown <= -0.6) {
        this.state = 'racing';
        this.timer = 0;
        for (const k of this.karts) k.lapStart = 0;
      }
      this.sound.updateEngine(0, 0.15, false);
      return;
    }
    if (this.state !== 'racing') return;

    this.timer += dt;

    // the player's kart, then the rivals
    const player = this.karts[0];
    if (input.useItem && player.hasItem) this.itemField.use(player);
    player.update(dt, player.finished ? COAST : input, this);
    for (const driver of this.ai) {
      const kart = driver.kart;
      if (kart.finished) {
        kart.update(dt, COAST, this);
        continue;
      }
      const aiInput = driver.update(dt, this);
      if (aiInput.useItem && kart.hasItem) this.itemField.use(kart);
      kart.update(dt, aiInput, this);
    }

    // kart against kart
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        this.karts[i].collideWith(this.karts[j], this);
      }
    }

    this.itemField.update(dt);
    this.particles.update(dt);

    // flames, skid marks, engine note, camera
    for (const k of this.karts) {
      if (k.boostTime > 0) this.particles.boostFlame(k);
      if ((k.drifting || (k.offTrack && k.speed > 140)) && k.speed > 100) this.addSkid(k);
    }
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].life -= dt;
      if (this.skids[i].life <= 0) this.skids.splice(i, 1);
    }
    this.sound.updateEngine(player.speed, player.finished ? 0 : 1, player.boostTime > 0);

    const lead = 0.22;
    this.camX += (player.x + player.vx * lead - this.camX) * Math.min(1, dt * 5);
    this.camY += (player.y + player.vy * lead - this.camY) * Math.min(1, dt * 5);

    // a beat of celebration, then the results screen
    if (player.finished && this.finishDelay > 0) {
      this.finishDelay -= dt;
      if (this.finishDelay <= 0) this.state = 'finished';
    }
  }

  addSkid(kart) {
    if (this.skids.length > 520) this.skids.shift();
    const cos = Math.cos(kart.angle);
    const sin = Math.sin(kart.angle);
    for (const side of [-9, 9]) {
      this.skids.push({
        x: kart.x - cos * 12 - sin * side,
        y: kart.y - sin * 12 + cos * side,
        life: 5,
        max: 5,
      });
    }
  }
}

// ---- bootstrap ----
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const world = new World();
// debug hook: lets an automated browser inspect the world; harmless during play
window.__velox = world;
window.__veloxTrack = { CENTERLINE, sectorOf, gridSlot, nearestIndex, TRACK_POINTS };

function resize() {
  canvas.width = window.innerWidth || 1280;
  canvas.height = window.innerHeight || 720;
}
resize();
window.addEventListener('resize', resize);

// ---- input: keyboard drives, mouse uses items and starts the race ----
const keys = new Set();
const pressed = { useItem: false };

function freshSeed() {
  return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 7;
}

function startRaceIfTitle() {
  if (world.state !== 'title') return;
  world.sound.unlock();
  world.sound.uiStart();
  world.newRace(freshSeed());
  world.startCountdown();
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
    e.preventDefault();
  }
  world.sound.unlock();
  keys.add(code);
  if (e.repeat) return;
  if (code === 'KeyM') world.sound.setMuted(!world.sound.muted);
  if (code === 'Enter' || code === 'NumpadEnter') startRaceIfTitle();
  if (code === 'KeyR' && world.state !== 'title') {
    world.newRace(freshSeed());
    world.startCountdown();
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (world.state === 'racing') world.state = 'paused';
    else if (world.state === 'paused') world.state = 'racing';
  }
  if (code === 'Space' && world.state === 'racing') pressed.useItem = true;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  world.sound.unlock();
  if (world.state === 'title') startRaceIfTitle();
  else if (world.state === 'racing') pressed.useItem = true;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && world.state === 'racing') world.state = 'paused';
});

function readInput() {
  const input = {
    throttle: keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0,
    brake: keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0,
    steer: (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    useItem: pressed.useItem,
  };
  pressed.useItem = false;
  return input;
}

// ---- rendering ----
function drawSkids() {
  ctx.fillStyle = '#000000';
  for (const s of world.skids) {
    ctx.globalAlpha = 0.32 * (s.life / s.max);
    ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function render() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#04050c';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  const shX = (world.rng() - 0.5) * world.shakeMag * 2;
  const shY = (world.rng() - 0.5) * world.shakeMag * 2;
  ctx.translate(Math.round(w / 2 - world.camX + shX), Math.round(h / 2 - world.camY + shY));
  const view = {
    x0: world.camX - w / 2 - 80,
    y0: world.camY - h / 2 - 80,
    x1: world.camX + w / 2 + 80,
    y1: world.camY + h / 2 + 80,
  };
  drawBackdrop(ctx, view);
  drawTrack(ctx);
  drawSkids();
  world.itemField.draw(ctx, world.visualTime);
  for (const k of world.karts) k.draw(ctx, world, world.visualTime);
  world.particles.draw(ctx);
  ctx.restore();

  drawVignette(ctx, w, h);
  if (world.state === 'title') {
    drawTitle(ctx, w, h, world.visualTime);
  } else {
    drawHud(ctx, w, h, world);
    if (world.state === 'countdown') drawCountdown(ctx, w, h, world.countdown, world.visualTime);
    if (world.state === 'paused') drawPause(ctx, w, h);
    if (world.state === 'finished') drawResults(ctx, w, h, world);
  }
}

// ---- shot mode: one deterministic frame, painted synchronously ----
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed')) || 1;
  buildScene(world, shot, seed);
  const paint = () => render();
  paint(); // synchronous first paint — headless browsers that throttle rAF still get pixels
  window.requestAnimationFrame(paint); // and once more inside rAF, per the gate's advice
} else {
  // ---- main loop ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (world.state !== 'paused') world.update(dt, readInput());
    render();
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}