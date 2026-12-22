// NITRO CIRCUIT — the simulation. Track geometry, kart physics, rival AI, item
// boxes and hazards, lap counting and race state live here. Nothing is drawn:
// render.js reads this state and paints it. One job — advance the race.
import { TRACK, KART, AI, ITEM_BOXES, ITEMS, CHECKPOINTS, GAME, KART_COLORS } from './config.js';
import { makeRng } from './random.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- track geometry
// The centreline is a closed polyline. Precompute each segment's length and the
// cumulative arc length at every vertex so a kart can be projected onto the
// track: how far round it is (progress) and how far off-centre (off-road test).
export function buildTrack() {
  const pts = TRACK.points;
  const n = pts.length;
  const segLen = new Array(n);
  const cum = new Array(n + 1);
  cum[0] = 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLen[i] = d; total += d; cum[i + 1] = total;
  }
  const at = (arc) => pointAtArc(pts, segLen, cum, total, arc);
  const itemBoxes = ITEM_BOXES.map((f) => { const p = at(f * total); return { x: p.x, y: p.y, cool: 0 }; });
  return { pts, segLen, cum, total, itemBoxes, halfWidth: TRACK.halfWidth };
}

export function pointAtArc(pts, segLen, cum, total, arc) {
  arc = ((arc % total) + total) % total;
  let i = 0;
  while (i < pts.length - 1 && cum[i + 1] <= arc) i++;
  const a = pts[i], b = pts[(i + 1) % pts.length];
  const t = segLen[i] > 0 ? (arc - cum[i]) / segLen[i] : 0;
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, seg: i };
}

// Project a world point onto the centreline: arc position, normalised progress
// (0..1), and signed lateral offset (positive = left of the direction of travel).
export function project(track, x, y) {
  let best = Infinity, bestArc = 0, bestSeg = 0, bestLat = 0;
  const { pts, segLen, cum } = track;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((x - a[0]) * dx + (y - a[1]) * dy) / len2 : 0;
    t = clamp(t, 0, 1);
    const px = a[0] + dx * t, py = a[1] + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < best) {
      best = d; bestArc = cum[i] + segLen[i] * t; bestSeg = i;
      bestLat = (dx * (y - a[1]) - dy * (x - a[0])) / (Math.sqrt(len2) || 1);
    }
  }
  return { arc: bestArc, progress: bestArc / track.total, dist: best, seg: bestSeg, lat: bestLat };
}

// Heading of the track at a given arc position (direction of travel).
export function trackHeading(track, arc) {
  const p = pointAtArc(track.pts, track.segLen, track.cum, track.total, arc);
  const q = pointAtArc(track.pts, track.segLen, track.cum, track.total, arc + 8);
  return Math.atan2(q.y - p.y, q.x - p.x);
}

// ---------------------------------------------------------------- the world
export function createWorld(seed = 1) {
  const track = buildTrack();
  const rng = makeRng(seed);
  const startArc = 0; // finish line
  const karts = [];
  const gridBack = 70, gridSide = 34; // grid slots sit behind the finish line
  const count = 1 + AI.topSpeed.length; // player + rivals
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2), col = i % 2;
    const arc = startArc - row * gridBack - (col ? 0 : 20);
    const p = pointAtArc(track.pts, track.segLen, track.cum, track.total, arc);
    const h = trackHeading(track, arc);
    const side = (col ? 1 : -1) * gridSide * 0.5;
    const x = p.x + Math.cos(h + Math.PI / 2) * side;
    const y = p.y + Math.sin(h + Math.PI / 2) * side;
    karts.push({
      id: i, isPlayer: i === 0,
      x, y, heading: h, speed: 0,
      color: KART_COLORS[i % KART_COLORS.length],
      lap: 0, progress: 0, lastProgress: 0, nextCp: 1, // checkpoint gates to clear
      sectorMask: 0, spin: 0, boost: 0, shield: 0, item: null,
      offRoad: false, finished: false, finishTime: 0,
      aiLine: (rng() - 0.5) * AI.lineNoise, aiSpeed: AI.topSpeed[Math.min(i - 1, AI.topSpeed.length - 1)] || AI.topSpeed[0],
      bump: 0,
    });
  }
  const world = {
    track, rng, karts, kartsTotal: count,
    slicks: [], // dropped hazards {x,y,life,owner}
    state: 'countdown', countdown: 3.2, time: 0,
    laps: GAME.laps, winner: null, playerPlace: 0,
    bestLap: null, currentLapStart: 0, lapTimes: [],
    msg: '', msgTime: 0,
  };
  return world;
}

// ---------------------------------------------------------------- kart physics
function stepKart(w, k, dt, input) {
  if (k.spin > 0) {
    k.spin -= dt; k.speed *= Math.pow(0.2, dt); // spin out: slow, no control
    k.heading += 9 * dt;
    k.x += Math.cos(k.heading) * k.speed * dt;
    k.y += Math.sin(k.heading) * k.speed * dt;
    return;
  }
  const pr = project(w.track, k.x, k.y);
  k.offRoad = pr.dist > w.track.halfWidth;
  const onGrass = k.offRoad;

  // throttle / brake
  let target = k.aiSpeed !== undefined ? k.aiSpeed : KART.topSpeed;
  if (k.boost > 0) { k.boost -= dt; target *= ITEMS.boost.speed; }
  if (onGrass) target *= KART.offRoadTop;

  let accel;
  if (input.throttle > 0) accel = KART.accel * input.throttle;
  else if (input.throttle < 0) accel = -KART.brake * (-input.throttle);
  else accel = -KART.friction * Math.sign(k.speed);

  k.speed += accel * dt;
  if (k.speed > target) k.speed = Math.max(target, k.speed - KART.friction * dt);
  k.speed = clamp(k.speed, onGrass ? -KART.reverse * 0.5 : -KART.reverse, target * 1.2);

  // steering: grip depends on speed and whether drifting
  const drifting = input.drift && Math.abs(k.speed) > KART.driftMinSpeed;
  const grip = (onGrass ? KART.offRoadGrip : (drifting ? KART.driftGrip : KART.grip));
  const speedFactor = clamp(Math.abs(k.speed) / 200, 0, 1);
  const turn = input.steer * KART.turnRate * grip * speedFactor * dt * (drifting ? 1.5 : 1);
  k.heading += turn;

  // drift keeps momentum but slides the kart outward slightly
  if (drifting) {
    const slide = 30 * dt * Math.sign(input.steer || 1);
    k.x += Math.cos(k.heading + Math.PI / 2) * slide * 0.3;
    k.y += Math.sin(k.heading + Math.PI / 2) * slide * 0.3;
  }

  k.x += Math.cos(k.heading) * k.speed * dt;
  k.y += Math.sin(k.heading) * k.speed * dt;
  if (k.boost > 0) k.boost = Math.max(0, k.boost);
  if (k.shield > 0) k.shield -= dt;
  if (k.bump > 0) k.bump -= dt;
}

// ---------------------------------------------------------------- rival AI
function stepAI(w, k, dt) {
  // steer toward a point ahead on the racing line, with a personal offset
  const look = 90 + Math.abs(k.speed) * 0.35;
  const pr = project(w.track, k.x, k.y);
  const aheadArc = pr.arc + look;
  const p = pointAtArc(w.track.pts, w.track.segLen, w.track.cum, w.track.total, aheadArc);
  // offset the target laterally by the AI's preferred line
  const h = trackHeading(w.track, aheadArc);
  const tx = p.x + Math.cos(h + Math.PI / 2) * k.aiLine;
  const ty = p.y + Math.sin(h + Math.PI / 2) * k.aiLine;
  const want = Math.atan2(ty - k.y, tx - k.x);
  let diff = ((want - k.heading + Math.PI) % TAU + TAU) % TAU - Math.PI;
  // mild rubber-banding toward the player so the pack stays close
  const player = w.karts[0];
  const gap = (player.lap + player.progress) - (k.lap + k.progress);
  k.aiSpeed = AI.topSpeed[Math.min(k.id - 1, AI.topSpeed.length - 1)] || AI.topSpeed[0];
  k.aiSpeed *= 1 + clamp(gap * AI.rubber, -0.15, 0.2);
  // avoid a kart directly ahead
  for (const o of w.karts) {
    if (o === k) continue;
    const d = Math.hypot(o.x - k.x, o.y - k.y);
    if (d < 60) {
      const ang = Math.atan2(o.y - k.y, o.x - k.x);
      const rel = ((ang - k.heading + Math.PI) % TAU + TAU) % TAU - Math.PI;
      if (Math.abs(rel) < 0.6) diff += (rel > 0 ? -1 : 1) * 0.8;
    }
  }
  const steer = clamp(diff * 2.2, -1, 1);
  const throttle = Math.abs(diff) > 1.2 ? 0.4 : 1;
  stepKart(w, k, dt, { throttle, steer, drift: Math.abs(diff) > 0.9 });
  // AI uses a held item occasionally
  if (k.item && w.rng() < dt * 0.5) useItem(w, k);
}

// ---------------------------------------------------------------- items
function grantItem(w, k) {
  const roll = w.rng() * 100;
  let acc = 0;
  for (const [key, def] of Object.entries(ITEMS)) {
    acc += def.weight;
    if (roll <= acc) { k.item = key; return; }
  }
  k.item = 'boost';
}

export function useItem(w, k) {
  if (!k.item) return;
  const it = k.item; k.item = null;
  if (it === 'boost') { k.boost = ITEMS.boost.time; }
  else if (it === 'shield') { k.shield = ITEMS.shield.time; }
  else if (it === 'slick') {
    // drop a hazard behind the kart
    const bx = k.x - Math.cos(k.heading) * 40, by = k.y - Math.sin(k.heading) * 40;
    w.slicks.push({ x: bx, y: by, life: 12, owner: k.id });
  }
}

function stepItems(w, dt) {
  for (const box of w.track.itemBoxes) {
    if (box.cool > 0) { box.cool -= dt; continue; }
    for (const k of w.karts) {
      if (k.item) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < 30) { grantItem(w, k); box.cool = 4; break; }
    }
  }
  for (let i = w.slicks.length - 1; i >= 0; i--) {
    const s = w.slicks[i]; s.life -= dt;
    if (s.life <= 0) { w.slicks.splice(i, 1); continue; }
    for (const k of w.karts) {
      if (k.id === s.owner || k.spin > 0 || k.shield > 0) continue;
      if (Math.hypot(k.x - s.x, k.y - s.y) < 24) {
        k.spin = KART.spinTime; // a hit spins you exactly once
        w.slicks.splice(i, 1);
        if (k.isPlayer) flash(w, 'SPUN OUT!');
        break;
      }
    }
  }
}

// kart-vs-kart bumps
function stepCollisions(w) {
  for (let i = 0; i < w.karts.length; i++) {
    for (let j = i + 1; j < w.karts.length; j++) {
      const a = w.karts[i], b = w.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 34;
      if (d < min && d > 0) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.speed *= 0.92; b.speed *= 0.92;
        a.bump = b.bump = 0.2;
      }
    }
  }
}

// ---------------------------------------------------------------- laps & place
function stepLaps(w, k) {
  const pr = project(w.track, k.x, k.y);
  const prog = pr.progress;
  // checkpoint gates at CHECKPOINTS fractions (skip index 0 = finish)
  for (let c = 1; c < CHECKPOINTS.length; c++) {
    const f = CHECKPOINTS[c];
    if (k.lastProgress < f && prog >= f) k.sectorMask |= (1 << (c - 1));
  }
  // finish line: wrapped from ~1 to ~0 with all sectors cleared
  if (k.lastProgress > 0.9 && prog < 0.1) {
    const allSectors = k.sectorMask === (1 << (CHECKPOINTS.length - 1)) - 1;
    if (allSectors) {
      k.lap++;
      k.sectorMask = 0;
      const lapTime = w.time - w.currentLapStart; w.currentLapStart = w.time;
      if (k.isPlayer) {
        w.lapTimes.push(lapTime);
        if (w.bestLap === null || lapTime < w.bestLap) w.bestLap = lapTime;
        if (k.lap < w.laps) flash(w, `LAP ${k.lap + 1} / ${w.laps}`);
      }
      if (k.lap >= w.laps && !k.finished) {
        k.finished = true; k.finishTime = w.time;
        if (k.isPlayer) { w.winner = k; w.state = 'finished'; }
      }
    }
  }
  k.lastProgress = prog; k.progress = prog;
}

function placeKarts(w) {
  const order = [...w.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const pa = a.lap + a.progress, pb = b.lap + b.progress;
    return pb - pa;
  });
  order.forEach((k, i) => { k.place = i + 1; });
  w.karts.forEach((k) => { if (k.isPlayer) w.playerPlace = k.place; });
}

function flash(w, m) { w.msg = m; w.msgTime = 1.6; }

// ---------------------------------------------------------------- the step
// `auto` drives the player with the rival AI too — used for deterministic
// screenshot scenes (shots.js) so a frame needs no human input to reproduce.
export function stepWorld(w, dt, input, auto = false) {
  if (w.msgTime > 0) w.msgTime -= dt;
  if (w.state === 'countdown') {
    w.countdown -= dt;
    if (w.countdown <= 0) { w.state = 'racing'; w.currentLapStart = w.time; }
    return;
  }
  if (w.state === 'finished') { w.time += dt; return; }
  w.time += dt;

  // player input
  const player = w.karts[0];
  if (auto) {
    stepAI(w, player, dt);
  } else {
    if (player.spin <= 0 && input.useItem) { useItem(w, player); input.useItem = false; }
    stepKart(w, player, dt, input);
  }
  for (let i = 1; i < w.karts.length; i++) stepAI(w, w.karts[i], dt);

  stepCollisions(w);
  stepItems(w, dt);
  for (const k of w.karts) if (!k.finished) stepLaps(w, k);
  placeKarts(w);
}
