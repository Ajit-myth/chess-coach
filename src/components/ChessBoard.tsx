import React from 'react';
import type { Color, PieceSymbol, Square } from 'chess.js';
import type { BoardArrow } from '../types/chess';
import { ChessPiece } from './ChessPieces';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export interface BoardCell {
  square: Square;
  piece: { type: PieceSymbol; color: Color } | null;
}

interface ChessBoardProps {
  boardMap: Partial<Record<Square, { type: PieceSymbol; color: Color }>>;
  orientation: Color;
  selectedSquare: Square | null;
  legalTargets: Set<Square>;
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  hintSourceSquare: Square | null;
  arrows: BoardArrow[];
  disabled?: boolean;
  pendingPromotion: { from: Square; to: Square; color: Color } | null;
  onSquareTap: (square: Square) => void;
  onSelectPromotion: (piece: 'q' | 'r' | 'b' | 'n') => void;
  onCancelPromotion: () => void;
}

function squareToBoardPercent(
  square: Square,
  orientation: Color,
): { x: number; y: number } {
  const fileIdx = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rankIdx = Number(square[1]) - 1; // 0 = rank 1, 7 = rank 8

  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 7 - rankIdx : rankIdx;

  return {
    x: (col + 0.5) * 12.5,
    y: (row + 0.5) * 12.5,
  };
}

const ARROW_COLORS: Record<BoardArrow['color'], { stroke: string; fill: string }> = {
  amber: { stroke: 'rgba(245, 158, 11, 0.88)', fill: 'rgba(245, 158, 11, 0.95)' },
  emerald: { stroke: 'rgba(16, 185, 129, 0.88)', fill: 'rgba(16, 185, 129, 0.95)' },
  sky: { stroke: 'rgba(56, 189, 248, 0.88)', fill: 'rgba(56, 189, 248, 0.95)' },
};

export const ChessBoard: React.FC<ChessBoardProps> = ({
  boardMap,
  orientation,
  selectedSquare,
  legalTargets,
  lastMove,
  checkSquare,
  hintSourceSquare,
  arrows,
  disabled = false,
  pendingPromotion,
  onSquareTap,
  onSelectPromotion,
  onCancelPromotion,
}) => {
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  return (
    <div className="relative w-full max-w-[440px] mx-auto aspect-square rounded-xl overflow-hidden shadow-2xl shadow-black/50 ring-1 ring-slate-700/80 chess-board-surface">
      {/* 8x8 Interactive Square Grid */}
      <div
        className="grid grid-cols-8 grid-rows-8 w-full h-full"
        role="grid"
        aria-label="Interactive chessboard"
      >
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const square = `${file}${rank}` as Square;
            const piece = boardMap[square] ?? null;
            const fileNum = file.charCodeAt(0) - 'a'.charCodeAt(0);
            const rankNum = Number(rank) - 1;
            const isLight = (fileNum + rankNum) % 2 === 1;

            const isSelected = selectedSquare === square;
            const isLegalTarget = legalTargets.has(square);
            const isLastMove =
              lastMove?.from === square || lastMove?.to === square;
            const isCheck = checkSquare === square;
            const isHintSource = hintSourceSquare === square;

            // High-contrast tournament slate-sage board squares
            let bgClass = isLight ? 'bg-[#dce4ec]' : 'bg-[#5c7a8a]';
            if (isSelected) {
              bgClass = isLight ? 'bg-[#a7f3d0]' : 'bg-[#10b981]';
            } else if (isLastMove) {
              bgClass = isLight ? 'bg-[#fde68a]' : 'bg-[#b48a38]';
            }

            const coordColor = isLight ? 'text-[#476070]' : 'text-[#dce4ec]/90';

            return (
              <button
                key={square}
                type="button"
                disabled={disabled}
                onClick={() => onSquareTap(square)}
                data-square={square}
                aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}${isLegalTarget ? ' legal move' : ''}`}
                className={`relative flex items-center justify-center w-full h-full p-0 border-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-300 transition-colors duration-100 ${bgClass} ${
                  isHintSource ? 'hint-source-pulse z-10' : ''
                }`}
              >
                {/* Red check radial highlight */}
                {isCheck && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(220,38,38,0.45) 55%, transparent 78%)',
                    }}
                  />
                )}

                {/* Rank coordinate on leftmost column */}
                {fIdx === 0 && (
                  <span
                    className={`absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-bold leading-none pointer-events-none select-none ${coordColor}`}
                  >
                    {rank}
                  </span>
                )}

                {/* File coordinate on bottom row */}
                {rIdx === 7 && (
                  <span
                    className={`absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-bold leading-none pointer-events-none select-none ${coordColor}`}
                  >
                    {file}
                  </span>
                )}

                {/* Chess piece */}
                {piece && (
                  <ChessPiece
                    type={piece.type}
                    color={piece.color}
                    className={`w-[86%] h-[86%] relative z-[2] transition-transform duration-100 ${
                      isSelected ? 'scale-105' : ''
                    }`}
                  />
                )}

                {/* Legal destination indicator: dot for empty square, capture ring for occupied */}
                {isLegalTarget && !piece && (
                  <span className="w-[30%] h-[30%] rounded-full bg-slate-900/35 ring-1 ring-white/20 pointer-events-none z-[3]" />
                )}
                {isLegalTarget && piece && (
                  <span className="absolute inset-[5%] rounded-full border-[4px] sm:border-[5px] border-slate-900/45 pointer-events-none z-[3]" />
                )}
              </button>
            );
          }),
        )}
      </div>

      {/* SVG Arrow Overlay (Stage 2 Hints & Master Kibitz Reveals) */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          <defs>
            {(['amber', 'emerald', 'sky'] as const).map((colorKey) => (
              <marker
                key={colorKey}
                id={`arrowhead-${colorKey}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.7"
                refY="2.1"
                orient="auto"
              >
                <polygon
                  points="0 0, 4.2 2.1, 0 4.2"
                  fill={ARROW_COLORS[colorKey].fill}
                />
              </marker>
            ))}
          </defs>
          {arrows.map((arrow, idx) => {
            const start = squareToBoardPercent(arrow.from, orientation);
            const end = squareToBoardPercent(arrow.to, orientation);
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const len = Math.hypot(dx, dy) || 1;
            // Pull endpoint back slightly so arrowhead lands neatly inside target square
            const shorten = 2.6;
            const ex = end.x - (dx / len) * shorten;
            const ey = end.y - (dy / len) * shorten;
            const sx = start.x + (dx / len) * 1.6;
            const sy = start.y + (dy / len) * 1.6;

            return (
              <line
                key={`${arrow.from}-${arrow.to}-${idx}`}
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke={ARROW_COLORS[arrow.color].stroke}
                strokeWidth="2.1"
                strokeLinecap="round"
                markerEnd={`url(#arrowhead-${arrow.color})`}
              />
            );
          })}
        </svg>
      )}

      {/* Touch-Friendly Pawn Promotion Picker */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-30 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-label="Choose pawn promotion piece"
        >
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-2xl w-full max-w-[290px]">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 text-center mb-3">
              Promote Pawn
            </p>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((pieceType) => (
                <button
                  key={pieceType}
                  type="button"
                  onClick={() => onSelectPromotion(pieceType)}
                  className="aspect-square rounded-xl bg-slate-800 hover:bg-emerald-500/20 active:scale-95 border border-slate-700 hover:border-emerald-400/60 flex items-center justify-center transition"
                  aria-label={`Promote to ${pieceType}`}
                >
                  <ChessPiece
                    type={pieceType}
                    color={pendingPromotion.color}
                    className="w-11 h-11"
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onCancelPromotion}
              className="mt-3 w-full py-1.5 text-xs text-slate-400 hover:text-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
