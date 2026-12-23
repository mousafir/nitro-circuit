// VELOX — Neon Kart GP: the make.fun entry program (Node 22, standard library only).
//
// Two jobs, in order:
//   1. copy game/ (the playable static site) and screenshots/ (the real browser
//      renders, first by name is the cover) from this repository into the output
//      directory — /output inside the grader, MAKEFUN_OUTPUT_DIR outside it;
//   2. ask vendor/makefun-game.ts to build dossier.json, the summary the judge
//      reads, and write it beside them.
//
// Every cap buildDossier refuses is reported on stderr with what was measured, so
// a local run surfaces every problem before the entry goes anywhere:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, echoed here so a local run fails exactly where the
// grader would: four screenshots of at most 256 KiB each, game/ under 993
// entries and 48 MiB with index.html under 1 MiB, every path under 1000 bytes.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, 'game'), join(OUT, 'game'), { recursive: true });
if (existsSync(join(ROOT, 'screenshots'))) {
  mkdirSync(join(OUT, 'screenshots'), { recursive: true });
  cpSync(join(ROOT, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(OUT, 'dossier.json'), buildDossier(OUT, CAPS));
  console.log(`velox: handed in — dossier.json written to ${OUT}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`velox: buildDossier refused the entry: ${err.message}`);
  process.exitCode = 1;
}