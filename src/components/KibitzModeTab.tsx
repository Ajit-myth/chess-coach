import React, { useState } from 'react';
import {
  Brain,
  Trophy,
  Cpu,
  UserCheck,
  Sparkles,
  RotateCcw,
  ArrowRight,
  Play,
  Eye,
  Lightbulb,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Scale,
} from 'lucide-react';
import type { KibitzGuessRecord, KibitzPosition } from '../types/chess';

interface KibitzModeTabProps {
  positions: KibitzPosition[];
  currentIndex: number;
  currentRecord: KibitzGuessRecord | null;
  isRevealed: boolean;
  isAnalyzingGuess: boolean;
  kibitzXp: number;
  matchRate: number;
  completedIds: Set<string>;
  replayStep: number;
  isReplaying: boolean;
  onSelectIndex: (index: number) => void;
  onNextPosition: () => void;
  onRetryPosition: () => void;
  onReplayStep: () => void;
  onResetToCritical: () => void;
  onAskCoach: (position: KibitzPosition, guessedSan: string) => Promise<void>;
  aiLoading: boolean;
  aiNote: { source: 'gemini' | 'offline'; rateLimited?: boolean } | null;
}

function formatEvalDelta(cp: number | null): string {
  if (cp === null) return '—';
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export const KibitzModeTab: React.FC<KibitzModeTabProps> = ({
  positions,
  currentIndex,
  currentRecord,
  isRevealed,
  isAnalyzingGuess,
  kibitzXp,
  matchRate,
  completedIds,
  replayStep,
  isReplaying,
  onSelectIndex,
  onNextPosition,
  onRetryPosition,
  onReplayStep,
  onResetToCritical,
  onAskCoach,
  aiLoading,
  aiNote,
}) => {
  const [showThemeHint, setShowThemeHint] = useState(false);
  const position = positions[currentIndex];

  if (!position) return null;

  const humanVsEngineDisagree =
    position.actualMove !== position.engineBestMove;
  const maxReplaySteps = position.replayLine?.length ?? 0;

  return (
    <div className="space-y-3 w-full max-w-full min-w-0">
      {/* Compact XP / Match Rate / Deck Progress Strip */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-xl bg-amber-950/35 border border-amber-500/30 px-2 py-2 text-center">
          <div className="text-sm font-extrabold font-mono text-amber-300 leading-none">
            {kibitzXp}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-amber-200/75 mt-1 font-semibold">
            Intuition XP
          </div>
        </div>
        <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/30 px-2 py-2 text-center">
          <div className="text-sm font-extrabold font-mono text-emerald-300 leading-none">
            {completedIds.size > 0 ? `${matchRate}%` : '—'}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-emerald-200/75 mt-1 font-semibold">
            Match Rate
          </div>
        </div>
        <div className="rounded-xl bg-slate-900 border border-slate-800 px-2 py-2 text-center">
          <div className="text-sm font-extrabold font-mono text-indigo-300 leading-none">
            {completedIds.size}/{positions.length}
          </div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400 mt-1 font-semibold">
            Completed
          </div>
        </div>
      </div>

      {/* Compact 2x6 Position Deck Grid (all 12 visible, zero horizontal overflow) */}
      <div
        className="grid grid-cols-6 gap-1.5 w-full min-w-0"
        aria-label="Championship positions deck"
      >
        {positions.map((pos, idx) => {
          const active = idx === currentIndex;
          const done = completedIds.has(pos.id);
          return (
            <button
              key={pos.id}
              type="button"
              onClick={() => {
                setShowThemeHint(false);
                onSelectIndex(idx);
              }}
              aria-current={active ? 'true' : undefined}
              title={pos.title}
              className={`min-w-0 h-7 px-1 rounded-lg text-[11px] font-bold font-mono border transition active:scale-95 flex items-center justify-center gap-1 ${
                active
                  ? 'bg-indigo-600 border-indigo-400 text-white shadow-sm'
                  : done
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {idx + 1}
              {done && !active && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Position Header Card */}
      <div className="rounded-xl bg-gradient-to-br from-indigo-950/75 via-slate-900 to-slate-900 border border-indigo-500/35 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
            <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
            {position.event}
          </span>
          <span
            className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border ${
              position.difficulty === 'Advanced'
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                : 'bg-sky-500/15 border-sky-400/35 text-sky-300'
            }`}
          >
            {position.difficulty}
          </span>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-slate-50 leading-snug">
            {position.title}
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {position.players} · {position.year}
          </p>
        </div>

        {/* STEP 1: Blind Intuition Prompt (Zero Spoilers) */}
        {!isRevealed && !isAnalyzingGuess && (
          <div className="rounded-lg bg-slate-950/75 border border-slate-800 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Brain className="w-3.5 h-3.5" />
                What would the Grandmaster play here?
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold shrink-0">
                {position.sideToMove === 'w' ? 'White' : 'Black'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              The eval bar is hidden for pure intuition. Tap your candidate
              move directly on the board above to lock your guess and reveal
              the human likelihood bars and Stockfish comparison.
            </p>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setShowThemeHint((v) => !v)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300 hover:text-amber-200 transition"
              >
                <Lightbulb className="w-3 h-3" />
                {showThemeHint ? 'Hide theme hint' : 'Need a theme nudge?'}
              </button>
              {showThemeHint && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200">
                  {position.strategicTheme}
                </span>
              )}
            </div>
          </div>
        )}

        {isAnalyzingGuess && (
          <div className="rounded-lg bg-slate-950/80 border border-indigo-500/35 p-3 flex items-center gap-2 text-xs text-indigo-200">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
            <span>Evaluating your guess with Stockfish 17.1...</span>
          </div>
        )}
      </div>

      {/* STEP 2: Reveal & Compare Card */}
      {isRevealed && currentRecord && (
        <div className="space-y-2.5">
          {/* Verdict & XP Banner */}
          <div
            className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
              currentRecord.matchedHuman
                ? 'bg-emerald-950/55 border-emerald-500/45 text-emerald-100'
                : currentRecord.matchedTopTwo
                  ? 'bg-sky-950/55 border-sky-500/45 text-sky-100'
                  : currentRecord.matchedEngine
                    ? 'bg-indigo-950/55 border-indigo-500/45 text-indigo-100'
                    : 'bg-amber-950/45 border-amber-500/40 text-amber-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {currentRecord.matchedHuman ||
              currentRecord.matchedTopTwo ||
              currentRecord.matchedEngine ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-extrabold leading-tight">
                  {currentRecord.matchedHuman
                    ? 'Grandmaster Intuition Match!'
                    : currentRecord.matchedTopTwo
                      ? 'Top-2 Human Candidate!'
                      : currentRecord.matchedEngine
                        ? 'You Matched Stockfish #1!'
                        : 'Bold Alternative Idea'}
                </p>
                <p className="text-[10px] opacity-85 truncate mt-0.5">
                  Theme: {position.strategicTheme}
                </p>
              </div>
            </div>
            <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-950/70 border border-white/10 text-[11px] font-extrabold font-mono text-amber-300">
              +{currentRecord.xpEarned} XP
            </span>
          </div>

          {/* Human Practicality vs. Engine Perfection Tension Badge */}
          {humanVsEngineDisagree && (
            <div className="rounded-lg bg-indigo-950/60 border border-indigo-400/35 px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] text-indigo-200 font-semibold">
              <Scale className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Human Practicality vs. Engine Perfection</span>
            </div>
          )}

          {/* Side-by-Side 3-Card Comparison */}
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-xl bg-slate-900 border border-sky-500/35 p-2 text-center min-w-0">
              <div className="text-[9px] uppercase tracking-wider font-bold text-sky-300 flex items-center justify-center gap-1">
                <Eye className="w-3 h-3 shrink-0" />
                <span className="truncate">Your Guess</span>
              </div>
              <div className="text-base font-extrabold font-mono text-slate-50 mt-1 truncate">
                {currentRecord.guessedSan}
              </div>
              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                Δ {formatEvalDelta(currentRecord.evalDeltaCp)}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900 border border-emerald-500/40 p-2 text-center min-w-0">
              <div className="text-[9px] uppercase tracking-wider font-bold text-emerald-300 flex items-center justify-center gap-1">
                <UserCheck className="w-3 h-3 shrink-0" />
                <span className="truncate">Human GM</span>
              </div>
              <div className="text-base font-extrabold font-mono text-emerald-300 mt-1 truncate">
                {position.actualMove}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                Actual game
              </div>
            </div>

            <div className="rounded-xl bg-slate-900 border border-amber-500/35 p-2 text-center min-w-0">
              <div className="text-[9px] uppercase tracking-wider font-bold text-amber-300 flex items-center justify-center gap-1">
                <Cpu className="w-3 h-3 shrink-0" />
                <span className="truncate">Stockfish</span>
              </div>
              <div className="text-base font-extrabold font-mono text-amber-300 mt-1 truncate">
                {position.engineBestMove}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {humanVsEngineDisagree ? 'Disagrees' : 'Agrees'}
              </div>
            </div>
          </div>

          {/* Human Likelihood Bars */}
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Human Candidate Likelihoods
            </h4>
            <div className="space-y-2">
              {position.humanCandidates.map((cand) => {
                const isActual = cand.move === position.actualMove;
                const isGuess = cand.move === currentRecord.guessedSan;
                const isEngine = cand.move === position.engineBestMove;
                return (
                  <div key={cand.move} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono font-extrabold text-slate-100 shrink-0">
                          {cand.move}
                        </span>
                        <span className="text-slate-400 truncate">
                          {cand.label}
                        </span>
                        {isActual && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                            GM
                          </span>
                        )}
                        {isEngine && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-500/20 text-amber-300 shrink-0">
                            SF
                          </span>
                        )}
                        {isGuess && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-sky-500/20 text-sky-300 shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-bold text-slate-200 shrink-0">
                        {cand.likelihood}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isActual
                            ? 'bg-emerald-500'
                            : isGuess
                              ? 'bg-sky-400'
                              : isEngine
                                ? 'bg-amber-400'
                                : 'bg-slate-600'
                        }`}
                        style={{ width: `${cand.likelihood}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Curated 2-Sentence Explanation */}
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs text-slate-200 leading-relaxed">
            {position.explanation}
          </div>

          {/* Optional AI Deep-Dive Hook */}
          <div className="rounded-xl bg-slate-950/75 border border-sky-500/25 p-3 space-y-2">
            {currentRecord.aiDeepDive ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    <Sparkles className="w-3 h-3" />
                    Coach Deep-Dive
                  </span>
                  {aiNote && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {aiNote.source === 'gemini'
                        ? 'Gemini 2.5 Flash'
                        : aiNote.rateLimited
                          ? 'Offline Fallback (429)'
                          : 'Offline Heuristic'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {currentRecord.aiDeepDive}
                </p>
              </>
            ) : (
              <button
                type="button"
                disabled={aiLoading}
                onClick={() =>
                  void onAskCoach(position, currentRecord.guessedSan)
                }
                className="w-full py-2 px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Asking Coach...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Ask Coach: Why Human vs. Engine?
                  </>
                )}
              </button>
            )}
          </div>

          {/* Replay / Retry / Next Controls */}
          <div className="grid grid-cols-3 gap-2">
            {maxReplaySteps > 0 ? (
              <button
                type="button"
                onClick={
                  isReplaying && replayStep >= maxReplaySteps
                    ? onResetToCritical
                    : onReplayStep
                }
                className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold transition active:scale-95"
              >
                {isReplaying && replayStep >= maxReplaySteps ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    {replayStep > 0
                      ? `Step ${replayStep}/${maxReplaySteps}`
                      : 'Replay'}
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onResetToCritical}
                className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setShowThemeHint(false);
                onRetryPosition();
              }}
              className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Try Again
            </button>

            <button
              type="button"
              onClick={() => {
                setShowThemeHint(false);
                onNextPosition();
              }}
              className="flex items-center justify-center gap-1 py-2 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition active:scale-95"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
