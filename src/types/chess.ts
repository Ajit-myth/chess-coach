import type { Color, PieceSymbol, Square } from 'chess.js';

export type SparringPersonalityId =
  | 'club'
  | 'tactician'
  | 'grinder'
  | 'stockfish';

export interface SparringPersonality {
  id: SparringPersonalityId;
  name: string;
  shortName: string;
  eloLabel: string;
  description: string;
  skillLevel: number;
  uciElo?: number;
  depth: number;
  movetimeMs: number;
  blunderChance: number;
  accentClass: string;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreCp: number; // Always normalized from White's perspective (+ = White better, - = Black better)
  mate: number | null; // Positive = White mates in N, Negative = Black mates in N
  pvUci: string[];
  pvSan: string[];
  bestMoveUci: string;
  bestMoveSan: string;
}

export interface EngineAnalysis {
  fen: string;
  depth: number;
  scoreCp: number; // White's perspective
  mate: number | null;
  lines: EngineLine[];
  bestMoveUci: string | null;
}

export type MoveQuality =
  | 'brilliant'
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'book'
  | 'info';

export type CoachingTheme =
  | 'Center Control'
  | 'King Safety'
  | 'Piece Activity'
  | 'Tactical Alertness'
  | 'Pawn Structure'
  | 'Endgame Opposition'
  | 'Gambit Initiative'
  | 'Master Intuition';

export type CoachKeySource = 'localStorage' | 'server' | 'devEnv' | 'offline';

export interface GrandmasterBlunderExplanation {
  headline: string; // Short punchy 4-7 word takeaway
  whatWentWrong: string; // 2 concise sentences explaining the human mistake
  theWinningIdea: string; // 2 concise sentences explaining the best move idea
  ruleOfThumb: string; // One memorable mental checklist question
  motifTag: string; // e.g., Fork, Pin, Back Rank, Overloaded Piece
}

export interface BlunderPuzzleContext {
  opponentName?: string;
  timeControl?: string;
  detectedMotif?: string;
}

export interface BlunderPuzzleInput {
  fen: string; // Position right BEFORE the user's blunder
  userColor: Color; // 'w' or 'b'
  playedMove: string; // SAN (e.g., "Qh4??" or "Nf3")
  evalAfter?: string; // Formatted eval after the blunder (e.g., "-3.4" or "-M2")
  bestMove: string; // Stockfish #1 move in SAN
  pvLine: string[]; // Top 3-4 continuation plies in SAN
  evalSwing: number; // Centipawn loss (positive number, e.g., 345)
  context?: BlunderPuzzleContext;
}

export interface CoachFeedEntry {
  id: string;
  moveNumber: number;
  ply: number;
  san?: string;
  actor: 'player' | 'engine' | 'coach';
  quality: MoveQuality;
  title: string;
  summary: string;
  detail?: string;
  betterLine?: string;
  evalDisplay?: string;
  cpDelta?: number;
  themes: CoachingTheme[];
  coaching?: GrandmasterBlunderExplanation;
  source: 'offline' | 'gemini';
  timestamp: number;
}

export interface ProgressiveHint {
  stage: 0 | 1 | 2;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  san: string;
  nudge: string;
  justification: string;
  continuationSan: string[];
  theme: CoachingTheme;
}

export type LabMode = 'sparring' | 'kibitz';

export interface KibitzChallenge {
  id: string;
  title: string;
  event: string;
  players: string;
  fen: string;
  playerColor: Color;
  masterMoveUci: string;
  masterMoveSan: string;
  alternativeGoodUci?: string[];
  prompt: string;
  masterRationale: string;
  keyTheme: CoachingTheme;
}

export interface StrategyLab {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  mode: LabMode;
  fen: string;
  playerColor: Color;
  recommendedPersonality: SparringPersonalityId;
  concepts: string[];
  strategicGoals: string[];
  openingIntro: string;
  primaryTheme: CoachingTheme;
  kibitzChallenges?: KibitzChallenge[];
}

export interface ThemeProgress {
  count: number;
  goodMoves: number;
}

export interface CoachStats {
  streakDays: number;
  lastActiveDate: string | null; // YYYY-MM-DD local date
  todayMoves: number;
  totalMovesAnalyzed: number;
  cumulativeAccuracySum: number;
  blundersAvoided: number;
  blundersMade: number;
  bestMovesFound: number;
  labsTried: string[];
  kibitzSolvedIds: string[];
  kibitzAttempts: number;
  themes: Record<CoachingTheme, ThemeProgress>;
}

export interface BoardArrow {
  from: Square;
  to: Square;
  color: 'amber' | 'emerald' | 'sky';
}

export type CoachTab = 'feed' | 'labs' | 'stats';

export type LiveRoomRole = 'host' | 'guest';

export type LiveConnectionStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface LiveRoomSnapshot {
  fen: string;
  lastMove: { from: Square; to: Square } | null;
  san?: string;
}

export type P2PMessage =
  | { type: 'hello' }
  | {
      type: 'sync';
      hostColor: Color;
      fairPlay: boolean;
      history: LiveRoomSnapshot[];
      resignedBy: Color | null;
    }
  | {
      type: 'move';
      from: Square;
      to: Square;
      promotion?: 'q' | 'r' | 'b' | 'n';
      fen: string;
      san: string;
      ply: number;
    }
  | { type: 'resign'; color: Color }
  | { type: 'rematch_offer'; byColor: Color }
  | { type: 'rematch_accept'; newHostColor: Color }
  | { type: 'takeback_request'; byColor: Color }
  | {
      type: 'takeback_response';
      accepted: boolean;
      history?: LiveRoomSnapshot[];
    };
