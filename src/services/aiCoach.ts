import { Chess } from 'chess.js';
import type { Color, Move, PieceSymbol, Square } from 'chess.js';
import type {
  BlunderPuzzleInput,
  CoachFeedEntry,
  CoachingTheme,
  CoachKeySource,
  EngineAnalysis,
  EngineLine,
  GrandmasterBlunderExplanation,
  KibitzPosition,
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

const GEMINI_API_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
const GEMINI_KEY_STORAGE_KEY = 'chess_coach_gemini_api_key_v1';

let serverGeminiConfigured: boolean | null = null;

function isValidGeminiKey(key: unknown): key is string {
  return typeof key === 'string' && key.trim().length > 10;
}

export function getStoredGeminiApiKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GEMINI_KEY_STORAGE_KEY);
    return isValidGeminiKey(raw) ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredGeminiApiKey(apiKey: string): boolean {
  if (typeof window === 'undefined') return false;
  const trimmed = apiKey.trim();
  if (!isValidGeminiKey(trimmed)) return false;
  try {
    window.localStorage.setItem(GEMINI_KEY_STORAGE_KEY, trimmed);
    return true;
  } catch {
    return false;
  }
}

export function clearStoredGeminiApiKey(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted private browsers
  }
}

export function maskGeminiApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (trimmed.length <= 10) return '••••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

function getLocalDevGeminiKey(): string | null {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return isValidGeminiKey(key) ? key.trim() : null;
}

function hasLocalDevGeminiKey(): boolean {
  return getLocalDevGeminiKey() !== null;
}

export function getActiveCoachSource(): CoachKeySource {
  if (getStoredGeminiApiKey() !== null) return 'localStorage';
  if (serverGeminiConfigured === true) return 'server';
  if (hasLocalDevGeminiKey()) return 'devEnv';
  return 'offline';
}

export function hasGeminiApiKey(): boolean {
  return (
    getStoredGeminiApiKey() !== null ||
    serverGeminiConfigured === true ||
    hasLocalDevGeminiKey()
  );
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
      return hasGeminiApiKey();
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      serverGeminiConfigured = false;
      return hasGeminiApiKey();
    }

    const data = (await res.json()) as { configured?: boolean };
    serverGeminiConfigured = Boolean(data.configured);
    return hasGeminiApiKey();
  } catch {
    return hasGeminiApiKey();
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
 * Builds the focused Grandmaster coaching prompt for both imported blunders
 * ("My Blunder Lab") and live sparring inaccuracies/mistakes/blunders.
 */
export function buildBlunderPrompt(puzzle: BlunderPuzzleInput): string {
  const colorLabel = puzzle.userColor === 'w' ? 'White' : 'Black';
  const pvText = puzzle.pvLine.slice(0, 4).join(' ');
  const swingPawns = (Math.max(0, puzzle.evalSwing) / 100).toFixed(1);

  const contextParts = [
    puzzle.context?.opponentName
      ? `Opponent: ${puzzle.context.opponentName}`
      : '',
    puzzle.context?.timeControl
      ? `Time control: ${puzzle.context.timeControl}`
      : '',
    puzzle.context?.detectedMotif
      ? `Auto-detected motif hint: ${puzzle.context.detectedMotif}`
      : '',
  ].filter(Boolean);

  return [
    'You are an encouraging, sharp human Grandmaster chess coach reviewing a mistake with an improving club player (~1000-1400 Elo).',
    'Explain chess ideas like a strong human talking across the board — avoid robotic engine dumps (do NOT write raw numbers like "0.00 to -3.45" unless framing momentum briefly).',
    '',
    `Position FEN (right BEFORE the blunder): ${puzzle.fen}`,
    `Player side: ${colorLabel}`,
    `Played move (mistake/blunder): ${puzzle.playedMove}${puzzle.evalAfter ? ` (eval after: ${puzzle.evalAfter})` : ''}`,
    `Stockfish #1 best move: ${puzzle.bestMove}`,
    pvText ? `Top continuation (3-4 plies): ${pvText}` : '',
    `Approximate momentum swing lost: ${Math.round(puzzle.evalSwing)} cp (~${swingPawns} pawns)`,
    contextParts.length > 0 ? `Game context: ${contextParts.join(' · ')}` : '',
    '',
    'Respond ONLY with valid JSON matching this exact schema (no markdown fences, no extra keys):',
    '{',
    '  "headline": "Short punchy 4-7 word takeaway (e.g., \'Leaving the back rank unguarded\')",',
    '  "whatWentWrong": "2 concise sentences explaining why the played move is a human mistake in plain English (what piece is overloaded, what square weakened, or what tactic it walked into).",',
    '  "theWinningIdea": "2 concise sentences explaining the strategic or tactical idea behind the best move — why a strong human would spot it.",',
    '  "ruleOfThumb": "One memorable mental checklist question to ask before moving in similar positions next time.",',
    '  "motifTag": "Short tag such as Fork, Pin, Back Rank, Overloaded Piece, King Safety, Piece Activity, Pawn Structure, or Endgame Opposition"',
    '}',
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

export function parseBlunderExplanation(
  rawText: string,
): GrandmasterBlunderExplanation | null {
  try {
    const parsed = JSON.parse(
      stripJsonCodeFence(rawText),
    ) as Partial<GrandmasterBlunderExplanation>;

    const headline = typeof parsed.headline === 'string' ? parsed.headline.trim() : '';
    const whatWentWrong =
      typeof parsed.whatWentWrong === 'string' ? parsed.whatWentWrong.trim() : '';
    const theWinningIdea =
      typeof parsed.theWinningIdea === 'string' ? parsed.theWinningIdea.trim() : '';
    const ruleOfThumb =
      typeof parsed.ruleOfThumb === 'string' ? parsed.ruleOfThumb.trim() : '';
    const motifTag =
      typeof parsed.motifTag === 'string' ? parsed.motifTag.trim() : '';

    if (!headline || !whatWentWrong || !theWinningIdea || !ruleOfThumb) {
      return null;
    }

    return {
      headline,
      whatWentWrong,
      theWinningIdea,
      ruleOfThumb,
      motifTag: motifTag || 'Tactical Alertness',
    };
  } catch {
    return null;
  }
}

export function buildHeuristicBlunderExplanation(
  puzzle: BlunderPuzzleInput,
): GrandmasterBlunderExplanation {
  let chessBefore: Chess | null = null;
  let goalTheme: CoachingTheme = 'Tactical Alertness';
  let bestIdea = `Play ${puzzle.bestMove} to keep your pieces coordinated and reduce your opponent's counterplay.`;

  try {
    chessBefore = new Chess(puzzle.fen);
    const legal = chessBefore.moves({ verbose: true });
    const match = legal.find((m) => m.san === puzzle.bestMove);
    if (match) {
      const uci = `${match.from}${match.to}${match.promotion ?? ''}`;
      const described = describeCandidateGoal(chessBefore, uci, true);
      goalTheme = described.theme;
      bestIdea = described.nudge;
    }
  } catch {
    // Keep clean fallback text if FEN is invalid
  }

  let hangingNote = '';
  if (chessBefore) {
    try {
      const simAfter = new Chess(puzzle.fen);
      const played = simAfter.move(puzzle.playedMove);
      if (played) {
        const hanging = findHangingPieces(simAfter, puzzle.userColor);
        if (hanging.length > 0) {
          const first = hanging[0];
          hangingNote = ` It leaves your ${PIECE_NAMES[first.type]} on ${first.square} undefended or tactically exposed.`;
        }
      }
    } catch {
      // Ignore if SAN doesn't match FEN
    }
  }

  const pvText = puzzle.pvLine.slice(0, 4).join(' ');
  const swingPawns = (Math.max(0, puzzle.evalSwing) / 100).toFixed(1);
  const motif = puzzle.context?.detectedMotif || goalTheme;

  return {
    headline: `${puzzle.playedMove} slips — consider ${puzzle.bestMove}`,
    whatWentWrong: `Playing ${puzzle.playedMove} hands over roughly ${swingPawns} pawns of momentum and invites strong counterplay.${hangingNote}`,
    theWinningIdea: `${bestIdea}${pvText ? ` Follow-up line: ${pvText}.` : ''}`,
    ruleOfThumb:
      motif === 'King Safety'
        ? 'Before moving, ask: does this weaken my king or leave the back rank vulnerable?'
        : motif === 'Endgame Opposition'
          ? 'Before pushing a pawn, ask: can my king lead the way onto a key square first?'
          : 'Before confirming your move, ask: which of my pieces is undefended, and what is my opponent’s sharpest check or capture?',
    motifTag: motif,
  };
}

interface GeminiDirectResult {
  text: string | null;
  rateLimited: boolean;
}

async function callGeminiDirect(
  apiKey: string,
  prompt: string,
  timeoutMs = 7000,
): Promise<GeminiDirectResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(
      `${GEMINI_API_ENDPOINT}?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 320,
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    if (res.status === 429) {
      return { text: null, rateLimited: true };
    }
    if (!res.ok) {
      return { text: null, rateLimited: false };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
    return { text: rawText, rateLimited: false };
  } catch {
    return { text: null, rateLimited: false };
  } finally {
    window.clearTimeout(timer);
  }
}

export interface BlunderExplanationResult {
  explanation: GrandmasterBlunderExplanation;
  source: 'gemini' | 'offline';
  keySource: CoachKeySource;
  rateLimited?: boolean;
}

/**
 * Explains an imported blunder ("My Blunder Lab") or live mistake using the
 * structured Grandmaster JSON schema.
 * Resolution order:
 * 1. User BYOK key from Coach Settings (`localStorage`)
 * 2. Server-side Vercel Function proxy (`/api/coach`) when configured
 * 3. Local dev `import.meta.env.VITE_GEMINI_API_KEY`
 * 4. Built-in offline heuristic fallback (no key, offline, or HTTP 429)
 */
export async function explainBlunderWithCoach(
  puzzle: BlunderPuzzleInput,
): Promise<BlunderExplanationResult> {
  const fallback = buildHeuristicBlunderExplanation(puzzle);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { explanation: fallback, source: 'offline', keySource: 'offline' };
  }

  const prompt = buildBlunderPrompt(puzzle);
  let rateLimited = false;

  // 1. BYOK key pasted into Coach Settings (stays in browser localStorage)
  const storedKey = getStoredGeminiApiKey();
  if (storedKey) {
    const res = await callGeminiDirect(storedKey, prompt);
    if (res.rateLimited) rateLimited = true;
    const parsed = res.text ? parseBlunderExplanation(res.text) : null;
    if (parsed) {
      return {
        explanation: parsed,
        source: 'gemini',
        keySource: 'localStorage',
      };
    }
    return {
      explanation: fallback,
      source: 'offline',
      keySource: 'offline',
      rateLimited,
    };
  }

  // 2. Server-only Vercel proxy (/api/coach) backed by private GEMINI_API_KEY Secret
  if (serverGeminiConfigured !== false) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'blunder',
          fenBefore: puzzle.fen,
          userColor: puzzle.userColor,
          playedMove: puzzle.playedMove,
          evalAfter: puzzle.evalAfter,
          bestMove: puzzle.bestMove,
          pvLine: puzzle.pvLine.slice(0, 4),
          evalSwing: Math.round(puzzle.evalSwing),
          context: puzzle.context,
        }),
      });
      window.clearTimeout(timeout);

      if (res.status === 429) {
        rateLimited = true;
      } else {
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          serverGeminiConfigured = false;
        } else {
          const data = (await res.json()) as {
            ok?: boolean;
            configured?: boolean;
            coaching?: Partial<GrandmasterBlunderExplanation>;
          };
          if (data.configured === false) {
            serverGeminiConfigured = false;
          } else if (res.ok && data.ok && data.coaching) {
            const parsed = parseBlunderExplanation(JSON.stringify(data.coaching));
            if (parsed) {
              serverGeminiConfigured = true;
              return {
                explanation: parsed,
                source: 'gemini',
                keySource: 'server',
              };
            }
          }
        }
      }
    } catch {
      // Fall through cleanly to local dev env key or offline fallback
    }
  }

  // 3. Local-only development fallback (`VITE_GEMINI_API_KEY` in `.env.local`)
  const localDevKey = getLocalDevGeminiKey();
  if (localDevKey) {
    const res = await callGeminiDirect(localDevKey, prompt);
    if (res.rateLimited) rateLimited = true;
    const parsed = res.text ? parseBlunderExplanation(res.text) : null;
    if (parsed) {
      return {
        explanation: parsed,
        source: 'gemini',
        keySource: 'devEnv',
      };
    }
  }

  return {
    explanation: fallback,
    source: 'offline',
    keySource: 'offline',
    rateLimited,
  };
}

/**
 * Main post-move coaching entry point.
 * - For live inaccuracies, mistakes, and blunders, produces the sharp 5-field
 *   Grandmaster explanation via `explainBlunderWithCoach`.
 * - For strong/best moves, uses BYOK localStorage key -> `/api/coach` proxy ->
 *   local dev `VITE_GEMINI_API_KEY` -> built-in 100% offline rule-based analyzer.
 */
export async function generatePostMoveCoaching(
  input: CoachMoveInput,
): Promise<CoachFeedEntry> {
  const offlineEntry = analyzeMoveOffline(input);

  // Live sparring mistake/blunder path -> structured Grandmaster explanation
  const isErrorMove =
    offlineEntry.quality === 'blunder' ||
    offlineEntry.quality === 'mistake' ||
    offlineEntry.quality === 'inaccuracy';
  const bestBeforeLine = input.analysisBefore?.lines[0];

  if (
    isErrorMove &&
    bestBeforeLine &&
    bestBeforeLine.bestMoveSan &&
    bestBeforeLine.bestMoveSan !== input.move.san
  ) {
    const sign = input.move.color === 'w' ? 1 : -1;
    const beforeMover = (input.analysisBefore?.scoreCp ?? 0) * sign;
    const afterMover = (input.analysisAfter?.scoreCp ?? beforeMover) * sign;
    const evalSwing = Math.max(0, beforeMover - afterMover);
    const evalAfter = input.analysisAfter
      ? formatEval(input.analysisAfter.scoreCp, input.analysisAfter.mate)
      : undefined;

    const blunderResult = await explainBlunderWithCoach({
      fen: input.fenBefore,
      userColor: input.move.color,
      playedMove: input.move.san,
      evalAfter,
      bestMove: bestBeforeLine.bestMoveSan,
      pvLine: bestBeforeLine.pvSan.slice(0, 4),
      evalSwing,
      context: {
        opponentName: input.activeLab
          ? input.activeLab.title
          : 'Stockfish Sparring',
        detectedMotif: offlineEntry.themes[0],
      },
    });

    return {
      ...offlineEntry,
      title: blunderResult.explanation.headline,
      summary: blunderResult.explanation.whatWentWrong,
      detail: blunderResult.explanation.theWinningIdea,
      coaching: blunderResult.explanation,
      source: blunderResult.source,
    };
  }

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

  const movePrompt = [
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

  const applySimpleJson = (rawText: string | null): CoachFeedEntry | null => {
    if (!rawText) return null;
    try {
      const parsed = JSON.parse(stripJsonCodeFence(rawText)) as {
        title?: string;
        summary?: string;
        detail?: string;
      };
      if (!parsed.summary || typeof parsed.summary !== 'string') return null;
      return {
        ...offlineEntry,
        title: parsed.title?.trim() || offlineEntry.title,
        summary: parsed.summary.trim(),
        detail: parsed.detail?.trim() || offlineEntry.detail,
        source: 'gemini',
      };
    } catch {
      return null;
    }
  };

  // 1. Prefer user BYOK key stored locally in browser `localStorage`
  const storedKey = getStoredGeminiApiKey();
  if (storedKey) {
    const res = await callGeminiDirect(storedKey, movePrompt, 6500);
    return applySimpleJson(res.text) ?? offlineEntry;
  }

  // 2. Server-only Vercel Function (/api/coach) backed by private GEMINI_API_KEY Secret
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
          mode: 'move',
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

  // 3. Optional local-only dev fallback (plain `npm run dev` with VITE_GEMINI_API_KEY in .env.local)
  const localDevKey = getLocalDevGeminiKey();
  if (!localDevKey) {
    return offlineEntry;
  }

  const res = await callGeminiDirect(localDevKey, movePrompt, 6500);
  return applySimpleJson(res.text) ?? offlineEntry;
}

export interface KibitzDeepDiveResult {
  text: string;
  source: 'gemini' | 'offline';
  keySource: CoachKeySource;
  rateLimited?: boolean;
}

/**
 * Answers "Ask Coach: Why Human vs. Engine?" in 3 crisp sentences comparing
 * the real Grandmaster's move against Stockfish's top choice under clock pressure.
 */
export async function explainKibitzHumanVsEngine(
  position: KibitzPosition,
  guessedSan: string,
): Promise<KibitzDeepDiveResult> {
  const disagrees = position.actualMove !== position.engineBestMove;
  const fallbackText = disagrees
    ? `Under classical or tiebreak clock pressure, ${position.actualMove} offers a simpler human plan with clear visual forcing threats and fewer calculation branches to track. By contrast, Stockfish prefers ${position.engineBestMove} because it can verify subtle prophylactic nuances 10+ moves deep without human fatigue. Your guess (${guessedSan}) gives you a useful lens on whether you naturally lean toward practical pressure or cold precision.`
    : `Here both human Grandmaster intuition and Stockfish agree on ${position.actualMove} because it combines concrete forcing value with maximum piece activity. Under clock pressure, players look for moves that restrict opponent replies and simplify calculation — exactly what ${position.actualMove} accomplishes. Compare your guess (${guessedSan}) against the candidate bars to see which positional instinct differed.`;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { text: fallbackText, source: 'offline', keySource: 'offline' };
  }

  const prompt = [
    'You are a sharp, encouraging human Grandmaster chess coach.',
    `Game: ${position.event} — ${position.players} (${position.year})`,
    `FEN: ${position.fen} (${position.sideToMove === 'w' ? 'White' : 'Black'} to move)`,
    `Real GM move: ${position.actualMove} | Stockfish #1 move: ${position.engineBestMove} | User guess: ${guessedSan}`,
    `Strategic theme: ${position.strategicTheme}`,
    `Context: ${position.explanation}`,
    'In exactly 3 concise sentences, explain why a strong human under clock pressure finds the real GM move more natural than Stockfish’s line (or why both converge here if the moves match), and tie briefly to the user’s guess.',
    'Respond ONLY with valid JSON: {"explanation":"3 concise sentences"}',
  ].join('\n');

  const parseText = (raw: string | null): string | null => {
    if (!raw) return null;
    try {
      const parsed = JSON.parse(stripJsonCodeFence(raw)) as {
        explanation?: unknown;
      };
      return typeof parsed.explanation === 'string' && parsed.explanation.trim()
        ? parsed.explanation.trim()
        : null;
    } catch {
      return null;
    }
  };

  let rateLimited = false;

  // 1. BYOK key from Coach Settings (`localStorage`)
  const storedKey = getStoredGeminiApiKey();
  if (storedKey) {
    const res = await callGeminiDirect(storedKey, prompt, 7000);
    if (res.rateLimited) rateLimited = true;
    const text = parseText(res.text);
    if (text) {
      return { text, source: 'gemini', keySource: 'localStorage' };
    }
    return {
      text: fallbackText,
      source: 'offline',
      keySource: 'offline',
      rateLimited,
    };
  }

  // 2. Server-only Vercel Function proxy (/api/coach)
  if (serverGeminiConfigured !== false) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'kibitz',
          fenBefore: position.fen,
          userColor: position.sideToMove,
          playedMove: guessedSan,
          actualMove: position.actualMove,
          bestMove: position.engineBestMove,
          event: position.event,
          players: position.players,
          strategicTheme: position.strategicTheme,
        }),
      });
      window.clearTimeout(timeout);

      if (res.status === 429) {
        rateLimited = true;
      } else {
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
          serverGeminiConfigured = false;
        } else {
          const data = (await res.json()) as {
            ok?: boolean;
            configured?: boolean;
            explanation?: string;
          };
          if (data.configured === false) {
            serverGeminiConfigured = false;
          } else if (res.ok && data.ok && data.explanation) {
            serverGeminiConfigured = true;
            return {
              text: data.explanation.trim(),
              source: 'gemini',
              keySource: 'server',
            };
          }
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 3. Local-dev `VITE_GEMINI_API_KEY`
  const localDevKey = getLocalDevGeminiKey();
  if (localDevKey) {
    const res = await callGeminiDirect(localDevKey, prompt, 7000);
    if (res.rateLimited) rateLimited = true;
    const text = parseText(res.text);
    if (text) {
      return { text, source: 'gemini', keySource: 'devEnv' };
    }
  }

  return {
    text: fallbackText,
    source: 'offline',
    keySource: 'offline',
    rateLimited,
  };
}
