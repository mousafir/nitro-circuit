// VELOX — one particle pool for every effect: drift sparks, boost flames,
// pickup bursts, impact dust, dirt spray, spin-outs, shield flashes, confetti.
// Plain squares with alpha fade — cheap enough to run everywhere, bright enough
// to read as neon.

import { TAU } from './util.js';

const MAX_PARTICLES = 700;

export class ParticleField {
  constructor() {
    this.list = [];
  }

  spawn(x, y, vx, vy, life, size, color, drag = 2, glow = false) {
    if (this.list.length >= MAX_PARTICLES) this.list.shift();
    this.list.push({ x, y, vx, vy, life, max: life, size, color, drag, glow });
  }

  driftSparks(kart) {
    if (Math.random() > 0.7) return;
    const cos = Math.cos(kart.angle);
    const sin = Math.sin(kart.angle);
    const side = (Math.random() - 0.5) * 16;
    const x = kart.x - cos * 14 - sin * side;
    const y = kart.y - sin * 14 + cos * side;
    // the charge decides the colour: white-blue → cyan → gold
    const hot = kart.driftCharge > 1.1;
    const warm = kart.driftCharge > 0.5;
    const color = hot ? '#ffd23d' : warm ? '#59d7ff' : '#8fa3ff';
    this.spawn(
      x, y,
      -kart.vx * 0.15 + (Math.random() - 0.5) * 90,
      -kart.vy * 0.15 + (Math.random() - 0.5) * 90,
      0.35, hot ? 3 : 2, color, 3, hot,
    );
  }

  boostFlame(kart) {
    const cos = Math.cos(kart.angle);
    const sin = Math.sin(kart.angle);
    for (let i = 0; i < 2; i++) {
      const spread = (Math.random() - 0.5) * 40;
      this.spawn(
        kart.x - cos * 18 - sin * spread * 0.2,
        kart.y - sin * 18 + cos * spread * 0.2,
        -cos * (140 + Math.random() * 120) - sin * spread,
        -sin * (140 + Math.random() * 120) + cos * spread,
        0.22 + Math.random() * 0.15, 3.5,
        Math.random() < 0.5 ? '#ff9d2e' : '#59d7ff', 2.5, true,
      );
    }
  }

  boostBurst(kart) {
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * TAU;
      const sp = 120 + Math.random() * 220;
      this.spawn(kart.x, kart.y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.4 + Math.random() * 0.3, 3, i % 2 ? '#59d7ff' : '#ffd23d', 2.5, true);
    }
  }

  dirtSpray(kart) {
    if (Math.random() > 0.5) return;
    const a = Math.random() * TAU;
    this.spawn(kart.x, kart.y, Math.cos(a) * 60, Math.sin(a) * 60 - 30,
      0.5, 3, Math.random() < 0.5 ? '#6b5a3e' : '#4a4f66', 2);
  }

  pickupBurst(x, y, color) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      const sp = 90 + Math.random() * 160;
      this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.45 + Math.random() * 0.25, 2.5, i % 3 ? color : '#eaffff', 2.5, true);
    }
  }

  impact(x, y) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * TAU;
      const sp = 60 + Math.random() * 140;
      this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.3 + Math.random() * 0.2, 2.5, i % 2 ? '#cfd6ff' : '#8fa3ff', 3);
    }
  }

  spinBurst(kart) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU;
      const sp = 40 + Math.random() * 120;
      this.spawn(kart.x, kart.y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.6 + Math.random() * 0.4, 3, i % 2 ? '#7a5cff' : '#2a2440', 2);
    }
  }

  shieldUp(kart) {
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      this.spawn(kart.x + Math.cos(a) * 26, kart.y + Math.sin(a) * 26,
        Math.cos(a) * 40, Math.sin(a) * 40, 0.5, 2.5, kart.spec.accent, 2, true);
    }
  }

  shieldBreak(kart) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU;
      const sp = 80 + Math.random() * 160;
      this.spawn(kart.x, kart.y, Math.cos(a) * sp, Math.sin(a) * sp,
        0.35, 2.5, '#eaffff', 2.5, true);
    }
  }

  confetti(x, y, n, rng) {
    const colors = ['#25e8ff', '#ff2d95', '#ffd23d', '#9dff3d', '#b9a6ff'];
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU;
      const sp = 60 + rng() * 260;
      this.spawn(x + (rng() - 0.5) * 60, y + (rng() - 0.5) * 40,
        Math.cos(a) * sp, Math.sin(a) * sp - 120,
        1.6 + rng() * 1.8, 3 + rng() * 2.5, colors[Math.floor(rng() * colors.length)], 1.2);
    }
  }

  update(dt) {
    const out = [];
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      out.push(p);
    }
    this.list = out;
  }

  draw(ctx) {
    for (const p of this.list) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a * (p.glow ? 0.9 : 0.7);
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + a * 0.5);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }
}