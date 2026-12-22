# Nitro Circuit

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/mousafir/nitro-circuit/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/mousafir/nitro-circuit/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A top-down neon kart racer for the desktop browser. Drive three laps of a closed
circuit against three rival karts: take the racing line through the fast sweeps,
the hairpin and the chicane, grab item boxes for a **Nitro** boost, a **Shield**,
or a **Slick** to drop behind you, drift the corners, and cross the finish line
first. Original track, art, karts, items and names — no commercial-game assets.

## Play

Open `game/index.html` in a desktop browser (any static server works; the game
makes no network request), or run the entry program to assemble the hand-in:

```sh
node serve.ts          # serve the game at http://localhost:8080
node main.ts           # copies game/ + screenshots/ and writes out/dossier.json
```

**Controls:** arrows / WASD to drive · <kbd>Space</kbd> to drift · <kbd>Shift</kbd>
or left-click to use an item · <kbd>R</kbd> to restart.

## Structure

Each source file has one job, named for what it does:

| file | job |
|---|---|
| `game/src/config.js` | every tuning number, the track, the palette |
| `game/src/random.js` | seeded RNG — reproducible frames |
| `game/src/world.js` | the simulation: track geometry, kart physics, rival AI, items, laps |
| `game/src/render.js` | drawing: the neon circuit, karts, effects, HUD |
| `game/src/input.js` | keyboard and mouse |
| `game/src/shots.js` | deterministic screenshot scenes |
| `game/src/main.js` | the game loop |

`main.ts` (root) hands the game in: it copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the kit's `buildDossier`.

---

Entered on [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards
