// NITRO CIRCUIT — every tuning number, the track, and the palette in one place.
// The world is a fixed logical area; the renderer scales it to the window, so no
// gameplay rule below depends on the screen size. Units are pixels and seconds.

export const GAME = { name: "NITRO CIRCUIT", laps: 3 };

// Logical playfield the camera shows; the track is larger and the camera follows
// the player, so the world extends well beyond this.
export const VIEW = { width: 1280, height: 720 };

// Fixed simulation step: 60 updates a second regardless of display rate.
export const STEP = 1 / 60;

// The circuit's centreline, a closed loop of waypoints (x, y) in world pixels.
// Karts race along it; the road is ROAD.halfWidth wide around this line. The
// shape has fast sweeps, a tight hairpin and a chicane — a racing line exists
// and rewards learning it.
export const TRACK = {
  halfWidth: 62,
  points: [
    [400, 300], [900, 260], [1400, 320], [1750, 520], [1780, 850],
    [1600, 1080], [1250, 1120], [1050, 980], [820, 1000], [700, 1180],
    [420, 1220], [220, 1050], [180, 750], [260, 480],
  ],
};

// Kart physics. accel/topSpeed are along the heading; grip is how hard the kart
// turns at speed; drift trades grip for a sharper angle and keeps momentum.
export const KART = {
  width: 26, length: 44,
  accel: 520, topSpeed: 460, reverse: 150,
  brake: 700, friction: 320,
  grip: 3.4, driftGrip: 1.5, turnRate: 3.0,
  offRoadGrip: 0.55, offRoadTop: 0.5,
  driftMinSpeed: 150, // drifting only bites above this speed
  spinTime: 1.1,      // a hit spins you exactly once, for this long
  respawnGrace: 1.2,
};

export const AI = {
  topSpeed: [430, 415, 400],     // per-grid-slot speed, so the field spreads out
  rubber: 0.12,                  // mild catch-up toward the player
  lineNoise: 26,                 // each AI prefers its own slightly different line
  reaction: 0.25,
};

// Item boxes sit at these track fractions (0..1 along the centreline). Driving
// through one grants a random item; items are used with Shift or the mouse.
export const ITEM_BOXES = [0.12, 0.34, 0.58, 0.81];

export const ITEMS = {
  boost:  { label: "Nitro",  weight: 40, speed: 1.65, time: 1.4 },
  shield: { label: "Shield", weight: 30, time: 5.0 },
  slick:  { label: "Slick",  weight: 30, },
};

// Checkpoints: fractions along the centreline a kart must cross in order for a
// lap to count. The finish line is checkpoint 0.
export const CHECKPOINTS = [0.0, 0.25, 0.5, 0.75];

export const PALETTE = {
  bg: "#070912", bg2: "#0b0f1e",
  road: "#141a2e", roadEdge: "#2a3554",
  grass: "#0a0e1a",
  neonA: "#00e5ff", neonB: "#ff2fb9", neonC: "#ffd23f", neonD: "#7c5cff",
  text: "#eaf2ff", muted: "#7a86a8",
  finish: "#f2f6ff",
};

// Distinct by colour (criterion ④): player first, then rivals.
export const KART_COLORS = ["#00e5ff", "#ff2fb9", "#ffd23f", "#7c5cff", "#4dff88"];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

// Where the best lap is kept between visits (this browser only).
export const BEST_KEY = "nitro-circuit.best";
