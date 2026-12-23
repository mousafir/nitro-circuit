// VELOX — item boxes and their cargo: Nitro (boost), Aegis (shield) and Slime
// (an oil slick that spins anyone who touches it). Boxes glow, bob and respawn;
// slicks persist until they dry out. Everything is drawn in world space.

import { TAU, clamp } from './util.js';
import { ITEM_BOX_SPOTS } from './track.js';
import { pickWeighted } from './rng.js';

const ITEM_TABLE = [
  ['nitro', 45],
  ['slime', 30],
  ['aegis', 25],
];

export class ItemField {
  constructor(world) {
    this.world = world;
    this.boxes = ITEM_BOX_SPOTS.map(([x, y]) => ({
      x, y, active: true, respawn: 0, spin: world.rng() * TAU,
    }));
    this.slicks = [];
  }

  reset() {
    for (const b of this.boxes) {
      b.active = true;
      b.respawn = 0;
    }
    this.slicks.length = 0;
  }

  rollFor(kart) {
    kart.hasItem = pickWeighted(this.world.rng, ITEM_TABLE);
    if (!kart.isPlayer) kart.itemTimer = 1.2 + this.world.rng() * 2.8;
    this.world.particles.pickupBurst(kart.x, kart.y, kart.spec.color);
    this.world.sound.pickup();
  }

  use(kart) {
    const item = kart.hasItem;
    if (!item) return;
    kart.hasItem = null;
    const w = this.world;
    if (item === 'nitro') {
      kart.boostTime = Math.min(kart.boostTime + 2.2, 2.6);
      w.particles.boostBurst(kart);
      w.sound.boost();
    } else if (item === 'aegis') {
      kart.shieldTime = 6;
      w.particles.shieldUp(kart);
      w.sound.shield();
    } else {
      // slime: drop it behind the kart
      const cos = Math.cos(kart.angle);
      const sin = Math.sin(kart.angle);
      this.slicks.push({ x: kart.x - cos * 34, y: kart.y - sin * 34, life: 18 });
      if (this.slicks.length > 10) this.slicks.shift();
      w.sound.plip();
    }
  }

  update(dt) {
    const w = this.world;
    for (const b of this.boxes) {
      b.spin += dt * 1.6;
      if (!b.active) {
        b.respawn -= dt;
        if (b.respawn <= 0) b.active = true;
        continue;
      }
      for (const kart of w.karts) {
        if (kart.hasItem || kart.finished) continue;
        const dx = kart.x - b.x;
        const dy = kart.y - b.y;
        if (dx * dx + dy * dy < 38 * 38) {
          b.active = false;
          b.respawn = 6;
          this.rollFor(kart);
          break;
        }
      }
    }
    for (let i = this.slicks.length - 1; i >= 0; i--) {
      const s = this.slicks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.slicks.splice(i, 1);
        continue;
      }
      for (const kart of w.karts) {
        if (kart.spinTime > 0) continue;
        const dx = kart.x - s.x;
        const dy = kart.y - s.y;
        if (dx * dx + dy * dy < 26 * 26) kart.applySpin(w);
      }
    }
  }

  draw(ctx, time) {
    // slicks first — they live on the asphalt, under everything
    for (const s of this.slicks) {
      const a = clamp(s.life / 3, 0, 1);
      ctx.globalAlpha = 0.8 * a;
      ctx.fillStyle = '#0a0714';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 24, 17, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.5 * a;
      ctx.strokeStyle = '#7a5cff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, 24, 17, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.25 * a;
      ctx.fillStyle = '#b9a6ff';
      ctx.beginPath();
      ctx.ellipse(s.x - 6, s.y - 4, 8, 4, -0.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // boxes: spinning, bobbing glowing diamonds
    for (const b of this.boxes) {
      if (!b.active) continue;
      const bob = Math.sin(time * 2.4 + b.spin) * 3;
      ctx.save();
      ctx.translate(b.x, b.y + bob);
      ctx.rotate(b.spin);
      ctx.shadowColor = '#59d7ff';
      ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(89,215,255,0.25)';
      ctx.strokeStyle = '#59d7ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(11, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#eaffff';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
}