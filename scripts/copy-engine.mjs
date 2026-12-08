// Copies the Stockfish 19 lite single-threaded engine from node_modules into public/engine/.
// Runs on `npm install` (postinstall) and before every build.
// If the expected Stockfish 19 files are missing, fail loudly instead of falling back to another version.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = join(root, 'node_modules', 'stockfish');
const binDir = join(pkgDir, 'bin');
const outDir = join(root, 'public', 'engine');
const FILES = ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'];

const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
if (!String(pkg.version).startsWith('19.')) {
  console.error(`[copy-engine] Expected stockfish 19.x, found ${pkg.version}. Stopping.`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
for (const f of FILES) {
  const src = join(binDir, f);
  if (!existsSync(src)) {
    console.error(`[copy-engine] Missing ${src}. The Stockfish 19 lite-single build is required.`);
    process.exit(1);
  }
  copyFileSync(src, join(outDir, f));
}
copyFileSync(join(pkgDir, 'Copying.txt'), join(root, 'public', 'engine', 'COPYING-stockfish.txt'));
console.log(`[copy-engine] Copied Stockfish ${pkg.version} lite-single into public/engine/`);

// Maia-2 model (converted once; see scripts/maia2/README.md). ORT's wasm is bundled by Vite.
if (!existsSync(join(outDir, 'maia2', 'maia2-blitz.onnx'))) {
  console.error('[copy-engine] Missing public/engine/maia2/maia2-blitz.onnx (see scripts/maia2/README.md).');
  process.exit(1);
}
