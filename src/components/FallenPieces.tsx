import React from 'react';
import { Chess } from 'chess.js';
import type { Color, PieceSymbol } from 'chess.js';
import type { LiveRoomSnapshot } from '../types/chess';
import { ChessPiece } from './ChessPieces';

export type CapturablePiece = Exclude<PieceSymbol, 'k'>;

const PIECE_ORDER: CapturablePiece[] = ['q', 'r', 'b', 'n', 'p'];

const PIECE_VALUES: Record<CapturablePiece, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

const STARTING_COUNTS: Record<CapturablePiece, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

export interface FallenPiecesSummary {
  whiteFallen: CapturablePiece[];
  blackFallen: CapturablePiece[];
  netWhiteAdvantage: number;
}

function countBoardPieces(chess: Chess): Record<Color, Record<CapturablePiece, number>> {
  const counts: Record<Color, Record<CapturablePiece, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      counts[cell.color][cell.type] += 1;
    }
  }
  return counts;
}

function sortFallenPieces(pieces: CapturablePiece[]): CapturablePiece[] {
  return [...pieces].sort(
    (a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b),
  );
}

/**
 * Computes all fallen (captured) pieces for both sides across standard games,
 * custom Strategy Lab positions, en passant captures, pawn promotions,
 * takebacks, rematches, and live P2P syncs.
 */
export function computeFallenPieces(
  history: LiveRoomSnapshot[],
): FallenPiecesSummary {
  if (history.length === 0) {
    return { whiteFallen: [], blackFallen: [], netWhiteAdvantage: 0 };
  }

  const whiteFallen: CapturablePiece[] = [];
  const blackFallen: CapturablePiece[] = [];

  // 1. Baseline missing pieces from history[0].fen (promotion-aware)
  try {
    const startChess = new Chess(history[0].fen);
    const startCounts = countBoardPieces(startChess);

    for (const color of ['w', 'b'] as const) {
      const targetList = color === 'w' ? whiteFallen : blackFallen;
      const c = startCounts[color];
      let extraPromoted = 0;

      for (const piece of ['q', 'r', 'b', 'n'] as const) {
        if (c[piece] > STARTING_COUNTS[piece]) {
          extraPromoted += c[piece] - STARTING_COUNTS[piece];
        } else if (c[piece] < STARTING_COUNTS[piece]) {
          const missing = STARTING_COUNTS[piece] - c[piece];
          for (let k = 0; k < missing; k++) targetList.push(piece);
        }
      }

      const missingPawns = Math.max(
        0,
        STARTING_COUNTS.p - c.p - extraPromoted,
      );
      for (let k = 0; k < missingPawns; k++) targetList.push('p');
    }
  } catch {
    // Skip baseline if starting FEN cannot be parsed
  }

  // 2. Exact ply-by-ply capture & en passant tracking
  for (let i = 1; i < history.length; i++) {
    const currSnap = history[i];
    const move = currSnap.lastMove;
    if (!move) continue;

    try {
      const prevChess = new Chess(history[i - 1].fen);
      const movingPiece = prevChess.get(move.from);
      const capturedPiece = prevChess.get(move.to);

      if (capturedPiece && capturedPiece.type !== 'k') {
        const list = capturedPiece.color === 'w' ? whiteFallen : blackFallen;
        list.push(capturedPiece.type);
      } else if (
        movingPiece &&
        movingPiece.type === 'p' &&
        move.from[0] !== move.to[0]
      ) {
        // En passant capture: diagonal pawn move onto an empty square
        const oppList = movingPiece.color === 'w' ? blackFallen : whiteFallen;
        oppList.push('p');
      }
    } catch {
      // Skip malformed transition snapshot
    }
  }

  // 3. Active board material advantage (reflects both captures & promotions)
  let netWhiteAdvantage = 0;
  try {
    const currentChess = new Chess(history[history.length - 1].fen);
    const currentCounts = countBoardPieces(currentChess);
    let whiteMat = 0;
    let blackMat = 0;
    for (const p of PIECE_ORDER) {
      whiteMat += currentCounts.w[p] * PIECE_VALUES[p];
      blackMat += currentCounts.b[p] * PIECE_VALUES[p];
    }
    netWhiteAdvantage = whiteMat - blackMat;
  } catch {
    netWhiteAdvantage = 0;
  }

  return {
    whiteFallen: sortFallenPieces(whiteFallen),
    blackFallen: sortFallenPieces(blackFallen),
    netWhiteAdvantage,
  };
}

interface FallenSideTrayProps {
  color: Color;
  pieces: CapturablePiece[];
  materialLead: number;
  isPlayer: boolean;
}

export const FallenSideTray: React.FC<FallenSideTrayProps> = ({
  color,
  pieces,
  materialLead,
  isPlayer,
}) => {
  const isWhite = color === 'w';
  const label = isWhite ? 'White' : 'Black';
  const tileClass = isWhite
    ? 'bg-slate-800/95 border border-slate-700/80'
    : 'bg-slate-300/90 border border-slate-400/70';

  return (
    <aside
      aria-label={`${label} fallen pieces`}
      className="hidden sm:flex flex-col justify-between w-[84px] shrink-0 rounded-xl bg-slate-900/85 border border-slate-800/90 p-2 shadow-lg"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isWhite
                ? 'bg-slate-100 ring-1 ring-slate-400'
                : 'bg-zinc-900 ring-1 ring-slate-400'
            }`}
          />
          <span className="text-[11px] font-bold text-slate-100">
            {label}
          </span>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          <p className="text-[10px] text-slate-400 font-medium leading-none">
            Fallen ({pieces.length})
          </p>
          {isPlayer && (
            <span className="text-[9px] font-semibold px-1 py-0.5 rounded bg-slate-800 text-emerald-300 leading-none">
              You
            </span>
          )}
        </div>
        {materialLead > 0 && (
          <span className="inline-block text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 leading-none">
            Lead +{materialLead}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 content-start flex-1 my-2">
        {pieces.length === 0 ? (
          <span className="col-span-2 text-[10px] text-slate-500 italic text-center mt-2">
            None
          </span>
        ) : (
          pieces.map((pieceType, idx) => (
            <div
              key={`${color}-${pieceType}-${idx}`}
              className={`w-7 h-7 rounded-md flex items-center justify-center ${tileClass}`}
              title={`Fallen ${label.toLowerCase()} ${pieceType.toUpperCase()}`}
            >
              <ChessPiece type={pieceType} color={color} className="w-5 h-5" />
            </div>
          ))
        )}
      </div>
    </aside>
  );
};

interface FallenMobileStripProps {
  whiteFallen: CapturablePiece[];
  blackFallen: CapturablePiece[];
  netWhiteAdvantage: number;
  playerColor: Color;
}

export const FallenMobileStrip: React.FC<FallenMobileStripProps> = ({
  whiteFallen,
  blackFallen,
  netWhiteAdvantage,
  playerColor,
}) => {
  const renderCard = (
    color: Color,
    pieces: CapturablePiece[],
    lead: number,
  ) => {
    const isWhite = color === 'w';
    const label = isWhite ? 'White Fallen' : 'Black Fallen';
    const isPlayer = playerColor === color;
    const tileClass = isWhite
      ? 'bg-slate-800/95 border border-slate-700/80'
      : 'bg-slate-300/90 border border-slate-400/70';

    return (
      <div
        aria-label={`${isWhite ? 'White' : 'Black'} fallen pieces`}
        className="rounded-xl bg-slate-900/85 border border-slate-800/90 px-2 py-1.5 min-h-[52px] flex flex-col gap-1"
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isWhite
                  ? 'bg-slate-100 ring-1 ring-slate-400'
                  : 'bg-zinc-900 ring-1 ring-slate-400'
              }`}
            />
            <span className="text-[10px] font-bold text-slate-200 truncate">
              {label} ({pieces.length})
            </span>
            {isPlayer && (
              <span className="text-[8px] font-semibold px-1 rounded bg-slate-800 text-emerald-300 shrink-0">
                You
              </span>
            )}
          </div>
          {lead > 0 && (
            <span className="text-[9px] font-bold font-mono px-1 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 leading-none shrink-0">
              +{lead}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1 items-center">
          {pieces.length === 0 ? (
            <span className="text-[10px] text-slate-500 italic">None</span>
          ) : (
            pieces.map((pieceType, idx) => (
              <span
                key={`m-${color}-${pieceType}-${idx}`}
                className={`w-5 h-5 rounded flex items-center justify-center ${tileClass}`}
              >
                <ChessPiece type={pieceType} color={color} className="w-4 h-4" />
              </span>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-2 gap-2 w-full max-w-[440px] mx-auto sm:hidden">
      {renderCard(
        'w',
        whiteFallen,
        netWhiteAdvantage > 0 ? netWhiteAdvantage : 0,
      )}
      {renderCard(
        'b',
        blackFallen,
        netWhiteAdvantage < 0 ? -netWhiteAdvantage : 0,
      )}
    </div>
  );
};
