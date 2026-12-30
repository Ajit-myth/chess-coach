import React from 'react';
import {
  Play,
  CheckCircle2,
  Trophy,
  Compass,
  Swords,
  Sparkles,
  Users,
} from 'lucide-react';
import { STRATEGY_LABS } from '../data/strategyLabs';
import type { Color } from 'chess.js';
import type { StrategyLab } from '../types/chess';

interface StrategyLabsTabProps {
  activeLabId: string | null;
  activeKibitzId: string | null;
  labsTried: string[];
  kibitzSolvedIds: string[];
  onStartStandardGame: (color: Color) => void;
  onLaunchLab: (lab: StrategyLab, kibitzIndex?: number) => void;
  onOpenLiveMatch: () => void;
}

export const StrategyLabsTab: React.FC<StrategyLabsTabProps> = ({
  activeLabId,
  activeKibitzId,
  labsTried,
  kibitzSolvedIds,
  onStartStandardGame,
  onLaunchLab,
  onOpenLiveMatch,
}) => {
  return (
    <div className="space-y-3">
      {/* Play a Friend Live Invite Card */}
      <div className="rounded-xl bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/35 p-3 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-100">
              Play a Friend Live (Invite Link)
            </h3>
            <p className="text-[11px] text-slate-400 truncate">
              Share a P2P link · Fair-Play lock &amp; post-game review
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenLiveMatch}
          className="shrink-0 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition active:scale-95"
        >
          Challenge
        </button>
      </div>

      {/* Free Sparring Quick Start */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="text-xs font-bold text-slate-100">
                Standard Sparring Game
              </h3>
              <p className="text-[11px] text-slate-400">
                Full opening-to-endgame practice from move 1
              </p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onStartStandardGame('w')}
            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition active:scale-95"
          >
            Play as White
          </button>
          <button
            type="button"
            onClick={() => onStartStandardGame('b')}
            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition active:scale-95"
          >
            Play as Black
          </button>
        </div>
      </div>

      {/* Curated Strategy Labs */}
      <div className="flex items-center gap-1.5 px-0.5 pt-1">
        <Compass className="w-3.5 h-3.5 text-emerald-400" />
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Curated Strategy Labs &amp; Intuition Drills
        </h3>
      </div>

      <div className="space-y-2.5">
        {STRATEGY_LABS.map((lab) => {
          const isActive = activeLabId === lab.id;
          const isTried = labsTried.includes(lab.id);
          const isKibitz = lab.mode === 'kibitz';

          return (
            <div
              key={lab.id}
              className={`rounded-xl p-3.5 border transition ${
                isActive
                  ? 'bg-emerald-950/30 border-emerald-500/50 shadow-md shadow-emerald-950/30'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${
                        isKibitz
                          ? 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {lab.tag}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {lab.playerColor === 'w' ? 'Play White' : 'Play Black'}
                    </span>
                    {isTried && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        Practiced
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    {isKibitz && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    {lab.title}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5 leading-snug">
                    {lab.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchLab(lab, 0)}
                  className={`shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold transition active:scale-95 ${
                    isKibitz
                      ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-slate-950'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {isActive ? 'Restart' : 'Start'}
                </button>
              </div>

              {/* Concept chips */}
              <div className="flex flex-wrap gap-1.5 my-2">
                {lab.concepts.map((concept) => (
                  <span
                    key={concept}
                    className="text-[10px] px-2 py-0.5 rounded-md bg-slate-950/80 border border-slate-800 text-slate-300"
                  >
                    {concept}
                  </span>
                ))}
              </div>

              {/* Strategic mini-lesson goals */}
              <ul className="space-y-1 text-[11px] text-slate-300/90 leading-relaxed pl-3.5 list-disc marker:text-emerald-500">
                {lab.strategicGoals.slice(0, 2).map((goal, idx) => (
                  <li key={idx}>{goal}</li>
                ))}
              </ul>

              {/* Direct World Championship position picks for Kibitz mode */}
              {lab.kibitzChallenges && lab.kibitzChallenges.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-800/90">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 mb-1.5 flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    World Championship Positions ({kibitzSolvedIds.length}/
                    {lab.kibitzChallenges.length} solved)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {lab.kibitzChallenges.map((ch, idx) => {
                      const solved = kibitzSolvedIds.includes(ch.id);
                      const selected = activeKibitzId === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => onLaunchLab(lab, idx)}
                          className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition active:scale-95 ${
                            selected
                              ? 'bg-indigo-500/25 border-indigo-400/60 text-indigo-100'
                              : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-indigo-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold truncate">
                              {ch.title}
                            </span>
                            {solved && (
                              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate">
                            {ch.event}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
