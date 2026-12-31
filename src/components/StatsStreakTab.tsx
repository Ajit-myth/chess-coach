import React, { useState } from 'react';
import {
  Flame,
  Target,
  ShieldCheck,
  Trophy,
  Cpu,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CoachStats } from '../types/chess';
import {
  ALL_THEMES,
  getAverageAccuracy,
  getKibitzMatchRate,
} from '../services/statsStorage';
import { KIBITZ_POSITIONS } from '../data/kibitzPositions';
import { hasGeminiApiKey } from '../services/aiCoach';

interface StatsStreakTabProps {
  stats: CoachStats;
  engineReady: boolean;
  geminiReady: boolean;
  onResetStats: () => void;
}

export const StatsStreakTab: React.FC<StatsStreakTabProps> = ({
  stats,
  engineReady,
  geminiReady,
  onResetStats,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const avgAccuracy = getAverageAccuracy(stats);
  const geminiEnabled = geminiReady || hasGeminiApiKey();

  const sortedThemes = [...ALL_THEMES].sort(
    (a, b) => (stats.themes[b]?.count ?? 0) - (stats.themes[a]?.count ?? 0),
  );

  return (
    <div className="space-y-3">
      {/* Hero Streak + Accuracy Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-gradient-to-br from-amber-950/50 to-slate-900 border border-amber-500/30 p-3.5">
          <div className="flex items-center gap-1.5 text-amber-400 text-[11px] font-bold uppercase tracking-wider mb-1">
            <Flame className="w-4 h-4" />
            Daily Streak
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold text-slate-50 font-mono">
              {stats.streakDays}
            </span>
            <span className="text-xs text-slate-400">
              {stats.streakDays === 1 ? 'day' : 'days'}
            </span>
          </div>
          <p className="text-[11px] text-amber-200/80 mt-1">
            {stats.todayMoves > 0
              ? `${stats.todayMoves} moves coached today`
              : 'Play a move to spark today’s streak'}
          </p>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-emerald-950/50 to-slate-900 border border-emerald-500/30 p-3.5">
          <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-bold uppercase tracking-wider mb-1">
            <Target className="w-4 h-4" />
            Accuracy
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-extrabold text-slate-50 font-mono">
              {stats.totalMovesAnalyzed > 0 ? `${avgAccuracy}%` : '—'}
            </span>
          </div>
          <p className="text-[11px] text-emerald-200/80 mt-1">
            {stats.totalMovesAnalyzed > 0
              ? `Across ${stats.totalMovesAnalyzed} analyzed moves`
              : 'Make moves to track precision'}
          </p>
        </div>
      </div>

      {/* Compact Secondary Metrics */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 text-center">
          <div className="text-base font-bold font-mono text-emerald-300">
            {stats.bestMovesFound}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Best Moves</div>
        </div>
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 text-center">
          <div className="text-base font-bold font-mono text-sky-300 flex items-center justify-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            {stats.blundersAvoided}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Clean Moves</div>
        </div>
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 text-center">
          <div className="text-base font-bold font-mono text-indigo-300 flex items-center justify-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {Object.keys(stats.kibitzRecords).length}/{KIBITZ_POSITIONS.length}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Kibitz ({stats.kibitzXp} XP
            {Object.keys(stats.kibitzRecords).length > 0
              ? ` · ${getKibitzMatchRate(stats)}%`
              : ''}
            )
          </div>
        </div>
      </div>

      {/* Tactical & Positional Themes Practiced */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
        <h3 className="text-xs font-bold text-slate-100 mb-2.5">
          Tactical &amp; Positional Themes Practiced
        </h3>
        <div className="space-y-2.5">
          {sortedThemes.map((theme) => {
            const item = stats.themes[theme] ?? { count: 0, goodMoves: 0 };
            const pct =
              item.count > 0
                ? Math.round((item.goodMoves / item.count) * 100)
                : 0;
            return (
              <div key={theme}>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-slate-200 font-medium">{theme}</span>
                  <span className="font-mono text-slate-400">
                    {item.count > 0
                      ? `${pct}% · ${item.count}x`
                      : 'Not yet practiced'}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      item.count === 0
                        ? 'bg-slate-700'
                        : pct >= 70
                          ? 'bg-emerald-500'
                          : pct >= 45
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                    }`}
                    style={{ width: `${item.count > 0 ? Math.max(8, pct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Engine & Offline Coach Diagnostics */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            Stockfish 17.1 WASM (Local Worker)
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              engineReady
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {engineReady ? 'Ready · Offline' : 'Loading...'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            Coaching Engine
          </span>
          <span className="text-[10px] font-semibold text-slate-300">
            {geminiEnabled
              ? 'Gemini AI + Offline Fallback'
              : '100% Offline Rule Analyzer'}
          </span>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Stored locally on this device
          </span>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-400 transition"
            >
              <Trash2 className="w-3 h-3" />
              Reset Stats
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="text-[11px] text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetStats();
                  setConfirmReset(false);
                }}
                className="text-[11px] font-bold text-rose-400 hover:text-rose-300"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
