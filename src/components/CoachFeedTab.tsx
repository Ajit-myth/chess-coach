import React from 'react';
import {
  Sparkles,
  Lightbulb,
  ArrowRight,
  Trophy,
  RotateCcw,
  Swords,
  CheckCircle2,
  AlertTriangle,
  Zap,
  BookOpen,
} from 'lucide-react';
import type {
  CoachFeedEntry,
  KibitzChallenge,
  MoveQuality,
  ProgressiveHint,
  StrategyLab,
} from '../types/chess';

export interface KibitzOutcome {
  challenge: KibitzChallenge;
  playedSan: string;
  playedUci: string;
  verdict: 'master' | 'strong' | 'different';
  evalAfterText: string;
  topEngineLine: string;
}

interface CoachFeedTabProps {
  entries: CoachFeedEntry[];
  hint: ProgressiveHint | null;
  onAdvanceHint: () => void;
  moveHistorySan: string[];
  activeLab: StrategyLab | null;
  kibitzChallenge: KibitzChallenge | null;
  kibitzOutcome: KibitzOutcome | null;
  kibitzIndex: number;
  kibitzTotal: number;
  onNextKibitz: () => void;
  onRetryKibitz: () => void;
  onSparFromKibitz: () => void;
  isEngineThinking: boolean;
}

const QUALITY_STYLES: Record<
  MoveQuality,
  { badge: string; border: string; label: string }
> = {
  brilliant: {
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
    border: 'border-cyan-500/35',
    label: 'Brilliant',
  },
  best: {
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    border: 'border-emerald-500/30',
    label: 'Best',
  },
  good: {
    badge: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
    border: 'border-slate-800',
    label: 'Good',
  },
  inaccuracy: {
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    border: 'border-amber-500/30',
    label: 'Inaccuracy',
  },
  mistake: {
    badge: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
    border: 'border-orange-500/35',
    label: 'Mistake',
  },
  blunder: {
    badge: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    border: 'border-rose-500/40',
    label: 'Blunder',
  },
  book: {
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
    border: 'border-indigo-500/30',
    label: 'Lab Setup',
  },
  info: {
    badge: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
    border: 'border-slate-800',
    label: 'Coach',
  },
};

export const CoachFeedTab: React.FC<CoachFeedTabProps> = ({
  entries,
  hint,
  onAdvanceHint,
  moveHistorySan,
  activeLab,
  kibitzChallenge,
  kibitzOutcome,
  kibitzIndex,
  kibitzTotal,
  onNextKibitz,
  onRetryKibitz,
  onSparFromKibitz,
  isEngineThinking,
}) => {
  return (
    <div className="space-y-3">
      {/* Kibitz World Championship Challenge Card */}
      {kibitzChallenge && (
        <div className="rounded-xl bg-gradient-to-br from-indigo-950/90 via-slate-900 to-slate-900 border border-indigo-500/40 p-3.5 shadow-lg">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Kibitz {kibitzIndex + 1}/{kibitzTotal} · {kibitzChallenge.event}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
              {kibitzChallenge.playerColor === 'w' ? 'White to move' : 'Black to move'}
            </span>
          </div>

          <h3 className="text-sm font-bold text-slate-100">
            {kibitzChallenge.title}
          </h3>
          <p className="text-[11px] text-slate-400 mb-2">
            {kibitzChallenge.players}
          </p>

          {!kibitzOutcome ? (
            <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 text-xs text-slate-200 leading-relaxed">
              {kibitzChallenge.prompt}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div
                className={`rounded-lg p-2.5 border text-xs leading-relaxed ${
                  kibitzOutcome.verdict === 'master'
                    ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-100'
                    : kibitzOutcome.verdict === 'strong'
                      ? 'bg-sky-950/60 border-sky-500/40 text-sky-100'
                      : 'bg-amber-950/50 border-amber-500/40 text-amber-100'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold mb-1">
                  {kibitzOutcome.verdict === 'master' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        World Champion Intuition! You found{' '}
                        {kibitzChallenge.masterMoveSan}!
                      </span>
                    </>
                  ) : kibitzOutcome.verdict === 'strong' ? (
                    <>
                      <Zap className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>
                        Strong practical move ({kibitzOutcome.playedSan}) — the
                        master chose {kibitzChallenge.masterMoveSan}
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        You played {kibitzOutcome.playedSan} · Master move:{' '}
                        {kibitzChallenge.masterMoveSan} (green arrow)
                      </span>
                    </>
                  )}
                </div>
                <p className="text-slate-200/95">
                  {kibitzChallenge.masterRationale}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-300 font-mono">
                  Eval: {kibitzOutcome.evalAfterText}
                  {kibitzOutcome.topEngineLine
                    ? ` · SF17: ${kibitzOutcome.topEngineLine}`
                    : ''}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onRetryKibitz}
                  className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry
                </button>
                <button
                  type="button"
                  onClick={onSparFromKibitz}
                  className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold transition active:scale-95"
                >
                  <Swords className="w-3.5 h-3.5" />
                  Spar Here
                </button>
                <button
                  type="button"
                  onClick={onNextKibitz}
                  className="flex items-center justify-center gap-1 py-2 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition active:scale-95"
                >
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2-Stage Progressive Hint Card */}
      {hint && (
        <div
          className={`rounded-xl p-3.5 border shadow-md ${
            hint.stage === 1
              ? 'bg-amber-950/40 border-amber-500/45'
              : 'bg-emerald-950/40 border-emerald-500/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Lightbulb className="w-3.5 h-3.5" />
              {hint.stage === 1
                ? 'Hint Stage 1 · Strategic Nudge'
                : `Hint Stage 2 · Candidate Line (${hint.san})`}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-900/80 text-slate-300 border border-slate-700">
              {hint.theme}
            </span>
          </div>

          <p className="text-xs text-slate-100 leading-relaxed">
            {hint.stage === 1 ? hint.nudge : hint.justification}
          </p>

          {hint.stage === 1 ? (
            <button
              type="button"
              onClick={onAdvanceHint}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 transition active:scale-95"
            >
              Reveal Exact Move &amp; 2-Move Line
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            hint.continuationSan.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {hint.continuationSan.map((m, i) => (
                  <span
                    key={`${m}-${i}`}
                    className={`text-[11px] font-mono px-2 py-0.5 rounded-md border ${
                      i === 0
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 font-bold'
                        : 'bg-slate-900/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    {m}
                  </span>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Active Strategy Lab Reminder Banner (for non-kibitz labs) */}
      {activeLab && activeLab.mode === 'sparring' && (
        <div className="rounded-xl bg-slate-900/80 border border-emerald-500/25 px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-200 truncate">
                Lab: {activeLab.title}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {activeLab.strategicGoals[0]}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Compact Algebraic Move History Strip */}
      {moveHistorySan.length > 0 && (
        <div className="rounded-lg bg-slate-900/70 border border-slate-800/90 px-2.5 py-1.5 overflow-x-auto coach-scroll">
          <div className="flex items-center gap-1.5 text-[11px] font-mono whitespace-nowrap text-slate-300">
            <span className="text-slate-500 text-[10px] uppercase tracking-wider mr-1">
              Moves
            </span>
            {moveHistorySan.map((san, idx) => (
              <React.Fragment key={`${san}-${idx}`}>
                {idx % 2 === 0 && (
                  <span className="text-slate-500">{Math.floor(idx / 2) + 1}.</span>
                )}
                <span
                  className={
                    idx === moveHistorySan.length - 1
                      ? 'px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-bold'
                      : 'text-slate-300'
                  }
                >
                  {san}
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Thinking Status Pill */}
      {isEngineThinking && (
        <div className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 flex items-center gap-2 text-xs text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>Sparring partner is calculating a reply...</span>
        </div>
      )}

      {/* Strategic Commentary Cards */}
      <div className="space-y-2.5">
        {entries.map((entry) => {
          const style = QUALITY_STYLES[entry.quality];
          return (
            <article
              key={entry.id}
              className={`rounded-xl bg-slate-900/90 border ${style.border} p-3 transition`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border shrink-0 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                  <h4 className="text-xs font-bold text-slate-100 truncate">
                    {entry.coaching ? entry.coaching.headline : entry.title}
                  </h4>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {entry.evalDisplay && (
                    <span className="text-[11px] font-mono text-slate-400">
                      {entry.evalDisplay}
                    </span>
                  )}
                  {entry.source === 'gemini' && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[10px] text-sky-300 bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 rounded"
                      title="Enhanced by Gemini Coach"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      AI
                    </span>
                  )}
                </div>
              </div>

              {entry.coaching ? (
                <div className="mt-1.5 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-200 border border-indigo-400/35">
                      {entry.coaching.motifTag}
                    </span>
                  </div>

                  <div className="text-xs leading-relaxed text-slate-200">
                    <span className="font-bold text-rose-300">
                      What went wrong:{' '}
                    </span>
                    {entry.coaching.whatWentWrong}
                  </div>

                  <div className="text-xs leading-relaxed text-slate-200">
                    <span className="font-bold text-emerald-300">
                      Winning idea:{' '}
                    </span>
                    {entry.coaching.theWinningIdea}
                  </div>

                  <div className="rounded-lg bg-amber-950/35 border border-amber-500/30 px-2.5 py-1.5 text-[11px] text-amber-100 leading-relaxed flex items-start gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-amber-300">Checklist: </strong>
                      {entry.coaching.ruleOfThumb}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {entry.summary}
                  </p>

                  {entry.detail && (
                    <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                      {entry.detail}
                    </p>
                  )}
                </>
              )}

              {entry.betterLine && (
                <div className="mt-2 rounded-lg bg-slate-950/80 border border-slate-800 px-2.5 py-1.5 text-[11px] font-mono text-emerald-300">
                  Best line: {entry.betterLine}
                </div>
              )}

              {entry.themes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {entry.themes.map((theme) => (
                    <span
                      key={theme}
                      className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800/90 text-slate-300 border border-slate-700/70"
                    >
                      {theme}
                    </span>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
