# VELOX — Neon Kart GP

An original top-down neon kart racer for the make.fun bounty
**[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600)**
(`best-kart-racer-game-20261222-1600`). Four karts, three laps, one glowing circuit —
the **Meridian Loop** — and a grab-bag of items decides who crosses the finish line first.

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/mousafir/nitro-circuit/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/mousafir/nitro-circuit/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

## What's in the box

- **A complete race**: starting grid, 3-2-1-GO countdown, 3 laps, checkpoint-validated
  lap counting (no shortcuts), a checkered finish you can cross first, and a results
  screen with finishing order, race times and best laps.
- **Track**: the hand-built *Meridian Loop* — a long main straight, a sweeping right,
  a chicane and a hairpin — rendered as neon-edged asphalt with a live minimap.
- **Karts**: you drive **COMET**; rivals **DUST**, **RAZOR** and **NOVA** each have
  their own personality (look-ahead, grip, nerve, item skill) and light rubber-banding,
  so a clean race is winnable but never a walkover.
- **Items**: glowing item boxes respawn around the circuit and hand out **Nitro**
  (boost), **Aegis** (shield) and **Slime** (oil slick that spins anyone who hits it).
- **Feel**: hold-drift to charge a mini-turbo (sparks change colour as it charges),
  boost flames, skid marks, screen shake, synthesized engine and SFX — all WebAudio,
  zero asset files, zero network requests.

## Controls

| Input | Action |
|---|---|
| `W` / `↑` | throttle |
| `S` / `↓` | brake / reverse |
| `A` `D` / `←` `→` | steer |
| `Shift` (hold, while turning) | drift — charges a boost you release when you let go |
| `Space` or left mouse button | use the item you picked up |
| `Enter` / click | start from the title screen |
| `P` / `Esc` | pause · `R` restart · `M` mute |

## Play it

The game is plain static files under [`game/`](game/) — no build step, no dependencies:

```sh
node serve.mjs          # then open http://localhost:8123/
```

Deterministic screenshot scenes (used for `screenshots/`, seeded and painted synchronously):

```
http://localhost:8123/?shot=title|grid|race|finish&seed=1
```

## Hand it in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` into the
output directory and writes `dossier.json` with `buildDossier` from the untouched kit
library `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

```
main.ts               entry program: copies the game in, writes the dossier
serve.mjs             tiny static server for local play-testing
game/index.html       the page a browser opens
game/src/*.js         ES modules: track, karts, AI, items, particles, audio, HUD, shots
screenshots/          4 real browser renders (the first by name is the cover)
vendor/makefun-game.ts  kit library, byte-for-byte unchanged
```

## License

[MIT](LICENSE) © 2026 mousafir. Game, art, code and sound are original work:
no commercial-game names, assets or music.