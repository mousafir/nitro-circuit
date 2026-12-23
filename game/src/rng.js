// VELOX — deterministic randomness. Screenshot scenes and AI quirks are seeded,
// so a given seed always produces the same frame.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// entries: [[value, weight], ...] — returns one value, weighted.
export function pickWeighted(rng, entries) {
  let total = 0;
  for (const entry of entries) total += entry[1];
  let roll = rng() * total;
  for (const entry of entries) {
    roll -= entry[1];
    if (roll <= 0) return entry[0];
  }
  return entries[entries.length - 1][0];
}