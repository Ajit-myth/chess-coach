import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'node_modules', 'stockfish', 'src');
const outDir = path.join(root, 'public', 'stockfish');

fs.mkdirSync(outDir, { recursive: true });

const files = fs.readdirSync(srcDir);
const liteSingleJs = files.find(
  (f) => /^stockfish-.*lite-single-.*\.js$/.test(f),
);
const liteSingleWasm = files.find(
  (f) => /^stockfish-.*lite-single-.*\.wasm$/.test(f),
);

if (!liteSingleJs || !liteSingleWasm) {
  throw new Error(
    `Could not locate single-threaded lite Stockfish WASM build in ${srcDir}. Found: ${files.join(', ')}`,
  );
}

fs.copyFileSync(
  path.join(srcDir, liteSingleJs),
  path.join(outDir, 'stockfish.js'),
);
fs.copyFileSync(
  path.join(srcDir, liteSingleWasm),
  path.join(outDir, 'stockfish.wasm'),
);

const wasmSizeMb = (
  fs.statSync(path.join(outDir, 'stockfish.wasm')).size /
  (1024 * 1024)
).toFixed(2);
console.log(
  `Synced Stockfish WASM worker: ${liteSingleJs} + ${liteSingleWasm} (${wasmSizeMb} MB) -> public/stockfish/`,
);
