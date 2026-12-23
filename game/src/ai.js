// VELOX — rival drivers: look-ahead steering, corner braking, drift use,
// item tactics and a light rubber-band that keeps the pack close but beatable.
// Each rival keeps its own personality; nobody reads the player's inputs.

import { clamp, angleDiff, TAU } from './util.js';
import { pointAt, tangentAt, TRACK_POINTS } from './track.js';

// Indexed by kart index (0 = the human player, who has no persona).
export const AI_PERSONALITIES = [
  null,
  { look: 10, grip: 0.93, aggression: 1.0, itemSkill: 0.85, top: 0.99 },  // DUST — quick and honest
  { look: 12, grip: 0.88, aggression: 1.08, itemSkill: 0.55, top: 0.97 }, // RAZOR — bold, loose
  { look: 9, grip: 0.96, aggression: 0.92, itemSkill: 0.7, top: 0.955 },  // NOVA — smooth and safe
];

const COAST_INPUT = { throttle: 0, brake: 0.25, steer: 0, drift: false, useItem: false };

export class AiDriver {
  constructor(kart, world) {
    this.kart = kart;
    this.persona = AI_PERSONALITIES[kart.index];
    this.rng = world.rng;
    this.itemTimer = 1.5 + world.rng() * 2.5;
    this.wobble = world.rng() * TAU;
  }

  update(dt, world) {
    const kart = this.kart;
    if (kart.finished) return COAST_INPUT;

    // --- look-ahead target on the racing line ---
    const speed = kart.speed;
    const lookAhead = Math.round(this.persona.look * (0.7 + speed / 520));
    const tp = pointAt(kart.progressIdx + lookAhead);

    // dodge slicks: bias the steering away from any oil close ahead
    let dodge = 0;
    const cos = Math.cos(kart.angle);
    const sin = Math.sin(kart.angle);
    for (const slick of world.itemField.slicks) {
      const dx = slick.x - kart.x;
      const dy = slick.y - kart.y;
      const fwd = dx * cos + dy * sin;
      const lat = -dx * sin + dy * cos;
      if (fwd > 10 && fwd < 170 && Math.abs(lat) < 60) {
        dodge += (lat > 0 ? -1 : 1) * (1 - fwd / 170);
      }
    }
    dodge = clamp(dodge, -1, 1);

    // --- steering: proportional toward the target, plus dodge and lane wobble ---
    const toTarget = Math.atan2(tp[1] - kart.y, tp[0] - kart.x);
    let steer = angleDiff(kart.angle, toTarget) * 2.2 * this.persona.grip + dodge * 0.8;
    this.wobble += dt * 1.7;
    steer += Math.sin(this.wobble) * 0.06;
    steer = clamp(steer, -1, 1);

    // --- corner speed: how sharp the road gets ahead ---
    const farIdx = kart.progressIdx + Math.round(lookAhead * 1.6);
    const t0 = tangentAt(kart.progressIdx);
    const t1 = tangentAt(farIdx);
    const curvature = Math.abs(angleDiff(Math.atan2(t0[1], t0[0]), Math.atan2(t1[1], t1[0])));
    const cornerSpeed = (300 + 260 * (1 - clamp(curvature / 1.5, 0, 1))) * this.persona.aggression;
    const throttle = speed < cornerSpeed ? 1 : 0.15;
    const brake = speed > cornerSpeed * 1.25 ? 0.7 : 0;

    // --- rubber-band: close gaps a little, never hand out wins ---
    const gap = world.playerProgress - (kart.lap * TRACK_POINTS + kart.progressIdx);
    const band = clamp(gap / 600, -0.05, 0.07);
    kart.topSpeedFactor = this.persona.top * (1 + band);

    // --- drift through big corners at speed (charges the same mini-turbo) ---
    const drift = curvature > 0.55 && speed > 300 && Math.abs(steer) > 0.3;

    // --- items: wait out a cooldown, then decide with personal skill ---
    let useItem = false;
    if (kart.hasItem) {
      this.itemTimer -= dt;
      if (this.itemTimer <= 0 && this.rng() < 0.5) {
        useItem = true;
        this.itemTimer = 2 + this.rng() * 3;
      }
    }

    return { throttle, brake, steer, drift, useItem };
  }
}