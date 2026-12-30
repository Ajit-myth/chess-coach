import React from 'react';
import { EyeOff, Cpu, ShieldCheck } from 'lucide-react';
import { cpToWinPercent, formatEval } from '../services/aiCoach';

interface EvalBarProps {
  scoreCp: number;
  mate: number | null;
  depth: number;
  isAnalyzing: boolean;
  engineReady: boolean;
  hiddenForKibitz?: boolean;
  hiddenForFairPlay?: boolean;
}

export const EvalBar: React.FC<EvalBarProps> = ({
  scoreCp,
  mate,
  depth,
  isAnalyzing,
  engineReady,
  hiddenForKibitz = false,
  hiddenForFairPlay = false,
}) => {
  if (hiddenForFairPlay) {
    return (
      <div className="w-full max-w-[440px] mx-auto px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/35 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-emerald-200 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Fair-Play Lock — Eval Unlocks After Game</span>
        </div>
        <span className="text-[11px] text-emerald-300/80 font-mono">Live</span>
      </div>
    );
  }

  if (hiddenForKibitz) {
    return (
      <div className="w-full max-w-[440px] mx-auto px-3 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-500/30 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-indigo-200 font-medium">
          <EyeOff className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span>Eval Hidden — Trust Your Intuition</span>
        </div>
        <span className="text-[11px] text-indigo-300/80 font-mono">Kibitz</span>
      </div>
    );
  }

  const whitePct =
    mate !== null
      ? mate > 0
        ? 97
        : 3
      : Math.max(4, Math.min(96, cpToWinPercent(scoreCp)));

  const evalText = formatEval(scoreCp, mate);
  const whiteAhead = mate !== null ? mate > 0 : scoreCp >= 0;

  return (
    <div className="w-full max-w-[440px] mx-auto flex items-center gap-2">
      <div
        className="relative flex-1 h-5 rounded-lg overflow-hidden bg-slate-800 border border-slate-700/80 shadow-inner"
        role="meter"
        aria-label="Position evaluation"
        aria-valuenow={Math.round(whitePct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {/* White advantage fill */}
        <div
          className="h-full bg-gradient-to-r from-slate-100 to-slate-200 transition-all duration-500 ease-out"
          style={{ width: `${whitePct}%` }}
        />
        {/* Center equality tick */}
        <div className="absolute inset-y-0 left-1/2 w-[1.5px] bg-slate-500/70 pointer-events-none" />

        {/* Numeric evaluation label */}
        <span
          className={`absolute top-1/2 -translate-y-1/2 text-[11px] font-bold font-mono tracking-tight px-1.5 select-none ${
            whiteAhead
              ? 'left-1 text-slate-900'
              : 'right-1 text-slate-100'
          }`}
        >
          {evalText}
        </span>
      </div>

      <div
        className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900/90 border border-slate-800 text-[10px] font-mono text-slate-400"
        title="Local Stockfish 17.1 WASM analysis depth"
      >
        <Cpu
          className={`w-3 h-3 ${
            isAnalyzing
              ? 'text-emerald-400 animate-pulse'
              : engineReady
                ? 'text-emerald-500/80'
                : 'text-amber-400'
          }`}
        />
        <span>{engineReady ? (depth > 0 ? `d${depth}` : 'SF17') : 'Init'}</span>
      </div>
    </div>
  );
};
