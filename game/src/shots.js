// VELOX — deterministic screenshot scenes. ?shot=title|grid|race|finish&seed=N
// builds one still frame of the real game: every position, state and particle is
// seeded, and main.js paints it synchronously on load (plus once inside rAF), so
// headless browsers that throttle requestAnimationFrame still capture real pixels.

import { makeRng } from './rng.js';
import { pointAt, tangentAt, sectorOf, TRACK_POINTS, SECTOR_COUNT } from './track.js';
import { LAPS_TOTAL } from './kart.js';

const ALL_SECTORS = (1 << SECTOR_COUNT) - 1;

function placeCamera(world, kart, back) {
  world.camX = kart.x - Math.cos(kart.angle) * back;
  world.camY = kart.y - Math.sin(kart.angle) * back;
}

// Drop a kart onto the road at centerline index `idx`, `lateral` px off the
// racing line, with a plausible race state (speed, drift, items, lap data).
function putKartOnTrack(kart, idx, lateral, opts = {}) {
  const p = pointAt(idx);
  const t = tangentAt(idx);
  const n = [-t[1], t[0]];
  kart.x = p[0] + n[0] * lateral;
  kart.y = p[1] + n[1] * lateral;
  const tangentAngle = Math.atan2(t[1], t[0]);
  // velocity follows the road; the nose can be yawed (a drift slides the tail out)
  kart.vx = Math.cos(tangentAngle) * (opts.speed ?? 0);
  kart.vy = Math.sin(tangentAngle) * (opts.speed ?? 0);
  kart.angle = tangentAngle + (opts.angleOffset ?? 0);
  kart.progressIdx = ((idx % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
  kart.lastSector = sectorOf(kart.progressIdx);
  kart.drifting = !!opts.drifting;
  kart.wasDrifting = !!opts.drifting;
  kart.driftCharge = opts.driftCharge ?? 0;
  kart.boostTime = opts.boostTime ?? 0;
  kart.shieldTime = opts.shieldTime ?? 0;
  if (opts.hasItem) kart.hasItem = opts.hasItem;
  if (opts.lap !== undefined) kart.lap = opts.lap;
  if (opts.seen !== undefined) kart.seen = opts.seen;
  if (opts.lapTimes) {
    kart.lapTimes = [...opts.lapTimes];
    kart.bestLap = Math.min(...opts.lapTimes);
  }
  if ((opts.speed ?? 0) > 0) {
    // a trail ribbon of recent positions along the road behind the kart
    kart.trail.length = 0;
    for (let i = 8; i >= 1; i--) {
      const bp = pointAt(idx - i * 2);
      const bt = tangentAt(idx - i * 2);
      const bn = [-bt[1], bt[0]];
      const fade = lateral * (1 - i * 0.07);
      kart.trail.push([bp[0] + bn[0] * fade, bp[1] + bn[1] * fade]);
    }
    kart.trail.push([kart.x, kart.y]);
  }
}

export function buildScene(world, mode, seed) {
  world.newRace(seed);
  world.rng = makeRng(((seed * 7919 + 13) >>> 0) || 1);
  const player = world.karts[0];

  if (mode === 'title') {
    world.state = 'title';
    world.visualTime = 2.35;
    return;
  }

  if (mode === 'grid') {
    // newRace already placed all four karts on the grid; frame pole and start line
    world.state = 'racing';
    world.visualTime = 0.9;
    world.timer = 0;
    placeCamera(world, player, 60);
    return;
  }

  if (mode === 'race') {
    // mid-race: the player powers through the west sweeper in a charged drift,
    // the pack breathes on the tail, an item box lives ahead, lap 2 of 3
    world.state = 'racing';
    world.timer = 74.32;
    world.visualTime = 5.1;
    const driftIdx = Math.floor(TRACK_POINTS * 0.706);
    putKartOnTrack(player, driftIdx, 10, {
      drifting: true, driftCharge: 1.25, speed: 430, angleOffset: -0.3,
      hasItem: 'nitro', lap: 1, seen: ALL_SECTORS & ~(1 << sectorOf(driftIdx)),
      lapTimes: [41.87],
    });
    putKartOnTrack(world.karts[1], driftIdx - 12, -14, {
      speed: 405, angleOffset: -0.06, lap: 1, seen: ALL_SECTORS, lapTimes: [42.6],
    });
    putKartOnTrack(world.karts[2], driftIdx - 26, 22, {
      speed: 385, lap: 1, seen: ALL_SECTORS, lapTimes: [43.9],
    });
    putKartOnTrack(world.karts[3], driftIdx - 38, -22, {
      speed: 360, lap: 0, seen: 31, lapTimes: [44.8],
    });
    world.playerProgress = player.lap * TRACK_POINTS + player.progressIdx;

    // pre-seeded drift sparks and skid marks along the player's arc
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const idx = driftIdx - Math.floor(t * 26);
      const p = pointAt(idx);
      const tan = tangentAt(idx);
      const nrm = [-tan[1], tan[0]];
      const lat = 10 + (world.rng() - 0.5) * 12 - t * 6;
      const x = p[0] + nrm[0] * lat + (world.rng() - 0.5) * 8;
      const y = p[1] + nrm[1] * lat + (world.rng() - 0.5) * 8;
      if (i % 2 === 0) {
        world.particles.spawn(x, y, (world.rng() - 0.5) * 40, (world.rng() - 0.5) * 40,
          0.3, 2.5, i > 30 ? '#ffd23d' : '#59d7ff', 3, true);
      }
      world.skids.push({ x, y, life: 1.5 + world.rng() * 3, max: 5 });
    }
    placeCamera(world, player, 150);
    return;
  }

  if (mode === 'finish') {
    // the player takes the chequered flag first; the pack follows home
    world.state = 'finished';
    world.timer = 128.91;
    world.visualTime = 3.2;
    putKartOnTrack(player, 3, 0, { speed: 470, lapTimes: [42.1, 41.87, 44.94] });
    player.lap = LAPS_TOTAL;
    player.finished = true;
    player.finishTime = 128.91;
    player.place = 1;
    putKartOnTrack(world.karts[1], -8, -16, { speed: 420, lapTimes: [42.6, 43.1, 45.7] });
    world.karts[1].lap = LAPS_TOTAL;
    world.karts[1].finished = true;
    world.karts[1].finishTime = 131.4;
    world.karts[1].place = 2;
    putKartOnTrack(world.karts[2], -22, 18, { speed: 400, lapTimes: [43.9, 44.2, 46.1] });
    world.karts[2].lap = LAPS_TOTAL;
    world.karts[2].finished = true;
    world.karts[2].finishTime = 134.2;
    world.karts[2].place = 3;
    putKartOnTrack(world.karts[3], -36, -20, { speed: 380, lapTimes: [44.8, 45.3, 47.7] });
    world.karts[3].lap = LAPS_TOTAL;
    world.karts[3].finished = true;
    world.karts[3].finishTime = 137.8;
    world.karts[3].place = 4;
    world.particles.confetti(player.x, player.y - 30, 90, world.rng);
    placeCamera(world, player, 120);
    return;
  }

  // unknown mode: fall back to the title screen
  world.state = 'title';
  world.visualTime = 1.0;
}