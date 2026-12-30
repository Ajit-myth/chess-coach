import type { CoachStats, CoachingTheme, MoveQuality } from '../types/chess';

const STORAGE_KEY = 'chess_coach_stats_v1';

export const ALL_THEMES: CoachingTheme[] = [
  'Center Control',
  'King Safety',
  'Piece Activity',
  'Tactical Alertness',
  'Pawn Structure',
  'Endgame Opposition',
  'Gambit Initiative',
  'Master Intuition',
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateString(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyThemes(): CoachStats['themes'] {
  const record = {} as CoachStats['themes'];
  for (const theme of ALL_THEMES) {
    record[theme] = { count: 0, goodMoves: 0 };
  }
  return record;
}

export function createDefaultStats(): CoachStats {
  return {
    streakDays: 0,
    lastActiveDate: null,
    todayMoves: 0,
    totalMovesAnalyzed: 0,
    cumulativeAccuracySum: 0,
    blundersAvoided: 0,
    blundersMade: 0,
    bestMovesFound: 0,
    labsTried: [],
    kibitzSolvedIds: [],
    kibitzAttempts: 0,
    themes: createEmptyThemes(),
  };
}

export function loadStats(): CoachStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultStats();
    const parsed = JSON.parse(raw) as Partial<CoachStats>;
    const defaults = createDefaultStats();
    const today = getTodayDateString();
    const yesterday = getYesterdayDateString();

    const themes = createEmptyThemes();
    if (parsed.themes) {
      for (const theme of ALL_THEMES) {
        if (parsed.themes[theme]) {
          themes[theme] = {
            count: Number(parsed.themes[theme].count) || 0,
            goodMoves: Number(parsed.themes[theme].goodMoves) || 0,
          };
        }
      }
    }

    const lastActive = parsed.lastActiveDate ?? null;
    const isStreakAlive = lastActive === today || lastActive === yesterday;

    return {
      ...defaults,
      ...parsed,
      streakDays: isStreakAlive ? Number(parsed.streakDays) || 0 : 0,
      todayMoves: lastActive === today ? Number(parsed.todayMoves) || 0 : 0,
      labsTried: Array.isArray(parsed.labsTried) ? parsed.labsTried : [],
      kibitzSolvedIds: Array.isArray(parsed.kibitzSolvedIds)
        ? parsed.kibitzSolvedIds
        : [],
      themes,
    };
  } catch {
    return createDefaultStats();
  }
}

export function saveStats(stats: CoachStats): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors in private browsing modes
  }
}

function touchDailyActivity(stats: CoachStats): CoachStats {
  const today = getTodayDateString();
  const yesterday = getYesterdayDateString();

  if (stats.lastActiveDate === today) {
    return stats;
  }

  const nextStreak =
    stats.lastActiveDate === yesterday ? stats.streakDays + 1 : 1;

  return {
    ...stats,
    streakDays: nextStreak,
    lastActiveDate: today,
    todayMoves: 0,
  };
}

export function recordAnalyzedMove(
  prev: CoachStats,
  params: {
    accuracy: number;
    quality: MoveQuality;
    themes: CoachingTheme[];
  },
): CoachStats {
  const active = touchDailyActivity(prev);
  const isStrong =
    params.quality === 'brilliant' ||
    params.quality === 'best' ||
    params.quality === 'good';

  const nextThemes = { ...active.themes };
  for (const theme of params.themes) {
    const existing = nextThemes[theme] ?? { count: 0, goodMoves: 0 };
    nextThemes[theme] = {
      count: existing.count + 1,
      goodMoves: existing.goodMoves + (isStrong ? 1 : 0),
    };
  }

  const updated: CoachStats = {
    ...active,
    todayMoves: active.todayMoves + 1,
    totalMovesAnalyzed: active.totalMovesAnalyzed + 1,
    cumulativeAccuracySum: active.cumulativeAccuracySum + params.accuracy,
    bestMovesFound:
      active.bestMovesFound +
      (params.quality === 'best' || params.quality === 'brilliant' ? 1 : 0),
    blundersAvoided: active.blundersAvoided + (params.quality !== 'blunder' ? 1 : 0),
    blundersMade: active.blundersMade + (params.quality === 'blunder' ? 1 : 0),
    themes: nextThemes,
  };

  saveStats(updated);
  return updated;
}

export function recordLabLaunch(prev: CoachStats, labId: string): CoachStats {
  const active = touchDailyActivity(prev);
  if (active.labsTried.includes(labId)) {
    saveStats(active);
    return active;
  }
  const updated: CoachStats = {
    ...active,
    labsTried: [...active.labsTried, labId],
  };
  saveStats(updated);
  return updated;
}

export function recordKibitzResult(
  prev: CoachStats,
  challengeId: string,
  solved: boolean,
  theme: CoachingTheme,
): CoachStats {
  const active = touchDailyActivity(prev);
  const solvedSet = new Set(active.kibitzSolvedIds);
  if (solved) solvedSet.add(challengeId);

  const nextThemes = { ...active.themes };
  for (const t of [theme, 'Master Intuition' as CoachingTheme]) {
    const existing = nextThemes[t] ?? { count: 0, goodMoves: 0 };
    nextThemes[t] = {
      count: existing.count + 1,
      goodMoves: existing.goodMoves + (solved ? 1 : 0),
    };
  }

  const updated: CoachStats = {
    ...active,
    todayMoves: active.todayMoves + 1,
    kibitzAttempts: active.kibitzAttempts + 1,
    kibitzSolvedIds: Array.from(solvedSet),
    themes: nextThemes,
  };
  saveStats(updated);
  return updated;
}

export function getAverageAccuracy(stats: CoachStats): number {
  if (stats.totalMovesAnalyzed === 0) return 0;
  return Math.round(stats.cumulativeAccuracySum / stats.totalMovesAnalyzed);
}

export function resetAllStats(): CoachStats {
  const fresh = createDefaultStats();
  saveStats(fresh);
  return fresh;
}
