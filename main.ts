// Saltmarsh Atlas — The Tidebound Courier (make.fun best-open-world-game entry).
//
// The game is the game/ folder beside this file: plain static files a desktop
// browser loads offline (game/index.html plus an ES module under game/src/,
// no library, no network, no image or audio assets — the valley, its people
// and its sound are all procedural). This program hands the entry in: it
// copies game/ and screenshots/ to the output directory (/output in the
// grader, MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the
// vendored make.fun library, so the dossier matches what the scorer
// recomputes.
//
// Play locally:  node serve.ts        then open http://localhost:8080
// Hand in locally: mkdir -p /tmp/atlas-out && MAKEFUN_OUTPUT_DIR=/tmp/atlas-out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: dossier text budget, at most 4
// screenshots of at most 256 KiB each, and the game tree limits that keep
// /output in bounds.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

function summarise(): string {
  const shots = readdirSync(join(out, 'screenshots')).sort();
  const shotInfo = shots
    .map((name) => `${name} (${Math.round(statSync(join(out, 'screenshots', name)).size / 1024)} KiB)`)
    .join(', ');
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  return [
    'Saltmarsh Atlas handed in:',
    `  game/        -> ${join(out, 'game')}`,
    `  screenshots/ -> ${shotInfo}`,
    `  dossier.json -> ${dossierBytes} bytes`,
  ].join('\n');
}

copyEntry();
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(summarise());
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
