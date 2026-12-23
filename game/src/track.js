// VELOX — "The Meridian Loop": the circuit itself.
// A handful of hand-placed control points is smoothed with a closed Catmull-Rom
// spline into a dense centerline; that one centerline drives road rendering,
// off-track physics, sector/lap counting, item-box placement and the minimap.

import { TAU } from './util.js';

export const ROAD_HALF_WIDTH = 74;
export const SECTOR_COUNT = 8;

// The loop, clockwise on screen: main straight along the bottom (index 0 sits
// mid-straight, under the finish line), a sweeping right up the east side, a
// chicane along the top, a hairpin down the west.
const CONTROL_POINTS = [
  [900, 1432], [1350, 1442], [1750, 1400], [2050, 1300],
  [2252, 1118], [2300, 900], [2198, 698], [1950, 560],
  [1600, 520], [1300, 562], [1100, 470], [850, 522],
  [620, 640], [480, 820], [520, 1020], [470, 1220],
  [480, 1380], [500, 1450],
];

const STEPS_PER_SEGMENT = 14;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCenterline() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < STEPS_PER_SEGMENT; s++) {
      out.push(catmullRom(p0, p1, p2, p3, s / STEPS_PER_SEGMENT));
    }
  }
  return out;
}

export const CENTERLINE = buildCenterline();
export const TRACK_POINTS = CENTERLINE.length;

// Per-point frame: unit tangent (direction of travel) and unit normal (left of it).
const tangents = [];
const normals = [];
for (let i = 0; i < TRACK_POINTS; i++) {
  const a = CENTERLINE[i];
  const b = CENTERLINE[(i + 1) % TRACK_POINTS];
  const tx = b[0] - a[0];
  const ty = b[1] - a[1];
  const len = Math.hypot(tx, ty) || 1;
  tangents.push([tx / len, ty / len]);
  normals.push([-ty / len, tx / len]);
}

function offsetEdge(side) {
  return CENTERLINE.map((p, i) => [
    p[0] + normals[i][0] * ROAD_HALF_WIDTH * side,
    p[1] + normals[i][1] * ROAD_HALF_WIDTH * side,
  ]);
}
const LEFT_EDGE = offsetEdge(1);
const RIGHT_EDGE = offsetEdge(-1);

export const TRACK_BOUNDS = (() => {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of CENTERLINE) {
    if (x < b.minX) b.minX = x;
    if (y < b.minY) b.minY = y;
    if (x > b.maxX) b.maxX = x;
    if (y > b.maxY) b.maxY = y;
  }
  return b;
})();

export function wrapIndex(i) {
  return ((i % TRACK_POINTS) + TRACK_POINTS) % TRACK_POINTS;
}

export function pointAt(i) {
  return CENTERLINE[wrapIndex(i)];
}

export function tangentAt(i) {
  return tangents[wrapIndex(i)];
}

// Nearest centerline point to (x, y), searched locally around `hint` — karts
// move continuously, so a windowed search is both fast and jump-proof.
export function nearestIndex(x, y, hint, windowSize = 56) {
  let best = wrapIndex(hint);
  let bestD = Infinity;
  for (let i = hint - windowSize; i <= hint + windowSize; i++) {
    const j = wrapIndex(i);
    const p = CENTERLINE[j];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) {
      bestD = d;
      best = j;
    }
  }
  return best;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby || 1;
  let t = ((px - ax) * abx + (py - ay) * aby) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

// Distance from a point to the road surface (not just the centerline).
export function trackDistance(x, y, hint) {
  const i = nearestIndex(x, y, hint);
  const a = CENTERLINE[wrapIndex(i - 1)];
  const b = CENTERLINE[i];
  const c = CENTERLINE[wrapIndex(i + 1)];
  return Math.min(
    distToSegment(x, y, a[0], a[1], b[0], b[1]),
    distToSegment(x, y, b[0], b[1], c[0], c[1]),
  );
}

export function isOnTrack(x, y, hint) {
  return trackDistance(x, y, hint) <= ROAD_HALF_WIDTH + 4;
}

export function sectorOf(index) {
  return Math.floor((wrapIndex(index) / TRACK_POINTS) * SECTOR_COUNT) % SECTOR_COUNT;
}

// Item boxes: six spots spread around the loop, alternating sides of the road.
export const ITEM_BOX_SPOTS = [0.1, 0.24, 0.41, 0.58, 0.73, 0.89].map((frac, k) => {
  const i = Math.floor(frac * TRACK_POINTS) % TRACK_POINTS;
  const side = (k % 2 === 0 ? 1 : -1) * 26;
  return [
    CENTERLINE[i][0] + normals[i][0] * side,
    CENTERLINE[i][1] + normals[i][1] * side,
  ];
});

// Starting-grid slot: `row` rows and `col` columns behind the finish line,
// computed by walking back along the centerline so the grid follows the road.
export function gridSlot(row, col) {
  const back = 74 + row * 60;
  const side = (col === 0 ? -1 : 1) * 30;
  let i = 0;
  let acc = 0;
  while (acc < back) {
    const a = CENTERLINE[wrapIndex(i - 1)];
    const b = CENTERLINE[i];
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
    i = wrapIndex(i - 1);
  }
  const p = CENTERLINE[i];
  const t = tangents[i];
  const nr = normals[i];
  return { x: p[0] + nr[0] * side, y: p[1] + nr[1] * side, angle: Math.atan2(t[1], t[0]), index: i };
}

function strokePolyline(ctx, pts, width, style, alpha) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// The checkered start/finish line across the road at centerline index 0.
function drawStartFinish(ctx) {
  const p = CENTERLINE[0];
  const t = tangents[0];
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(Math.atan2(t[1], t[0]));
  const cell = (ROAD_HALF_WIDTH * 2) / 8;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#e8ecff' : '#0b0e1d';
      ctx.fillRect(-cell + row * cell, -ROAD_HALF_WIDTH + col * cell, cell, cell);
    }
  }
  ctx.shadowColor = '#ff2d95';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ff2d95';
  ctx.beginPath();
  ctx.arc(0, -ROAD_HALF_WIDTH - 12, 5, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, ROAD_HALF_WIDTH + 12, 5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawTrack(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // asphalt
  ctx.beginPath();
  ctx.moveTo(CENTERLINE[0][0], CENTERLINE[0][1]);
  for (let i = 1; i < TRACK_POINTS; i++) ctx.lineTo(CENTERLINE[i][0], CENTERLINE[i][1]);
  ctx.closePath();
  ctx.strokeStyle = '#10132a';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  ctx.stroke();
  // neon edges: three cheap passes instead of shadowBlur, for speed and glow
  strokePolyline(ctx, LEFT_EDGE, 10, '#22e6ff', 0.14);
  strokePolyline(ctx, RIGHT_EDGE, 10, '#22e6ff', 0.14);
  strokePolyline(ctx, LEFT_EDGE, 4.5, '#35ecff', 0.32);
  strokePolyline(ctx, RIGHT_EDGE, 4.5, '#35ecff', 0.32);
  strokePolyline(ctx, LEFT_EDGE, 1.8, '#bffbff', 0.9);
  strokePolyline(ctx, RIGHT_EDGE, 1.8, '#bffbff', 0.9);
  // center dashes
  ctx.save();
  ctx.setLineDash([24, 38]);
  ctx.beginPath();
  ctx.moveTo(CENTERLINE[0][0], CENTERLINE[0][1]);
  for (let i = 1; i < TRACK_POINTS; i++) ctx.lineTo(CENTERLINE[i][0], CENTERLINE[i][1]);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  drawStartFinish(ctx);
}

// Faint world grid + two city glows, so the void around the track has depth.
export function drawBackdrop(ctx, view) {
  const step = 180;
  ctx.strokeStyle = 'rgba(70,95,190,0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = Math.floor(view.x0 / step) * step; x <= view.x1; x += step) {
    ctx.moveTo(x, view.y0);
    ctx.lineTo(x, view.y1);
  }
  for (let y = Math.floor(view.y0 / step) * step; y <= view.y1; y += step) {
    ctx.moveTo(view.x0, y);
    ctx.lineTo(view.x1, y);
  }
  ctx.stroke();
  const glow = (gx, gy, r, color) => {
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  };
  glow(2560, 260, 620, 'rgba(255,45,149,0.055)');
  glow(160, 1660, 620, 'rgba(37,232,255,0.05)');
}

// Minimap: the whole loop fitted into a small box, karts as dots.
export function drawMinimap(ctx, x, y, w, h, karts) {
  const pad = 12;
  const bw = TRACK_BOUNDS.maxX - TRACK_BOUNDS.minX;
  const bh = TRACK_BOUNDS.maxY - TRACK_BOUNDS.minY;
  const scale = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh);
  const ox = x + (w - bw * scale) / 2 - TRACK_BOUNDS.minX * scale;
  const oy = y + (h - bh * scale) / 2 - TRACK_BOUNDS.minY * scale;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox + CENTERLINE[0][0] * scale, oy + CENTERLINE[0][1] * scale);
  for (let i = 1; i < TRACK_POINTS; i++) {
    ctx.lineTo(ox + CENTERLINE[i][0] * scale, oy + CENTERLINE[i][1] * scale);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(120,145,255,0.55)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (const kart of karts) {
    ctx.fillStyle = kart.spec.color;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 4 : 2.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}