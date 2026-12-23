// VELOX — the karts themselves: an arcade grip model with drift charging,
// boost, shield and spin-out. One class drives the player and every rival;
// the AI (ai.js) and the screenshot scenes just feed it different inputs.

import { clamp, TAU } from './util.js';
import { isOnTrack, sectorOf } from './track.js';

export const LAPS_TOTAL = 3;

export const KART_SPECS = [
  { name: 'COMET', color: '#25e8ff', accent: '#9df6ff' },
  { name: 'DUST', color: '#ff2d95', accent: '#ff9ccd' },
  { name: 'RAZOR', color: '#ffb020', accent: '#ffd98a' },
  { name: 'NOVA', color: '#9dff3d', accent: '#d2ffab' },
];

const BASE_TOP_SPEED = 520; // px/s on asphalt
const OFF_TRACK_FACTOR = 0.42;
const ENGINE = 430;
const BRAKE = 620;
const REVERSE_TOP = 170;
const DRAG = 0.7;
const OFF_TRACK_DRAG = 1.8;
const TURN_RATE = 2.35;
const GRIP = 9;
const DRIFT_GRIP = 3.2;
const DRIFT_KICK = 210;

export class Kart {
  constructor(specIndex) {
    this.spec = KART_SPECS[specIndex];
    this.index = specIndex;
    this.isPlayer = specIndex === 0;
    this.trail = [];
    this.reset();
  }

  reset() {
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.vx = 0;
    this.vy = 0;
    this.steerVisual = 0;
    this.drifting = false;
    this.wasDrifting = false;
    this.driftCharge = 0;
    this.boostTime = 0;
    this.shieldTime = 0;
    this.spinTime = 0;
    this.spinDir = 1;
    this.offTrack = false;
    this.hasItem = null;
    this.itemTimer = 0;
    this.topSpeedFactor = 1;
    this.lap = 0;
    this.seen = 0;
    this.lastSector = 7;
    this.progressIdx = 0;
    this.finished = false;
    this.finishTime = 0;
    this.place = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.bestLap = 0;
    this.trail.length = 0;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  placeOnGrid(slot) {
    this.x = slot.x;
    this.y = slot.y;
    this.angle = slot.angle;
    this.vx = 0;
    this.vy = 0;
    this.progressIdx = slot.index;
    this.lastSector = sectorOf(slot.index);
  }

  update(dt, input, world) {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    // signed speed along the heading, and the lateral (slip) component
    const fwd = this.vx * cos + this.vy * sin;
    const latX = this.vx - fwd * cos;
    const latY = this.vy - fwd * sin;

    const spinning = this.spinTime > 0;
    if (spinning) this.spinTime -= dt;

    // --- engine, brakes, drag ---
    const boosting = this.boostTime > 0;
    if (boosting) this.boostTime -= dt;
    const top = BASE_TOP_SPEED * (boosting ? 1.5 : 1) * (this.offTrack ? OFF_TRACK_FACTOR : 1) * this.topSpeedFactor;
    let accel = 0;
    if (!spinning && input.throttle > 0) {
      accel += ENGINE * (boosting ? 1.9 : 1) * input.throttle;
      if (fwd > top) accel -= (fwd - top) * 4;
    }
    if (!spinning && input.brake > 0) {
      if (fwd > 12) accel -= BRAKE * input.brake;
      else if (fwd > -REVERSE_TOP) accel -= ENGINE * 0.5 * input.brake;
    }
    accel -= fwd * (this.offTrack ? OFF_TRACK_DRAG : DRAG);

    // --- drift: hold drift + steer at speed — less grip, more rotation, charge builds ---
    // hysteresis: once sliding, a wider speed window keeps the drift alive
    const canDrift = Math.abs(fwd) > (this.drifting ? 120 : 165);
    const wantDrift = !spinning && input.drift && Math.abs(input.steer) > 0.15 && canDrift;
    this.drifting = wantDrift;
    if (wantDrift) {
      this.driftCharge = Math.min(this.driftCharge + dt * (0.55 + 0.45 * Math.abs(input.steer)), 2);
    } else if (this.wasDrifting) {
      // release: cash the charge in as a burst of boost
      if (this.driftCharge > 0.5) {
        this.boostTime = Math.min(this.boostTime + 0.45 + this.driftCharge * 0.5, 1.7);
        world.particles.boostBurst(this);
        world.sound.boost();
      }
      this.driftCharge = 0;
    }
    this.wasDrifting = wantDrift;

    // --- steering ---
    let turn = 0;
    if (!spinning) {
      const speedFactor = clamp(Math.abs(fwd) / 230, 0, 1) * (fwd < -1 ? -1 : 1);
      turn = input.steer * TURN_RATE * speedFactor * (wantDrift ? 1.25 : 1);
      this.steerVisual += (input.steer * 0.5 - this.steerVisual) * Math.min(1, dt * 10);
    } else {
      turn = this.spinDir * 9;
      this.steerVisual = 0;
    }
    this.angle += turn * dt;

    // --- forces along the (new) heading, then bleed off lateral slip ---
    const nc = Math.cos(this.angle);
    const ns = Math.sin(this.angle);
    this.vx += nc * accel * dt;
    this.vy += ns * accel * dt;
    const grip = wantDrift ? DRIFT_GRIP : GRIP;
    this.vx -= latX * Math.min(1, grip * dt);
    this.vy -= latY * Math.min(1, grip * dt);
    if (wantDrift) {
      // drift kick: nudges the tail out while the charge builds
      this.vx += -ns * input.steer * DRIFT_KICK * dt * 0.5;
      this.vy += nc * input.steer * DRIFT_KICK * dt * 0.5;
      world.particles.driftSparks(this);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // --- surface, progress, timers ---
    this.offTrack = !isOnTrack(this.x, this.y, this.progressIdx);
    if (this.offTrack && this.speed > 120) world.particles.dirtSpray(this);
    world.registerProgress(this);
    if (this.shieldTime > 0) this.shieldTime -= dt;
    if (this.itemTimer > 0) this.itemTimer -= dt;

    // --- speed trail ---
    if (this.speed > 300) {
      this.trail.push([this.x, this.y]);
      if (this.trail.length > 16) this.trail.shift();
    } else if (this.trail.length > 0 && world.rng() < 0.35) {
      this.trail.shift();
    }

    // --- soft world walls keep karts near the circuit ---
    const B = world.bounds;
    if (this.x < B.minX) { this.x = B.minX; this.vx = Math.abs(this.vx) * 0.3; }
    if (this.x > B.maxX) { this.x = B.maxX; this.vx = -Math.abs(this.vx) * 0.3; }
    if (this.y < B.minY) { this.y = B.minY; this.vy = Math.abs(this.vy) * 0.3; }
    if (this.y > B.maxY) { this.y = B.maxY; this.vy = -Math.abs(this.vy) * 0.3; }
  }

  collideWith(other, world) {
    const dx = other.x - this.x;
    const dy = other.y - this.y;
    const d = Math.hypot(dx, dy);
    const minDist = 30;
    if (d >= minDist || d === 0) return;
    const nx = dx / d;
    const ny = dy / d;
    const push = (minDist - d) / 2;
    this.x -= nx * push;
    this.y -= ny * push;
    other.x += nx * push;
    other.y += ny * push;
    const rel = (other.vx - this.vx) * nx + (other.vy - this.vy) * ny;
    if (rel >= 0) return;
    const imp = -rel * 0.55;
    // a shielded kart barely flinches; the one without it gets bounced harder
    const m1 = this.shieldTime > 0 ? 0.55 : 1;
    const m2 = other.shieldTime > 0 ? 0.55 : 1;
    this.vx -= nx * imp * m1;
    this.vy -= ny * imp * m1;
    other.vx += nx * imp * m2;
    other.vy += ny * imp * m2;
    if (-rel > 110) {
      world.particles.impact((this.x + other.x) / 2, (this.y + other.y) / 2);
      world.shake(this.isPlayer || other.isPlayer ? 5 : 2);
      if (this.isPlayer || other.isPlayer) world.sound.thud();
    }
  }

  applySpin(world) {
    if (this.shieldTime > 0) {
      this.shieldTime = Math.max(0, this.shieldTime - 2.5);
      world.particles.shieldBreak(this);
      return;
    }
    if (this.spinTime > 0) return;
    this.spinTime = 1.05;
    this.spinDir = world.rng() < 0.5 ? -1 : 1;
    this.vx *= 0.35;
    this.vy *= 0.35;
    this.driftCharge = 0;
    this.wasDrifting = false;
    world.particles.spinBurst(this);
    world.sound.spin();
    if (this.isPlayer) world.shake(9);
  }

  draw(ctx, world, time) {
    // speed trail (world space)
    if (this.trail.length > 1) {
      ctx.beginPath();
      ctx.moveTo(this.trail[0][0], this.trail[0][1]);
      for (let i = 1; i < this.trail.length; i++) ctx.lineTo(this.trail[i][0], this.trail[i][1]);
      ctx.strokeStyle = this.spec.color;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(this.x, this.y);
    // underglow
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = this.spec.color;
    ctx.beginPath();
    ctx.ellipse(0, 4, 30, 20, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.ellipse(0, 3, 20, 13, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.rotate(this.angle);
    // wheels (fronts steer with the visual)
    ctx.fillStyle = '#0a0d18';
    for (const [wx, wy, front] of [[11, 10, 1], [11, -10, 1], [-12, 10, 0], [-12, -10, 0]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(this.steerVisual * 0.5);
      ctx.fillRect(-4.5, -2.5, 9, 5);
      ctx.restore();
    }
    // chassis: neon-edged arrow
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(7, 8.5);
    ctx.lineTo(-13, 9.5);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-13, -9.5);
    ctx.lineTo(7, -8.5);
    ctx.closePath();
    ctx.fillStyle = '#0e1226';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.spec.color;
    ctx.shadowColor = this.spec.color;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // rear wing
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = this.spec.color;
    ctx.fillRect(-18.5, -9, 3.5, 18);
    ctx.globalAlpha = 1;
    // cockpit + helmet
    ctx.beginPath();
    ctx.ellipse(-1, 0, 6, 4.6, 0, 0, TAU);
    ctx.fillStyle = '#060812';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-1, 0, 2.6, 0, TAU);
    ctx.fillStyle = this.spec.accent;
    ctx.fill();
    // nose lights
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(14, -3.4, 2.5, 1.8);
    ctx.fillRect(14, 1.6, 2.5, 1.8);
    // boost flame
    if (this.boostTime > 0) {
      const flick = 0.7 + world.rng() * 0.6;
      ctx.beginPath();
      ctx.moveTo(-18, -4);
      ctx.lineTo(-18 - 14 * flick, 0);
      ctx.lineTo(-18, 4);
      ctx.closePath();
      ctx.fillStyle = world.rng() < 0.5 ? '#ff9d2e' : '#59d7ff';
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // shield ring
    if (this.shieldTime > 0) {
      ctx.beginPath();
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -time * 40;
      ctx.arc(0, 0, 26, 0, TAU);
      ctx.strokeStyle = this.spec.accent;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // name tag
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = this.isPlayer ? '#cfefff' : this.spec.color;
    ctx.fillText(this.isPlayer ? 'YOU' : this.spec.name, this.x, this.y - 28);
    ctx.globalAlpha = 1;
  }
}