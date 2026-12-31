import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { Chess } from 'chess.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataPath = path.join(rootDir, 'src', 'data', 'kibitzPositions.ts');

const source = fs.readFileSync(dataPath, 'utf8');
const transpiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});

const moduleUrl = `data:text/javascript;base64,${Buffer.from(transpiled.outputText).toString('base64')}`;
const mod = await import(moduleUrl);
const positions = mod.KIBITZ_POSITIONS;

if (!Array.isArray(positions) || positions.length < 10) {
  throw new Error(`Expected >= 10 kibitz positions, got ${positions?.length}`);
}

const seenIds = new Set();
for (const pos of positions) {
  if (seenIds.has(pos.id)) {
    throw new Error(`Duplicate kibitz position id: ${pos.id}`);
  }
  seenIds.add(pos.id);

  let chess;
  try {
    chess = new Chess(pos.fen);
  } catch (err) {
    throw new Error(`[${pos.id}] Invalid FEN "${pos.fen}": ${err.message}`);
  }

  if (chess.turn() !== pos.sideToMove) {
    throw new Error(
      `[${pos.id}] sideToMove (${pos.sideToMove}) does not match FEN turn (${chess.turn()})`,
    );
  }

  const checkLegal = (san, label) => {
    const copy = new Chess(pos.fen);
    const res = copy.move(san);
    if (!res) {
      throw new Error(`[${pos.id}] Illegal ${label}: "${san}" in FEN ${pos.fen}`);
    }
  };

  checkLegal(pos.actualMove, 'actualMove');
  checkLegal(pos.engineBestMove, 'engineBestMove');

  if (!Array.isArray(pos.humanCandidates) || pos.humanCandidates.length !== 3) {
    throw new Error(`[${pos.id}] Expected exactly 3 humanCandidates`);
  }

  const likelihoodSum = pos.humanCandidates.reduce((acc, c) => acc + c.likelihood, 0);
  if (likelihoodSum !== 100) {
    throw new Error(
      `[${pos.id}] humanCandidates likelihoods must sum to 100 (got ${likelihoodSum})`,
    );
  }

  for (const cand of pos.humanCandidates) {
    checkLegal(cand.move, `humanCandidate "${cand.move}"`);
  }

  if (!pos.humanCandidates.some((c) => c.move === pos.actualMove)) {
    throw new Error(`[${pos.id}] actualMove "${pos.actualMove}" missing from humanCandidates`);
  }

  if (Array.isArray(pos.replayLine)) {
    const replay = new Chess(pos.fen);
    for (const san of pos.replayLine) {
      const moved = replay.move(san);
      if (!moved) {
        throw new Error(`[${pos.id}] Illegal replayLine move "${san}"`);
      }
    }
  }
}

console.log(`Verified ${positions.length} Kibitz championship positions (FEN, turn, legal moves, likelihood sums = 100).`);
