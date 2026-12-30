import { Chess } from 'chess.js';
import type { Color, Move, PieceSymbol, Square } from 'chess.js';
import type {
  CoachFeedEntry,
  CoachingTheme,
  EngineAnalysis,
  EngineLine,
  MoveQuality,
  ProgressiveHint,
  StrategyLab,
} from '../types/chess';

const CENTER_SQUARES: Square[] = ['d4', 'e4', 'd5', 'e5'];
const EXTENDED_CENTER: Square[] = [
  'c3', 'd3', 'e3', 'f3',
  'c4', 'd4', 'e4', 'f4',
  'c5', 'd5', 'e5', 'f5',
  'c6', 'd6', 'e6', 'f6',
];

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export interface CoachMoveInput {
  fenBefore: string;
  fenAfter: string;
  pgn: string;
  move: Move;
  playerColor: Color;
  analysisBefore: EngineAnalysis | null;
  analysisAfter: EngineAnalysis | null;
  activeLab?: StrategyLab | null;
  ply: number;
}

let serverGeminiConfigured: boolean | null = null;

function hasLocalDevGeminiKey(): boolean {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === 'string' && key.trim().length > 10;
}

export function hasGeminiApiKey(): boolean {
  return serverGeminiConfigured === true || hasLocalDevGeminiKey();
}

export async function detectGeminiCoachStatus(): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  ) {
    return hasGeminiApiKey();
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/coach', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) {
      serverGeminiConfigured = false;
      return hasLocalDevGeminiKey();
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      serverGeminiConfigured = false;
      return hasLocalDevGeminiKey();
    }

    const data = (await res.json()) as { configured?: boolean };
    serverGeminiConfigured = Boolean(data.configured);
    return serverGeminiConfigured || hasLocalDevGeminiKey();
  } catch {
    return hasLocalDevGeminiKey();
  }
}

export function formatEval(scoreCp: number, mate: number | null): string {
  if (mate !== null) {
    return mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`;
  }
  const pawns = scoreCp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/**
 * Converts centipawn score to winning percentage (Lichess logistic model),
 * then computes per-move accuracy (0..100).
 */
export function cpToWinPercent(cp: number): number {
  const clamped = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function computeMoveAccuracy(
  evalBeforeForMover: number,
  evalAfterForMover: number,
): number {
  const winBefore = cpToWinPercent(evalBeforeForMover);
  const winAfter = cpToWinPercent(evalAfterForMover);
  const winDrop = Math.max(0, winBefore - winAfter);
  const raw = 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

function squareCoords(sq: Square): { file: number; rank: number } {
  return {
    file: sq.charCodeAt(0) - 'a'.charCodeAt(0),
    rank: Number(sq[1]) - 1,
  };
}

function countMaterialAndPieces(chess: Chess): {
  nonKingCount: number;
  pawnsOnly: boolean;
} {
  let nonKingCount = 0;
  let hasMinorOrMajor = false;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      nonKingCount++;
      if (cell.type !== 'p') hasMinorOrMajor = true;
    }
  }
  return { nonKingCount, pawnsOnly: !hasMinorOrMajor && nonKingCount > 0 };
}

function findKingSquare(chess: Chess, color: Color): Square | null {
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

function hasDirectOpposition(chess: Chess): boolean {
  const wk = findKingSquare(chess, 'w');
  const bk = findKingSquare(chess, 'b');
  if (!wk || !bk) return false;
  const wc = squareCoords(wk);
  const bc = squareCoords(bk);
  const df = Math.abs(wc.file - bc.file);
  const dr = Math.abs(wc.rank - bc.rank);
  return (df === 0 && dr === 2) || (dr === 0 && df === 2);
}

function countCenterControl(chess: Chess, color: Color): number {
  let score = 0;
  for (const sq of CENTER_SQUARES) {
    const piece = chess.get(sq);
    if (piece && piece.color === color) score += 2;
    const attackers = chess.attackers(sq, color);
    score += attackers.length;
  }
  return score;
}

function countDevelopedMinors(chess: Chess, color: Color): number {
  const homeRank = color === 'w' ? '1' : '8';
  let developed = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (
        cell &&
        cell.color === color &&
        (cell.type === 'n' || cell.type === 'b') &&
        cell.square[1] !== homeRank
      ) {
        developed++;
      }
    }
  }
  return developed;
}

function findHangingPieces(chess: Chess, color: Color): { square: Square; type: PieceSymbol }[] {
  const opp: Color = color === 'w' ? 'b' : 'w';
  const hanging: { square: Square; type: PieceSymbol }[] = [];
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'k') continue;
      const oppAttackers = chess.attackers(cell.square, opp);
      if (oppAttackers.length === 0) continue;
      const defenders = chess.attackers(cell.square, color);
      const lowestAttackerVal = Math.min(
        ...oppAttackers.map((sq) => PIECE_VALUES[chess.get(sq)?.type ?? 'q']),
      );
      if (
        defenders.length === 0 ||
        lowestAttackerVal < PIECE_VALUES[cell.type]
      ) {
        hanging.push({ square: cell.square, type: cell.type });
      }
    }
  }
  return hanging;
}

function isFileOpenForRook(chess: Chess, sq: Square, color: Color): 'open' | 'semi-open' | 'closed' {
  const fileChar = sq[0];
  let ownPawns = 0;
  let oppPawns = 0;
  for (let r = 1; r <= 8; r++) {
    const p = chess.get(`${fileChar}${r}` as Square);
    if (p && p.type === 'p') {
      if (p.color === color) ownPawns++;
      else oppPawns++;
    }
  }
  if (ownPawns === 0 && oppPawns === 0) return 'open';
  if (ownPawns === 0 && oppPawns > 0) return 'semi-open';
  return 'closed';
}

function detectForkTargets(chess: Chess, movedTo: Square, moverColor: Color): Square[] {
  const piece = chess.get(movedTo);
  if (!piece || piece.type === 'k') return [];
  const opp: Color = moverColor === 'w' ? 'b' : 'w';
  const valuableTargets: Square[] = [];

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== opp) continue;
      if (cell.type === 'p') continue;
      const attackers = chess.attackers(cell.square, moverColor);
      if (attackers.includes(movedTo)) {
        const isHighValue =
          cell.type === 'k' || PIECE_VALUES[cell.type] > PIECE_VALUES[piece.type];
        const isUndefended = chess.attackers(cell.square, opp).length === 0;
        if (isHighValue || isUndefended) {
          valuableTargets.push(cell.square);
        }
      }
    }
  }
  return valuableTargets;
}

function classifyMoveQuality(
  cpLoss: number,
  matchedBestMove: boolean,
  isSacrifice: boolean,
  evalAfterMover: number,
): MoveQuality {
  if (matchedBestMove && isSacrifice && evalAfterMover >= 50) {
    return 'brilliant';
  }
  if (matchedBestMove || cpLoss <= 18) return 'best';
  if (cpLoss <= 55) return 'good';
  if (cpLoss <= 120) return 'inaccuracy';
  if (cpLoss <= 230) return 'mistake';
  return 'blunder';
}

function describeCandidateGoal(
  chessBefore: Chess,
  bestMoveUci: string,
  revealDestination: boolean,
): { nudge: string; theme: CoachingTheme; piece: PieceSymbol; from: Square; to: Square } {
  const from = bestMoveUci.slice(0, 2) as Square;
  const to = bestMoveUci.slice(2, 4) as Square;
  const promotion = bestMoveUci.length > 4 ? bestMoveUci[4] : undefined;
  const moverPiece = chessBefore.get(from);
  const piece: PieceSymbol = moverPiece?.type ?? 'p';
  const moverColor: Color = chessBefore.turn();
  const pieceName = PIECE_NAMES[piece];

  const sim = new Chess(chessBefore.fen());
  const executed = sim.move({ from, to, promotion });
  const { pawnsOnly, nonKingCount } = countMaterialAndPieces(sim);

  const destLabel = revealDestination ? ` to ${to}` : '';

  if (executed?.san === 'O-O' || executed?.san === 'O-O-O') {
    return {
      from,
      to,
      piece,
      theme: 'King Safety',
      nudge: revealDestination
        ? `Castle (${executed.san}) to tuck your king into safety and activate your rook.`
        : `Focus on your king on ${from} — securing king safety and connecting your rooks is the top priority.`,
    };
  }

  if (sim.isCheckmate()) {
    return {
      from,
      to,
      piece,
      theme: 'Tactical Alertness',
      nudge: revealDestination
        ? `Play ${executed?.san} for an immediate checkmate!`
        : `Look closely at your ${pieceName} on ${from} — you have a decisive mating blow right now.`,
    };
  }

  if (pawnsOnly || (nonKingCount <= 4 && piece === 'k')) {
    const tookOpp = hasDirectOpposition(sim);
    return {
      from,
      to,
      piece,
      theme: 'Endgame Opposition',
      nudge: revealDestination
        ? `Advance your ${pieceName}${destLabel} (${executed?.san}) to seize key squares${tookOpp ? ' and claim opposition' : ''}.`
        : `Focus on your ${pieceName} on ${from} — in king-and-pawn endgames, seizing critical squares and opposition decides the game.`,
    };
  }

  if (executed?.captured) {
    const capName = PIECE_NAMES[executed.captured];
    return {
      from,
      to,
      piece,
      theme: 'Tactical Alertness',
      nudge: revealDestination
        ? `Capture with ${executed.san}, winning the ${capName} and seizing the initiative.`
        : `Check your ${pieceName} on ${from} — there is a concrete tactical capture that improves your material or structure.`,
    };
  }

  if (sim.inCheck()) {
    return {
      from,
      to,
      piece,
      theme: 'Tactical Alertness',
      nudge: revealDestination
        ? `Deliver check with ${executed?.san} to disrupt the opponent's coordination.`
        : `Inspect your ${pieceName} on ${from} — an energetic forcing check puts the enemy king under immediate pressure.`,
    };
  }

  const forks = detectForkTargets(sim, to, moverColor);
  if (forks.length >= 2) {
    return {
      from,
      to,
      piece,
      theme: 'Tactical Alertness',
      nudge: revealDestination
        ? `Play ${executed?.san} to create a double attack against ${forks.join(' and ')}.`
        : `Look at your ${pieceName} on ${from} — it can jump to a square that hits two enemy targets at once.`,
    };
  }

  if (piece === 'r') {
    const fileState = isFileOpenForRook(sim, to, moverColor);
    if (fileState !== 'closed') {
      return {
        from,
        to,
        piece,
        theme: 'Piece Activity',
        nudge: revealDestination
          ? `Slide your rook to ${to} (${executed?.san}) to claim the ${fileState} ${to[0]}-file.`
          : `Activate your rook on ${from} — look for an open or semi-open file where it can exert long-range pressure.`,
      };
    }
  }

  if (CENTER_SQUARES.includes(to) || (piece === 'p' && EXTENDED_CENTER.includes(to))) {
    return {
      from,
      to,
      piece,
      theme: 'Center Control',
      nudge: revealDestination
        ? `Play ${executed?.san} to claim central space and restrict your opponent's pieces.`
        : `Look at your ${pieceName} on ${from} — challenging the center gives your whole army better squares.`,
    };
  }

  const homeRank = moverColor === 'w' ? '1' : '8';
  if ((piece === 'n' || piece === 'b') && from[1] === homeRank) {
    return {
      from,
      to,
      piece,
      theme: 'Piece Activity',
      nudge: revealDestination
        ? `Develop with ${executed?.san}, bringing a fresh piece into the battle.`
        : `Look at your undeveloped ${pieceName} on ${from} — bring it off the back rank toward active central squares.`,
    };
  }

  if (piece === 'p') {
    return {
      from,
      to,
      piece,
      theme: 'Pawn Structure',
      nudge: revealDestination
        ? `Push ${executed?.san} to gain space and reshape the pawn structure in your favor.`
        : `Consider your pawn on ${from} — a well-timed pawn advance can open lines or carve out a strong outpost.`,
    };
  }

  return {
    from,
    to,
    piece,
    theme: 'Piece Activity',
    nudge: revealDestination
      ? `Reposition with ${executed?.san} to upgrade your ${pieceName}'s coordination and control.`
      : `Look at your ${pieceName} on ${from} — it has a much more active square that upgrades your whole position.`,
  };
}

export function buildProgressiveHint(
  fen: string,
  analysis: EngineAnalysis | null,
): ProgressiveHint | null {
  if (!analysis || analysis.lines.length === 0) return null;
  const topLine = analysis.lines[0];
  if (!topLine.bestMoveUci || !topLine.bestMoveSan) return null;

  const chessBefore = new Chess(fen);
  const stage1 = describeCandidateGoal(chessBefore, topLine.bestMoveUci, false);
  const stage2 = describeCandidateGoal(chessBefore, topLine.bestMoveUci, true);

  const continuation = topLine.pvSan.slice(0, 4);
  let justification = stage2.nudge;
  if (continuation.length >= 2) {
    const seq =
      continuation.length >= 3
        ? `${continuation[0]} → ${continuation[1]} → ${continuation[2]}`
        : `${continuation[0]} → ${continuation[1]}`;
    justification = `${stage2.nudge} Expected 2-move line: ${seq} (eval ${formatEval(topLine.scoreCp, topLine.mate)}).`;
  }

  return {
    stage: 1,
    from: stage1.from,
    to: stage1.to,
    piece: stage1.piece,
    san: topLine.bestMoveSan,
    nudge: stage1.nudge,
    justification,
    continuationSan: continuation,
    theme: stage1.theme,
  };
}

export function analyzeMoveOffline(input: CoachMoveInput): CoachFeedEntry {
  const {
    fenBefore,
    fenAfter,
    move,
    analysisBefore,
    analysisAfter,
    activeLab,
    ply,
  } = input;

  const chessBefore = new Chess(fenBefore);
  const chessAfter = new Chess(fenAfter);
  const moverColor = move.color;
  const sign = moverColor === 'w' ? 1 : -1;
  const moveNumber = Math.ceil(ply / 2);

  const evalBeforeMover = analysisBefore ? analysisBefore.scoreCp * sign : 0;
  const evalAfterMover = analysisAfter ? analysisAfter.scoreCp * sign : evalBeforeMover;
  const cpLoss = Math.max(0, evalBeforeMover - evalAfterMover);

  const bestBeforeLine: EngineLine | undefined = analysisBefore?.lines[0];
  const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
  const matchedBest = bestBeforeLine?.bestMoveUci === playedUci;

  // Check if the move sacrifices material on the destination square
  const opp: Color = moverColor === 'w' ? 'b' : 'w';
  const movedPieceAfter = chessAfter.get(move.to);
  const attackedAfter = chessAfter.attackers(move.to, opp).length > 0;
  const capturedVal = move.captured ? PIECE_VALUES[move.captured] : 0;
  const movedVal = PIECE_VALUES[move.piece];
  const isSacrifice =
    attackedAfter && movedPieceAfter !== undefined && movedVal > capturedVal + 1;

  const quality = classifyMoveQuality(
    cpLoss,
    matchedBest,
    isSacrifice,
    evalAfterMover,
  );

  const themes = new Set<CoachingTheme>();
  const insights: string[] = [];

  // 1. Center Control inspection
  const centerBefore = countCenterControl(chessBefore, moverColor);
  const centerAfter = countCenterControl(chessAfter, moverColor);
  if (CENTER_SQUARES.includes(move.to) || centerAfter >= centerBefore + 2) {
    themes.add('Center Control');
    insights.push(
      `${move.san} strengthens your grip on the central squares (d4/e4/d5/e5).`,
    );
  }

  // 2. King Safety inspection
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    themes.add('King Safety');
    insights.push(
      `Castling tucks your king safely away from the center and activates a rook.`,
    );
  } else if (chessAfter.isCheckmate()) {
    themes.add('Tactical Alertness');
    insights.push(`Checkmate! Clean finish with ${move.san}.`);
  } else if (chessAfter.inCheck()) {
    themes.add('Tactical Alertness');
    insights.push(
      `${move.san} hits the enemy king with check, seizing tempo and forcing a response.`,
    );
  }

  // 3. Piece Activity & Development
  const devBefore = countDevelopedMinors(chessBefore, moverColor);
  const devAfter = countDevelopedMinors(chessAfter, moverColor);
  if (devAfter > devBefore) {
    themes.add('Piece Activity');
    insights.push(
      `Good development: your ${PIECE_NAMES[move.piece]} joins the fight from ${move.to}.`,
    );
  } else if (move.piece === 'r') {
    const fileState = isFileOpenForRook(chessAfter, move.to, moverColor);
    if (fileState !== 'closed') {
      themes.add('Piece Activity');
      insights.push(
        `Your rook takes command of the ${fileState} ${move.to[0]}-file.`,
      );
    }
  }

  // 4. Tactical motifs (forks, captures, hanging pieces)
  const forkTargets = detectForkTargets(chessAfter, move.to, moverColor);
  if (forkTargets.length >= 2) {
    themes.add('Tactical Alertness');
    insights.push(
      `Sharp double attack! ${move.san} puts simultaneous pressure on ${forkTargets.join(' and ')}.`,
    );
  } else if (move.captured && quality !== 'blunder' && quality !== 'mistake') {
    const oppLabel = moverColor === 'w' ? "Black's" : "White's";
    themes.add('Tactical Alertness');
    insights.push(
      `Capturing on ${move.to} eliminates ${oppLabel} ${PIECE_NAMES[move.captured]} cleanly.`,
    );
  }

  // Hanging pieces left behind after the player's move
  const hangingOwn = findHangingPieces(chessAfter, moverColor);
  if (hangingOwn.length > 0 && (quality === 'mistake' || quality === 'blunder')) {
    themes.add('Tactical Alertness');
    const first = hangingOwn[0];
    insights.push(
      `Watch out — your ${PIECE_NAMES[first.type]} on ${first.square} is left vulnerable to capture.`,
    );
  }

  // 5. Endgame Opposition check
  const { pawnsOnly, nonKingCount } = countMaterialAndPieces(chessAfter);
  if (pawnsOnly || nonKingCount <= 5) {
    themes.add('Endgame Opposition');
    if (hasDirectOpposition(chessAfter)) {
      insights.push(
        `Excellent endgame technique — you step into direct opposition, restricting the opposing king.`,
      );
    } else if (move.piece === 'k') {
      insights.push(
        `In the endgame your king is a fighting piece — drive it toward the key squares ahead of the pawn.`,
      );
    }
  }

  // 6. Active Lab Strategic Context
  if (activeLab && themes.size === 0) {
    themes.add(activeLab.primaryTheme);
  }
  if (themes.size === 0) {
    themes.add(move.piece === 'p' ? 'Pawn Structure' : 'Piece Activity');
  }

  // Build title + summary tailored to move quality
  const qualityHeadlines: Record<MoveQuality, string> = {
    brilliant: `Brilliant tactic! ${move.san}`,
    best: `Spot-on move: ${move.san}`,
    good: `Solid choice: ${move.san}`,
    inaccuracy: `Slight inaccuracy: ${move.san}`,
    mistake: `Missed opportunity: ${move.san}`,
    blunder: `Tactical slip: ${move.san}`,
    book: `Theory move: ${move.san}`,
    info: `Position note`,
  };

  let summary = insights[0];
  let detail = insights.slice(1).join(' ');
  let betterLine: string | undefined;

  if (quality === 'inaccuracy' || quality === 'mistake' || quality === 'blunder') {
    const evalSwingStr = `${(cpLoss / 100).toFixed(1)} pawns`;
    if (bestBeforeLine && bestBeforeLine.bestMoveUci !== playedUci) {
      const betterGoal = describeCandidateGoal(
        chessBefore,
        bestBeforeLine.bestMoveUci,
        true,
      );
      const pvText = bestBeforeLine.pvSan.slice(0, 3).join(' ');
      betterLine = `${bestBeforeLine.bestMoveSan} (${pvText})`;

      if (quality === 'blunder') {
        summary =
          insights.find((s) => s.startsWith('Watch out')) ??
          `${move.san} gives away roughly ${evalSwingStr} of advantage by allowing strong counterplay.`;
        detail = `Better was ${bestBeforeLine.bestMoveSan}: ${betterGoal.nudge}`;
      } else {
        summary = `${move.san} slips by ~${evalSwingStr}. ${betterGoal.nudge}`;
        detail = insights[0]
          ? `${insights[0]} Still, ${bestBeforeLine.bestMoveSan} kept tighter control.`
          : `Compare with ${pvText} to preserve maximum pressure.`;
      }
      themes.add(betterGoal.theme);
    } else if (!summary) {
      summary = `${move.san} loses roughly ${evalSwingStr} — double-check opponent checks, captures, and undefended pieces first.`;
    }
  } else {
    if (!summary) {
      summary =
        quality === 'best' || quality === 'brilliant'
          ? `${move.san} matches Stockfish's top choice, keeping your pieces coordinated and active.`
          : `${move.san} maintains a healthy structure and keeps your strategic plan on track.`;
    }
    if (!detail && activeLab) {
      detail = `Lab focus (${activeLab.title}): ${activeLab.strategicGoals[0]}`;
    }
  }

  return {
    id: `${Date.now()}-${ply}-${move.san}`,
    moveNumber,
    ply,
    san: move.san,
    actor: 'player',
    quality,
    title: qualityHeadlines[quality],
    summary,
    detail: detail || undefined,
    betterLine,
    evalDisplay: analysisAfter
      ? formatEval(analysisAfter.scoreCp, analysisAfter.mate)
      : undefined,
    cpDelta: Math.round(evalAfterMover - evalBeforeMover),
    themes: Array.from(themes),
    source: 'offline',
    timestamp: Date.now(),
  };
}

/**
 * Main post-move coaching entry point.
 * Calls the server-only `/api/coach` Vercel Function (backed by Secret GEMINI_API_KEY)
 * when online, with optional local-dev VITE_GEMINI_API_KEY support and automatic
 * zero-latency fallback to the built-in 100% offline rule-based positional coach.
 */
export async function generatePostMoveCoaching(
  input: CoachMoveInput,
): Promise<CoachFeedEntry> {
  const offlineEntry = analyzeMoveOffline(input);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return offlineEntry;
  }

  const topLinesBefore = (input.analysisBefore?.lines ?? [])
    .slice(0, 2)
    .map(
      (l) =>
        `#${l.multipv}: ${l.pvSan.slice(0, 5).join(' ')} (${formatEval(l.scoreCp, l.mate)})`,
    )
    .join(' | ');

  const topLinesAfter = (input.analysisAfter?.lines ?? [])
    .slice(0, 2)
    .map(
      (l) =>
        `#${l.multipv}: ${l.pvSan.slice(0, 5).join(' ')} (${formatEval(l.scoreCp, l.mate)})`,
    )
    .join(' | ');

  // 1. Prefer server-only Vercel Function (/api/coach) so GEMINI_API_KEY stays a private server Secret
  if (serverGeminiConfigured !== false) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 6500);

      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          fenAfter: input.fenAfter,
          pgn: input.pgn,
          moveSan: input.move.san,
          quality: offlineEntry.quality,
          topLinesBefore,
          topLinesAfter,
          activeLabTitle: input.activeLab?.title,
          activeLabSubtitle: input.activeLab?.subtitle,
        }),
      });

      window.clearTimeout(timeout);

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        serverGeminiConfigured = false;
      } else {
        const data = (await res.json()) as {
          ok?: boolean;
          configured?: boolean;
          title?: string;
          summary?: string;
          detail?: string;
        };

        if (data.configured === false) {
          serverGeminiConfigured = false;
        } else if (res.ok && data.ok && data.summary) {
          serverGeminiConfigured = true;
          return {
            ...offlineEntry,
            title: data.title?.trim() || offlineEntry.title,
            summary: data.summary.trim(),
            detail: data.detail?.trim() || offlineEntry.detail,
            source: 'gemini',
          };
        }
      }
    } catch {
      // Fall through cleanly to local-dev key or offline analyzer
    }
  }

  // 2. Optional local-only dev fallback (plain `npm run dev` with VITE_GEMINI_API_KEY in .env.local)
  const localDevKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (typeof localDevKey !== 'string' || localDevKey.trim().length < 10) {
    return offlineEntry;
  }

  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 6500);

    const prompt = [
      'You are an encouraging, sharp chess coach mentoring an intermediate-beginner player (~1000-1400 Elo).',
      `Current FEN (after move ${input.move.san}): ${input.fenAfter}`,
      `PGN history: ${input.pgn || '(opening move)'}`,
      `Player just played: ${input.move.san} (quality: ${offlineEntry.quality})`,
      `Top 2 Stockfish lines BEFORE move: ${topLinesBefore || 'N/A'}`,
      `Top 2 Stockfish lines AFTER move: ${topLinesAfter || 'N/A'}`,
      input.activeLab
        ? `Active Strategy Lab: ${input.activeLab.title} (${input.activeLab.subtitle})`
        : '',
      'Respond ONLY with compact JSON: {"title":"<=40 chars","summary":"1-2 crisp sentences explaining WHY the move works or fails (center, king safety, piece activity, weak squares, tactics)","detail":"1 short actionable coaching tip or follow-up idea"}',
    ]
      .filter(Boolean)
      .join('\n');

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(localDevKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 220,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    window.clearTimeout(timeout);
    if (!res.ok) return offlineEntry;

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return offlineEntry;

    const parsed = JSON.parse(rawText) as {
      title?: string;
      summary?: string;
      detail?: string;
    };

    if (!parsed.summary) return offlineEntry;

    return {
      ...offlineEntry,
      title: parsed.title?.trim() || offlineEntry.title,
      summary: parsed.summary.trim(),
      detail: parsed.detail?.trim() || offlineEntry.detail,
      source: 'gemini',
    };
  } catch {
    return offlineEntry;
  }
}
