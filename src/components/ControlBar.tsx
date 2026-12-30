import React from 'react';
import { Lightbulb, Undo2, ArrowUpDown, RotateCcw } from 'lucide-react';
import type { ProgressiveHint } from '../types/chess';

interface ControlBarProps {
  hint: ProgressiveHint | null;
  hintLoading: boolean;
  canHint: boolean;
  canTakeback: boolean;
  fairPlayLocked?: boolean;
  isLiveMatch?: boolean;
  takebackPending?: boolean;
  onHint: () => void;
  onTakeback: () => void;
  onFlip: () => void;
  onReset: () => void;
}

export const ControlBar: React.FC<ControlBarProps> = ({
  hint,
  hintLoading,
  canHint,
  canTakeback,
  fairPlayLocked = false,
  isLiveMatch = false,
  takebackPending = false,
  onHint,
  onTakeback,
  onFlip,
  onReset,
}) => {
  const hintLabel = fairPlayLocked
    ? 'Fair Play'
    : hintLoading
      ? 'Thinking'
      : hint?.stage === 1
        ? 'Line 2/2'
        : hint?.stage === 2
          ? 'Hint Shown'
          : 'Coach Hint';

  const takebackLabel = isLiveMatch
    ? takebackPending
      ? 'Requested'
      : 'Ask Undo'
    : 'Takeback';

  const resetLabel = isLiveMatch ? 'Leave' : 'Reset';

  const hintActiveClass =
    hint?.stage === 1
      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
      : hint?.stage === 2
        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
        : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-amber-400/50 hover:text-amber-200';

  return (
    <div className="w-full max-w-[440px] mx-auto grid grid-cols-4 gap-2">
      <button
        type="button"
        onClick={onHint}
        disabled={!canHint || hintLoading}
        className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-xl border text-[11px] font-semibold transition active:scale-95 disabled:opacity-40 disabled:active:scale-100 ${hintActiveClass}`}
      >
        <Lightbulb
          className={`w-4 h-4 ${
            hint?.stage === 1
              ? 'text-amber-400 animate-pulse'
              : hint?.stage === 2
                ? 'text-emerald-400'
                : 'text-amber-400'
          }`}
        />
        <span className="truncate max-w-full">{hintLabel}</span>
      </button>

      <button
        type="button"
        onClick={onTakeback}
        disabled={!canTakeback || takebackPending}
        className="flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 text-[11px] font-semibold transition active:scale-95 disabled:opacity-40 disabled:active:scale-100"
      >
        <Undo2 className="w-4 h-4 text-sky-400" />
        <span className="truncate max-w-full">{takebackLabel}</span>
      </button>

      <button
        type="button"
        onClick={onFlip}
        className="flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 text-[11px] font-semibold transition active:scale-95"
      >
        <ArrowUpDown className="w-4 h-4 text-slate-300" />
        <span>Flip Board</span>
      </button>

      <button
        type="button"
        onClick={onReset}
        className="flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 hover:border-rose-500/40 hover:text-rose-200 text-[11px] font-semibold transition active:scale-95"
      >
        <RotateCcw className="w-4 h-4 text-rose-400" />
        <span>{resetLabel}</span>
      </button>
    </div>
  );
};
