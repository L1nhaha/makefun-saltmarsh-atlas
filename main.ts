// Saltmarsh Atlas — The Tidebound Courier (make.fun open-world entry).
//
// The playable game lives in game/: static files a desktop browser loads
// offline, with no library, network or asset downloads. Terrain, people
// and sound are all procedural. This entrypoint hands the work in: it
// copies game/ and screenshots/ into the output directory and writes
// dossier.json with the vendored make.fun library, matching what the
// scorer recomputes.
//
// Local play:    node serve.ts   then open http://localhost:8080
// Local hand-in: MAKEFUN_OUTPUT_DIR=/tmp/atlas-out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// This bounty's caps: dossier text budget, up to four screenshots of at
// most 256 KiB each, and the game-tree limits that keep /output bounded.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageEntry(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  const shots = join(here, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outDir, 'screenshots'), { recursive: true });
  }
}

function report(): string {
  const shotNames = readdirSync(join(outDir, 'screenshots')).sort();
  const shotSummary = shotNames
    .map((name) => `${name} (${Math.round(statSync(join(outDir, 'screenshots', name)).size / 1024)} KiB)`)
    .join(', ');
  const dossierSize = statSync(join(outDir, 'dossier.json')).size;
  return [
    'Saltmarsh Atlas handed in:',
    `  game/        -> ${join(outDir, 'game')}`,
    `  screenshots/ -> ${shotSummary}`,
    `  dossier.json -> ${dossierSize} bytes`,
  ].join('\n');
}

stageEntry();
try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(report());
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier refused: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
