// Lantern Vale Curling entrypoint: hands the static game, its screenshots
// and the make.fun dossier to the grader output directory. Deterministic:
// two runs over the same repository write byte-identical output.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

// Caps from the competition rules: dossier text 160 KiB, at most 4
// screenshots of 256 KiB, game/ at most 993 entries and 48 MiB.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function requireDirectory(name: string): string {
  const path = join(repoRoot, name);
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    throw new Error(`entry is missing its ${name}/ directory`);
  }
  return path;
}

function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  chmodSync(to, 0o755);
  let files = 0;
  for (const entry of readdirSync(from, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.')) continue;
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) files += copyTree(source, target);
    else if (entry.isFile()) {
      cpSync(source, target);
      chmodSync(target, 0o644);
      files++;
    }
  }
  return files;
}

function main(): void {
  const gameDir = requireDirectory('game');
  const shotsDir = requireDirectory('screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) {
    throw new Error('game/index.html is missing');
  }
  // The grader's /output is a mount point this program may not remove,
  // rename or chmod: clear only the entries inside it.
  mkdirSync(outputDir, { recursive: true });
  for (const entry of readdirSync(outputDir)) {
    rmSync(join(outputDir, entry), { recursive: true, force: true });
  }
  const gameFiles = copyTree(gameDir, join(outputDir, 'game'));
  const shotFiles = copyTree(shotsDir, join(outputDir, 'screenshots'));
  const dossier = buildDossier(outputDir, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  chmodSync(join(outputDir, 'dossier.json'), 0o644);
  console.log(`Lantern Vale Curling: ${gameFiles} game files, ${shotFiles} screenshots, dossier ${dossier.length} bytes -> ${outputDir}`);
}

main();
