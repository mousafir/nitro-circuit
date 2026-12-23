// VELOX — HUD and every overlay screen: lap counter, race position, timer,
// item slot with drift-charge meter, minimap frame, title / countdown / pause /
// results. Everything is drawn on the same canvas as the game, in screen space.

import { drawMinimap } from './track.js';
import { LAPS_TOTAL } from './kart.js';

const UI_FONT = '"Segoe UI", system-ui, sans-serif';
const MONO_FONT = 'Consolas, "Courier New", monospace';

export function formatTime(sec) {
  if (sec == null || !isFinite(sec) || sec < 0) return '--:--.--';
  if (sec === 0) return '0:00.00';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function panel(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = 'rgba(8,12,28,0.6)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(95,125,225,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// --- item icons (also used by the HUD slot) ---
export function drawItemIcon(ctx, item, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s / 24, s / 24);
  if (item === 'nitro') {
    ctx.fillStyle = '#ff9d2e';
    ctx.shadowColor = '#ff9d2e';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, 2);
    ctx.lineTo(2.5, 2);
    ctx.lineTo(2.5, 11);
    ctx.lineTo(-7, -1);
    ctx.lineTo(-2.5, -1);
    ctx.closePath();
    ctx.fill();
  } else if (item === 'aegis') {
    ctx.fillStyle = '#59d7ff';
    ctx.shadowColor = '#59d7ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(9, -7);
    ctx.lineTo(9, 2);
    ctx.quadraticCurveTo(9, 9, 0, 12);
    ctx.quadraticCurveTo(-9, 9, -9, 2);
    ctx.lineTo(-9, -7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0e1226';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'slime') {
    ctx.fillStyle = '#9a7dff';
    ctx.shadowColor = '#9a7dff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(9, 2, 6, 7);
    ctx.quadraticCurveTo(3, 12, 0, 12);
    ctx.quadraticCurveTo(-3, 12, -6, 7);
    ctx.quadraticCurveTo(-9, 2, 0, -11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-2.5, 3, 1.8, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawHud(ctx, w, h, world) {
  const player = world.karts[0];
  const standings = world.standings();
  const place = Math.max(1, standings.indexOf(player) + 1);

  // race timer + best lap (top-left)
  ctx.textAlign = 'left';
  ctx.font = `600 15px ${MONO_FONT}`;
  ctx.fillStyle = 'rgba(190,205,255,0.85)';
  ctx.fillText(formatTime(world.timer), 18, 28);
  ctx.font = `500 12px ${MONO_FONT}`;
  ctx.fillStyle = 'rgba(150,165,220,0.7)';
  ctx.fillText(player.bestLap ? `BEST ${formatTime(player.bestLap)}` : 'BEST --:--.--', 18, 46);

  // lap counter (bottom-left) — the big one
  const lapShown = Math.min(player.lap + 1, LAPS_TOTAL);
  panel(ctx, 16, h - 92, 172, 76);
  ctx.font = `700 13px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(160,175,230,0.8)';
  ctx.fillText('LAP', 30, h - 68);
  ctx.font = `800 38px ${UI_FONT}`;
  ctx.fillStyle = '#eaf2ff';
  ctx.shadowColor = '#25e8ff';
  ctx.shadowBlur = 14;
  ctx.fillText(`${lapShown}/${LAPS_TOTAL}`, 30, h - 30);
  ctx.shadowBlur = 0;

  // position (next to the lap counter)
  panel(ctx, 196, h - 92, 118, 76);
  ctx.font = `700 13px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(160,175,230,0.8)';
  ctx.fillText('POS', 210, h - 68);
  ctx.font = `800 38px ${UI_FONT}`;
  ctx.fillStyle = '#eaf2ff';
  ctx.shadowColor = '#ff2d95';
  ctx.shadowBlur = 14;
  ctx.fillText(`${place}/${world.karts.length}`, 210, h - 30);
  ctx.shadowBlur = 0;

  // speed (bottom-right)
  const kmh = Math.round(player.speed * 0.42);
  ctx.textAlign = 'right';
  ctx.font = `800 34px ${UI_FONT}`;
  ctx.fillStyle = '#cfe0ff';
  ctx.fillText(String(kmh), w - 64, h - 36);
  ctx.font = `600 12px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(160,175,230,0.7)';
  ctx.fillText('KM/H', w - 64, h - 20);

  // item slot + drift charge meter (bottom-center)
  const slotX = w / 2 - 32;
  const slotY = h - 96;
  panel(ctx, slotX - 8, slotY - 8, 80, 80);
  if (player.hasItem) {
    drawItemIcon(ctx, player.hasItem, slotX + 32, slotY + 30, 40);
    ctx.textAlign = 'center';
    ctx.font = `600 11px ${UI_FONT}`;
    ctx.fillStyle = 'rgba(200,215,255,0.75)';
    ctx.fillText('SPACE', slotX + 32, slotY + 66);
  } else {
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(140,160,220,0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(slotX + 6, slotY + 6, 52, 52);
    ctx.setLineDash([]);
  }
  // drift charge: thin bar above the slot, colour tracks the charge tier
  const charge = Math.min(player.driftCharge / 2, 1);
  ctx.fillStyle = 'rgba(20,26,50,0.8)';
  ctx.fillRect(slotX - 8, slotY - 20, 80, 6);
  if (charge > 0.02) {
    ctx.fillStyle = charge > 0.55 ? '#ffd23d' : '#59d7ff';
    ctx.fillRect(slotX - 8, slotY - 20, 80 * charge, 6);
  }
  ctx.strokeStyle = 'rgba(95,125,225,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(slotX - 8, slotY - 20, 80, 6);

  // minimap (top-right)
  panel(ctx, w - 220, 14, 206, 142);
  drawMinimap(ctx, w - 220, 14, 206, 142, world.karts);

  if (world.sound.muted) {
    ctx.textAlign = 'left';
    ctx.font = `600 12px ${UI_FONT}`;
    ctx.fillStyle = 'rgba(255,130,130,0.85)';
    ctx.fillText('MUTED (M)', 18, h - 104);
  }
  ctx.textAlign = 'left';
}

export function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(2,3,10,0)');
  g.addColorStop(1, 'rgba(2,3,10,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawTitle(ctx, w, h, time) {
  ctx.fillStyle = 'rgba(3,4,12,0.72)';
  ctx.fillRect(0, 0, w, h);

  // slow scanline sweep
  const sweep = (time * 90) % (h + 200) - 100;
  const grad = ctx.createLinearGradient(0, sweep - 60, 0, sweep + 60);
  grad.addColorStop(0, 'rgba(37,232,255,0)');
  grad.addColorStop(0.5, 'rgba(37,232,255,0.05)');
  grad.addColorStop(1, 'rgba(37,232,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, sweep - 60, w, 120);

  ctx.textAlign = 'center';
  const pulse = 0.85 + Math.sin(time * 2.2) * 0.15;

  ctx.font = `900 96px ${UI_FONT}`;
  const tg = ctx.createLinearGradient(w / 2 - 220, 0, w / 2 + 220, 0);
  tg.addColorStop(0, '#25e8ff');
  tg.addColorStop(0.5, '#9d8cff');
  tg.addColorStop(1, '#ff2d95');
  ctx.fillStyle = tg;
  ctx.shadowColor = '#25e8ff';
  ctx.shadowBlur = 34 * pulse;
  ctx.fillText('VELOX', w / 2, h * 0.34);
  ctx.shadowBlur = 0;

  ctx.font = `600 20px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(190,205,255,0.9)';
  ctx.fillText('N E O N   K A R T   G P   —   T H E   M E R I D I A N   L O O P', w / 2, h * 0.34 + 44);

  // controls panel
  panel(ctx, w / 2 - 260, h * 0.5, 520, 168);
  ctx.font = `600 15px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(210,222,255,0.92)';
  const lines = [
    'W / ↑ throttle      S / ↓ brake & reverse      A D / ← → steer',
    'SHIFT (hold, while turning)  drift — charges a mini-turbo',
    'SPACE or left mouse  use the item you picked up',
    'P pause      R restart      M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.5 + 42 + i * 30));

  ctx.font = `700 22px ${UI_FONT}`;
  ctx.fillStyle = `rgba(120,255,190,${0.55 + 0.45 * pulse})`;
  ctx.shadowColor = '#5dff8f';
  ctx.shadowBlur = 16;
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', w / 2, h * 0.5 + 216);
  ctx.shadowBlur = 0;

  ctx.font = `500 13px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(150,165,220,0.6)';
  ctx.fillText('an original build for make.fun · best-kart-racer-game-20261222-1600', w / 2, h - 26);
  ctx.textAlign = 'left';
}

export function drawCountdown(ctx, w, h, remain, time) {
  ctx.textAlign = 'center';
  if (remain > 0) {
    const num = Math.ceil(remain);
    const p = remain - Math.floor(remain); // 1 → 0 within the current second
    const scale = 1 + 0.8 * p;
    const colors = { 3: '#ff5d5d', 2: '#ffb020', 1: '#ffe14d' };
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    ctx.scale(scale, scale);
    ctx.font = `900 120px ${UI_FONT}`;
    ctx.globalAlpha = 0.35 + 0.65 * p;
    ctx.fillStyle = colors[num] ?? '#ffe14d';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 40;
    ctx.fillText(String(num), 0, 40);
    ctx.restore();
  } else {
    const pulse = 1 + Math.sin(time * 30) * 0.04;
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    ctx.scale(pulse, pulse);
    ctx.font = `900 110px ${UI_FONT}`;
    ctx.fillStyle = '#5dff8f';
    ctx.shadowColor = '#5dff8f';
    ctx.shadowBlur = 46;
    ctx.fillText('GO!', 0, 38);
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(3,4,12,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = `800 54px ${UI_FONT}`;
  ctx.fillStyle = '#cfe0ff';
  ctx.shadowColor = '#25e8ff';
  ctx.shadowBlur = 22;
  ctx.fillText('PAUSED', w / 2, h / 2 - 8);
  ctx.shadowBlur = 0;
  ctx.font = `600 17px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(170,185,235,0.85)';
  ctx.fillText('P or ESC to resume · R to restart', w / 2, h / 2 + 34);
  ctx.textAlign = 'left';
}

export function drawResults(ctx, w, h, world) {
  ctx.fillStyle = 'rgba(3,4,12,0.55)';
  ctx.fillRect(0, 0, w, h);
  const pw = 620;
  const ph = 400;
  const px = (w - pw) / 2;
  const py = (h - ph) / 2;
  panel(ctx, px, py, pw, ph);

  const standings = world.standings();
  const player = world.karts[0];
  const playerPlace = standings.indexOf(player) + 1;

  ctx.textAlign = 'center';
  ctx.font = `800 40px ${UI_FONT}`;
  if (playerPlace === 1) {
    ctx.fillStyle = '#ffd23d';
    ctx.shadowColor = '#ffd23d';
    ctx.shadowBlur = 26;
    ctx.fillText('VICTORY — P1', w / 2, py + 62);
  } else {
    ctx.fillStyle = '#cfe0ff';
    ctx.shadowColor = '#25e8ff';
    ctx.shadowBlur = 18;
    ctx.fillText(`FINISHED P${playerPlace}`, w / 2, py + 62);
  }
  ctx.shadowBlur = 0;

  ctx.font = `600 20px ${MONO_FONT}`;
  standings.forEach((kart, i) => {
    const y = py + 116 + i * 40;
    const rowX = px + 60;
    ctx.textAlign = 'left';
    ctx.font = `800 22px ${MONO_FONT}`;
    ctx.fillStyle = i === 0 ? '#ffd23d' : 'rgba(190,205,255,0.8)';
    ctx.fillText(`${i + 1}`, rowX, y);
    ctx.font = `700 22px ${UI_FONT}`;
    ctx.fillStyle = kart.spec.color;
    ctx.fillText(kart.isPlayer ? `${kart.spec.name} (YOU)` : kart.spec.name, rowX + 46, y);
    ctx.textAlign = 'right';
    ctx.font = `600 18px ${MONO_FONT}`;
    ctx.fillStyle = 'rgba(200,215,255,0.85)';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : '— racing —', px + pw - 60, y);
  });

  ctx.textAlign = 'center';
  ctx.font = `600 16px ${MONO_FONT}`;
  ctx.fillStyle = 'rgba(150,165,220,0.8)';
  const best = player.bestLap ? formatTime(player.bestLap) : '--:--.--';
  ctx.fillText(`your best lap: ${best}   ·   laps: ${LAPS_TOTAL}   ·   karts: ${world.karts.length}`, w / 2, py + ph - 52);
  ctx.font = `700 17px ${UI_FONT}`;
  ctx.fillStyle = 'rgba(120,255,190,0.9)';
  ctx.fillText('PRESS R TO RACE AGAIN', w / 2, py + ph - 24);
  ctx.textAlign = 'left';
}