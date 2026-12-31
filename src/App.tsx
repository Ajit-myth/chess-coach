import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Color, PieceSymbol, Square } from 'chess.js';
import {
  MessageSquareText,
  Compass,
  BarChart3,
  Flame,
  Download,
  WifiOff,
  Crown,
  Users,
  Volume2,
  VolumeX,
  Settings,
  Brain,
} from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import {
  computeFallenPieces,
  FallenMobileStrip,
  FallenSideTray,
} from './components/FallenPieces';
import { EvalBar } from './components/EvalBar';
import { ControlBar } from './components/ControlBar';
import { CoachFeedTab } from './components/CoachFeedTab';
import type { KibitzOutcome } from './components/CoachFeedTab';
import { StrategyLabsTab } from './components/StrategyLabsTab';
import { StatsStreakTab } from './components/StatsStreakTab';
import { LiveMatchCard, LiveMatchModal } from './components/LiveMatchPanel';
import { CoachSettingsModal } from './components/CoachSettingsModal';
import { KibitzModeTab } from './components/KibitzModeTab';
import { KIBITZ_POSITIONS } from './data/kibitzPositions';
import {
  SPARRING_PERSONALITIES,
  getPersonalityById,
} from './data/personalities';
import { stockfishEngine } from './services/stockfishEngine';
import {
  clearRoomCodeFromUrl,
  generateRoomCode,
  getRoomCodeFromUrl,
  normalizeRoomCode,
  p2pRoom,
} from './services/p2pRoom';
import {
  initMoveFeedbackUnlock,
  playLiveMoveFeedback,
  unlockMoveFeedback,
} from './services/moveFeedback';
import {
  buildProgressiveHint,
  computeMoveAccuracy,
  detectGeminiCoachStatus,
  explainKibitzHumanVsEngine,
  formatEval,
  generatePostMoveCoaching,
} from './services/aiCoach';
import {
  getKibitzMatchRate,
  loadStats,
  recordAnalyzedMove,
  recordKibitzIntuitionGuess,
  recordKibitzResult,
  recordLabLaunch,
  resetAllStats,
  saveKibitzAiDeepDive,
  saveKibitzCursor,
} from './services/statsStorage';
import type {
  BoardArrow,
  CoachFeedEntry,
  CoachStats,
  CoachTab,
  EngineAnalysis,
  KibitzChallenge,
  KibitzGuessRecord,
  KibitzPosition,
  LiveConnectionStatus,
  LiveRoomRole,
  LiveRoomSnapshot,
  P2PMessage,
  ProgressiveHint,
  SparringPersonalityId,
  StrategyLab,
} from './types/chess';

type GameSnapshot = LiveRoomSnapshot;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const STANDARD_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function makeWelcomeEntry(): CoachFeedEntry {
  return {
    id: `welcome-${Date.now()}`,
    moveNumber: 1,
    ply: 0,
    actor: 'coach',
    quality: 'info',
    title: 'Ready to spar — tap a piece to move',
    summary:
      'Focus on the three opening fundamentals: fight for the center (d4/e4), develop knights & bishops rapidly, and castle early to safeguard your king.',
    detail:
      'Need a nudge? Tap Coach Hint once for a strategic piece nudge, or twice for the exact best line. Explore Strategy Labs for Evans Gambit, Queen’s Gambit, Sicilian Dragon, Endgame Opposition, and World Championship Kibitz!',
    themes: ['Center Control', 'Piece Activity', 'King Safety'],
    source: 'offline',
    timestamp: Date.now(),
  };
}

function getGameStatusBanner(chess: Chess): string | null {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'Black' : 'White';
    return `Checkmate — ${winner} wins!`;
  }
  if (chess.isStalemate()) return 'Draw by stalemate';
  if (chess.isThreefoldRepetition()) return 'Draw by threefold repetition';
  if (chess.isInsufficientMaterial()) return 'Draw — insufficient material';
  if (chess.isDraw()) return 'Game drawn';
  if (chess.inCheck()) {
    return `${chess.turn() === 'w' ? 'White' : 'Black'} is in check`;
  }
  return null;
}

export function App() {
  // Core board & session state
  const [history, setHistory] = useState<GameSnapshot[]>([
    { fen: STANDARD_START_FEN, lastMove: null },
  ]);
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [orientation, setOrientation] = useState<Color>('w');
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  // Sparring personality & Strategy Labs / Kibitz state
  const [personalityId, setPersonalityId] =
    useState<SparringPersonalityId>('club');
  const [activeLab, setActiveLab] = useState<StrategyLab | null>(null);
  const [kibitzIndex] = useState<number>(0);
  const [kibitzOutcome, setKibitzOutcome] = useState<KibitzOutcome | null>(
    null,
  );

  // Engine & Coaching state
  const [engineReady, setEngineReady] = useState(false);
  const [geminiReady, setGeminiReady] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isEngineThinking, setIsEngineThinking] = useState(false);
  const [currentAnalysis, setCurrentAnalysis] =
    useState<EngineAnalysis | null>(null);
  const [hint, setHint] = useState<ProgressiveHint | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [feedEntries, setFeedEntries] = useState<CoachFeedEntry[]>(() => [
    makeWelcomeEntry(),
  ]);

  // Tabs, Stats & PWA state
  const [activeTab, setActiveTab] = useState<CoachTab>('feed');
  const [stats, setStats] = useState<CoachStats>(() => loadStats());
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  // Live P2P Friend Match & Coach Settings state
  const [liveModalOpen, setLiveModalOpen] = useState(false);
  const [coachSettingsOpen, setCoachSettingsOpen] = useState(false);

  // Kibitz Intuition Mode tab state (separate from sparring labs)
  const [kibitzDeckIndex, setKibitzDeckIndex] = useState<number>(() => {
    const saved = loadStats().kibitzLastPositionIndex;
    return saved % KIBITZ_POSITIONS.length;
  });
  const [kibitzTabRevealed, setKibitzTabRevealed] = useState<boolean>(false);
  const [kibitzTabAnalyzing, setKibitzTabAnalyzing] = useState<boolean>(false);
  const [kibitzReplayStep, setKibitzReplayStep] = useState<number>(0);
  const [kibitzAiLoading, setKibitzAiLoading] = useState<boolean>(false);
  const [kibitzAiNote, setKibitzAiNote] = useState<{
    source: 'gemini' | 'offline';
    rateLimited?: boolean;
  } | null>(null);
  const [kibitzActiveRecord, setKibitzActiveRecord] =
    useState<KibitzGuessRecord | null>(null);
  const [liveRoomCode, setLiveRoomCode] = useState<string | null>(null);
  const [liveRole, setLiveRole] = useState<LiveRoomRole>('host');
  const [liveHostColor, setLiveHostColor] = useState<Color>('w');
  const [liveFairPlay, setLiveFairPlay] = useState(true);
  const [liveStatus, setLiveStatus] = useState<LiveConnectionStatus>('idle');
  const [liveStatusDetail, setLiveStatusDetail] = useState('');
  const [liveResignedBy, setLiveResignedBy] = useState<Color | null>(null);
  const [liveRematchOfferedBy, setLiveRematchOfferedBy] =
    useState<Color | null>(null);
  const [liveTakebackRequestedBy, setLiveTakebackRequestedBy] =
    useState<Color | null>(null);
  const [liveAlertsEnabled, setLiveAlertsEnabled] = useState(true);

  const sessionNonceRef = useRef(0);
  const lastRemoteMoveAlertRef = useRef<string>('');
  const analysisCacheRef = useRef<Map<string, EngineAnalysis>>(new Map());
  const liveStateRef = useRef({
    roomCode: null as string | null,
    role: 'host' as LiveRoomRole,
    hostColor: 'w' as Color,
    fairPlay: true,
    playerColor: 'w' as Color,
    history: [{ fen: STANDARD_START_FEN, lastMove: null }] as GameSnapshot[],
    resignedBy: null as Color | null,
    alertsEnabled: true,
  });

  useEffect(() => {
    liveStateRef.current = {
      roomCode: liveRoomCode,
      role: liveRole,
      hostColor: liveHostColor,
      fairPlay: liveFairPlay,
      playerColor,
      history,
      resignedBy: liveResignedBy,
      alertsEnabled: liveAlertsEnabled,
    };
  }, [
    liveRoomCode,
    liveRole,
    liveHostColor,
    liveFairPlay,
    playerColor,
    history,
    liveResignedBy,
    liveAlertsEnabled,
  ]);

  const currentSnapshot = history[history.length - 1];
  const currentFen = currentSnapshot.fen;

  const chess = useMemo(() => new Chess(currentFen), [currentFen]);
  const selectedPersonality = useMemo(
    () => getPersonalityById(personalityId),
    [personalityId],
  );

  const activeKibitzChallenge: KibitzChallenge | null = useMemo(() => {
    if (activeLab?.mode !== 'kibitz' || !activeLab.kibitzChallenges?.length) {
      return null;
    }
    return (
      activeLab.kibitzChallenges[
        kibitzIndex % activeLab.kibitzChallenges.length
      ] ?? null
    );
  }, [activeLab, kibitzIndex]);

  const activeDeckPosition: KibitzPosition = useMemo(
    () => KIBITZ_POSITIONS[kibitzDeckIndex % KIBITZ_POSITIONS.length],
    [kibitzDeckIndex],
  );

  const isKibitzTabActive = activeTab === 'kibitz' && liveRoomCode === null;

  const isKibitzAwaitingGuess = Boolean(
    (isKibitzTabActive && !kibitzTabRevealed) ||
      (activeKibitzChallenge && !kibitzOutcome),
  );

  // Build fast square lookup map for ChessBoard
  const boardMap = useMemo(() => {
    const map: Partial<Record<Square, { type: PieceSymbol; color: Color }>> =
      {};
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell) {
          map[cell.square] = { type: cell.type, color: cell.color };
        }
      }
    }
    return map;
  }, [chess]);

  // Compute legal destination squares for currently tapped piece
  const legalTargets = useMemo(() => {
    const targets = new Set<Square>();
    if (!selectedSquare) return targets;
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      targets.add(m.to);
    }
    return targets;
  }, [chess, selectedSquare]);

  // Find king square if in check
  const checkSquare = useMemo<Square | null>(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (const row of chess.board()) {
      for (const cell of row) {
        if (cell && cell.type === 'k' && cell.color === turn) {
          return cell.square;
        }
      }
    }
    return null;
  }, [chess]);

  const moveHistorySan = useMemo(
    () => history.slice(1).map((h) => h.san ?? ''),
    [history],
  );

  const fallenSummary = useMemo(
    () => computeFallenPieces(history),
    [history],
  );

  const isLiveMatch = liveRoomCode !== null;
  const isLiveMatchOver =
    isLiveMatch && (chess.isGameOver() || liveResignedBy !== null);
  const isFairPlayLocked = isLiveMatch && liveFairPlay && !isLiveMatchOver;

  const statusBanner = useMemo(() => {
    if (isLiveMatch && liveResignedBy) {
      const winner = liveResignedBy === 'w' ? 'Black' : 'White';
      return `${liveResignedBy === 'w' ? 'White' : 'Black'} resigned — ${winner} wins!`;
    }
    return getGameStatusBanner(chess);
  }, [chess, isLiveMatch, liveResignedBy]);

  // Compute board arrows (Stage 2 hint arrow, Kibitz Lab reveal, or Kibitz Mode reveal)
  const arrows = useMemo<BoardArrow[]>(() => {
    const list: BoardArrow[] = [];
    if (hint?.stage === 2) {
      list.push({ from: hint.from, to: hint.to, color: 'amber' });
    }
    if (kibitzOutcome && kibitzOutcome.verdict !== 'master') {
      const uci = kibitzOutcome.challenge.masterMoveUci;
      if (uci.length >= 4) {
        list.push({
          from: uci.slice(0, 2) as Square,
          to: uci.slice(2, 4) as Square,
          color: 'emerald',
        });
      }
    }
    if (isKibitzTabActive && kibitzTabRevealed && kibitzReplayStep === 0) {
      const pos = activeDeckPosition;
      const tmp = new Chess(pos.fen);
      const gmMove = tmp.move(pos.actualMove);
      if (gmMove) {
        list.push({
          from: gmMove.from,
          to: gmMove.to,
          color: 'emerald',
        });
      }
      if (pos.engineBestMove !== pos.actualMove) {
        const tmp2 = new Chess(pos.fen);
        const sfMove = tmp2.move(pos.engineBestMove);
        if (sfMove) {
          list.push({
            from: sfMove.from,
            to: sfMove.to,
            color: 'amber',
          });
        }
      }
    }
    return list;
  }, [
    hint,
    kibitzOutcome,
    isKibitzTabActive,
    kibitzTabRevealed,
    kibitzReplayStep,
    activeDeckPosition,
  ]);

  // Analyze position in background with caching & race safety
  const runBackgroundAnalysis = useCallback(
    async (
      fen: string,
      nonce: number,
      opts?: { depth?: number; movetimeMs?: number },
    ): Promise<EngineAnalysis | null> => {
      const cached = analysisCacheRef.current.get(fen);
      if (cached && cached.depth >= (opts?.depth ?? 11)) {
        if (nonce === sessionNonceRef.current) {
          setCurrentAnalysis(cached);
        }
        return cached;
      }

      setIsAnalyzing(true);
      try {
        const result = await stockfishEngine.analyzePosition(fen, {
          depth: opts?.depth ?? 13,
          movetimeMs: opts?.movetimeMs ?? 750,
          multiPV: 2,
          onUpdate: (partial) => {
            if (nonce === sessionNonceRef.current) {
              setCurrentAnalysis(partial);
            }
          },
        });
        if (result.lines.length > 0 || result.depth === 0) {
          analysisCacheRef.current.set(fen, result);
        }
        if (nonce === sessionNonceRef.current) {
          setCurrentAnalysis(result);
        }
        return result;
      } catch {
        return null;
      } finally {
        if (nonce === sessionNonceRef.current) {
          setIsAnalyzing(false);
        }
      }
    },
    [],
  );

  // Trigger opponent engine reply
  const triggerEngineMove = useCallback(
    async (
      fen: string,
      nonce: number,
      personalityOverride?: SparringPersonalityId,
    ) => {
      const checkBoard = new Chess(fen);
      if (checkBoard.isGameOver()) return;

      setIsEngineThinking(true);
      try {
        const pers = getPersonalityById(personalityOverride ?? personalityId);
        const picked = await stockfishEngine.pickOpponentMove(fen, pers);
        if (!picked || nonce !== sessionNonceRef.current) return;

        const nextBoard = new Chess(fen);
        const from = picked.moveUci.slice(0, 2) as Square;
        const to = picked.moveUci.slice(2, 4) as Square;
        const promotion =
          picked.moveUci.length > 4 ? picked.moveUci[4] : undefined;
        const moved = nextBoard.move({ from, to, promotion });
        if (!moved || nonce !== sessionNonceRef.current) return;

        const nextFen = nextBoard.fen();
        setHistory((prev) => [
          ...prev,
          {
            fen: nextFen,
            lastMove: { from: moved.from, to: moved.to },
            san: moved.san,
          },
        ]);

        if (liveStateRef.current.alertsEnabled) {
          playLiveMoveFeedback({
            isOpponent: true,
            isCheck: nextBoard.inCheck(),
            isGameOver: nextBoard.isGameOver(),
          });
        }

        // Pre-warm analysis on the resulting board for instant eval bar & hints
        await runBackgroundAnalysis(nextFen, nonce, {
          depth: 12,
          movetimeMs: 700,
        });
      } finally {
        if (nonce === sessionNonceRef.current) {
          setIsEngineThinking(false);
        }
      }
    },
    [personalityId, runBackgroundAnalysis],
  );

  // Handle incoming P2P WebRTC messages from opponent
  const handleP2PMessage = useCallback(
    (msg: P2PMessage) => {
      const snap = liveStateRef.current;

      if (msg.type === 'hello') {
        if (snap.role === 'host') {
          p2pRoom.send({
            type: 'sync',
            hostColor: snap.hostColor,
            fairPlay: snap.fairPlay,
            history: snap.history,
            resignedBy: snap.resignedBy,
          });
        }
        return;
      }

      if (msg.type === 'sync') {
        lastRemoteMoveAlertRef.current = '';
        const guestColor: Color = msg.hostColor === 'w' ? 'b' : 'w';
        setLiveHostColor(msg.hostColor);
        setLiveFairPlay(msg.fairPlay);
        setPlayerColor(guestColor);
        setOrientation(guestColor);
        setHistory(msg.history.length > 0 ? msg.history : [{ fen: STANDARD_START_FEN, lastMove: null }]);
        setLiveResignedBy(msg.resignedBy);
        setLiveRematchOfferedBy(null);
        setLiveTakebackRequestedBy(null);
        setSelectedSquare(null);
        setPendingPromotion(null);
        setHint(null);
        setFeedEntries([
          {
            id: `live-sync-${Date.now()}`,
            moveNumber: 1,
            ply: Math.max(0, msg.history.length - 1),
            actor: 'coach',
            quality: 'info',
            title: `Connected! You are playing ${guestColor === 'w' ? 'White' : 'Black'}`,
            summary: msg.fairPlay
              ? 'Fair-Play Lock is active — Stockfish eval & hints are hidden during the match and will unlock automatically when the game ends.'
              : 'Teaching Match active — live Stockfish eval is enabled for both players.',
            themes: ['Center Control'],
            source: 'offline',
            timestamp: Date.now(),
          },
        ]);
        const latestFen =
          msg.history[msg.history.length - 1]?.fen ?? STANDARD_START_FEN;
        if (!msg.fairPlay || msg.resignedBy !== null || new Chess(latestFen).isGameOver()) {
          void runBackgroundAnalysis(latestFen, sessionNonceRef.current, {
            depth: 12,
            movetimeMs: 650,
          });
        }
        return;
      }

      if (msg.type === 'move') {
        const checkAfter = new Chess(msg.fen);
        const moveKey = `${snap.roomCode ?? ''}:${msg.ply}:${msg.from}${msg.to}`;
        if (
          snap.roomCode !== null &&
          snap.history.length <= msg.ply &&
          lastRemoteMoveAlertRef.current !== moveKey
        ) {
          lastRemoteMoveAlertRef.current = moveKey;
          if (snap.alertsEnabled) {
            playLiveMoveFeedback({
              isOpponent: true,
              isCheck: checkAfter.inCheck(),
              isGameOver: checkAfter.isGameOver(),
            });
          }
        }

        setLiveTakebackRequestedBy(null);
        setSelectedSquare(null);
        setPendingPromotion(null);
        setHint(null);

        setHistory((prev) => {
          // Ignore duplicate packets already applied at this ply
          if (prev.length > msg.ply) return prev;
          const lastFen = prev[prev.length - 1]?.fen ?? STANDARD_START_FEN;
          const board = new Chess(lastFen);
          const applied = board.move({
            from: msg.from,
            to: msg.to,
            promotion: msg.promotion,
          });
          const nextFen = applied ? board.fen() : msg.fen;
          const nextSan = applied ? applied.san : msg.san;
          return [
            ...prev,
            {
              fen: nextFen,
              lastMove: { from: msg.from, to: msg.to },
              san: nextSan,
            },
          ];
        });

        if (!snap.fairPlay || checkAfter.isGameOver()) {
          void runBackgroundAnalysis(msg.fen, sessionNonceRef.current, {
            depth: 12,
            movetimeMs: 700,
          });
        }
        return;
      }

      if (msg.type === 'resign') {
        setLiveResignedBy(msg.color);
        setLiveTakebackRequestedBy(null);
        const latestFen =
          snap.history[snap.history.length - 1]?.fen ?? STANDARD_START_FEN;
        void runBackgroundAnalysis(latestFen, sessionNonceRef.current, {
          depth: 12,
          movetimeMs: 700,
        });
        return;
      }

      if (msg.type === 'rematch_offer') {
        setLiveRematchOfferedBy(msg.byColor);
        return;
      }

      if (msg.type === 'rematch_accept') {
        lastRemoteMoveAlertRef.current = '';
        const myNewColor: Color =
          snap.role === 'host'
            ? msg.newHostColor
            : msg.newHostColor === 'w'
              ? 'b'
              : 'w';
        setLiveHostColor(msg.newHostColor);
        setPlayerColor(myNewColor);
        setOrientation(myNewColor);
        setHistory([{ fen: STANDARD_START_FEN, lastMove: null }]);
        setLiveResignedBy(null);
        setLiveRematchOfferedBy(null);
        setLiveTakebackRequestedBy(null);
        setSelectedSquare(null);
        setPendingPromotion(null);
        setHint(null);
        setFeedEntries([
          {
            id: `live-rematch-${Date.now()}`,
            moveNumber: 1,
            ply: 0,
            actor: 'coach',
            quality: 'info',
            title: `Rematch started — You play ${myNewColor === 'w' ? 'White' : 'Black'}`,
            summary: 'Colors have been swapped. Good luck!',
            themes: ['Center Control'],
            source: 'offline',
            timestamp: Date.now(),
          },
        ]);
        return;
      }

      if (msg.type === 'takeback_request') {
        setLiveTakebackRequestedBy(msg.byColor);
        return;
      }

      if (msg.type === 'takeback_response') {
        setLiveTakebackRequestedBy(null);
        if (msg.accepted && msg.history && msg.history.length > 0) {
          lastRemoteMoveAlertRef.current = '';
          setHistory(msg.history);
          setSelectedSquare(null);
          setPendingPromotion(null);
          setHint(null);
        }
      }
    },
    [runBackgroundAnalysis],
  );

  // Create a hosted P2P Live Match room
  const handleCreateLiveRoom = useCallback(
    (choice: 'w' | 'b' | 'random', fairPlay: boolean) => {
      unlockMoveFeedback();
      lastRemoteMoveAlertRef.current = '';
      const nonce = ++sessionNonceRef.current;
      stockfishEngine.stopActiveSearch();
      setIsEngineThinking(false);
      setActiveLab(null);
      setKibitzOutcome(null);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);
      setLiveModalOpen(false);
      setActiveTab('feed');

      const chosenHostColor: Color =
        choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
      const code = generateRoomCode(6);

      setLiveRole('host');
      setLiveRoomCode(code);
      setLiveHostColor(chosenHostColor);
      setLiveFairPlay(fairPlay);
      setLiveResignedBy(null);
      setLiveRematchOfferedBy(null);
      setLiveTakebackRequestedBy(null);
      setPlayerColor(chosenHostColor);
      setOrientation(chosenHostColor);
      setHistory([{ fen: STANDARD_START_FEN, lastMove: null }]);
      setFeedEntries([
        {
          id: `live-host-${Date.now()}`,
          moveNumber: 1,
          ply: 0,
          actor: 'coach',
          quality: 'info',
          title: `Live Room ${code.toUpperCase()} Created`,
          summary: `Share the invite link with your friend. You will play ${chosenHostColor === 'w' ? 'White' : 'Black'}${fairPlay ? ' with Fair-Play Lock enabled' : ''}.`,
          themes: ['Center Control'],
          source: 'offline',
          timestamp: Date.now(),
        },
      ]);

      p2pRoom.hostRoom(code, {
        onStatusChange: (status, detail) => {
          if (nonce !== sessionNonceRef.current) return;
          setLiveStatus(status);
          setLiveStatusDetail(detail ?? '');
        },
        onPeerConnected: () => {
          if (nonce !== sessionNonceRef.current) return;
          const snap = liveStateRef.current;
          p2pRoom.send({
            type: 'sync',
            hostColor: snap.hostColor,
            fairPlay: snap.fairPlay,
            history: snap.history,
            resignedBy: snap.resignedBy,
          });
        },
        onPeerDisconnected: () => {
          if (nonce !== sessionNonceRef.current) return;
          setLiveTakebackRequestedBy(null);
        },
        onMessage: (msg) => {
          if (nonce !== sessionNonceRef.current) return;
          handleP2PMessage(msg);
        },
      });
    },
    [handleP2PMessage],
  );

  // Join an existing P2P Live Match room by code
  const handleJoinLiveRoom = useCallback(
    (rawCode: string) => {
      const code = normalizeRoomCode(rawCode);
      if (code.length < 4) return;

      unlockMoveFeedback();
      lastRemoteMoveAlertRef.current = '';
      const nonce = ++sessionNonceRef.current;
      stockfishEngine.stopActiveSearch();
      setIsEngineThinking(false);
      setActiveLab(null);
      setKibitzOutcome(null);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);
      setLiveModalOpen(false);
      setActiveTab('feed');

      setLiveRole('guest');
      setLiveRoomCode(code);
      setLiveResignedBy(null);
      setLiveRematchOfferedBy(null);
      setLiveTakebackRequestedBy(null);
      setHistory([{ fen: STANDARD_START_FEN, lastMove: null }]);

      p2pRoom.joinRoom(code, {
        onStatusChange: (status, detail) => {
          if (nonce !== sessionNonceRef.current) return;
          setLiveStatus(status);
          setLiveStatusDetail(detail ?? '');
        },
        onPeerConnected: () => {
          if (nonce !== sessionNonceRef.current) return;
          p2pRoom.send({ type: 'hello' });
        },
        onPeerDisconnected: () => {
          if (nonce !== sessionNonceRef.current) return;
          setLiveTakebackRequestedBy(null);
        },
        onMessage: (msg) => {
          if (nonce !== sessionNonceRef.current) return;
          handleP2PMessage(msg);
        },
      });
    },
    [handleP2PMessage],
  );

  const handleLeaveLiveMatch = useCallback(() => {
    lastRemoteMoveAlertRef.current = '';
    const nonce = ++sessionNonceRef.current;
    p2pRoom.disconnect();
    clearRoomCodeFromUrl();
    setLiveRoomCode(null);
    setLiveStatus('idle');
    setLiveStatusDetail('');
    setLiveResignedBy(null);
    setLiveRematchOfferedBy(null);
    setLiveTakebackRequestedBy(null);
    setPlayerColor('w');
    setOrientation('w');
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHint(null);
    setHistory([{ fen: STANDARD_START_FEN, lastMove: null }]);
    setFeedEntries([makeWelcomeEntry()]);
    void runBackgroundAnalysis(STANDARD_START_FEN, nonce, {
      depth: 12,
      movetimeMs: 600,
    });
  }, [runBackgroundAnalysis]);

  const handleResignLiveMatch = useCallback(() => {
    if (!isLiveMatch || isLiveMatchOver) return;
    setLiveResignedBy(playerColor);
    setLiveTakebackRequestedBy(null);
    p2pRoom.send({ type: 'resign', color: playerColor });
    void runBackgroundAnalysis(currentFen, sessionNonceRef.current, {
      depth: 12,
      movetimeMs: 700,
    });
  }, [isLiveMatch, isLiveMatchOver, playerColor, currentFen, runBackgroundAnalysis]);

  const handleOfferRematch = useCallback(() => {
    if (!isLiveMatch || liveStatus !== 'connected') return;
    setLiveRematchOfferedBy(playerColor);
    p2pRoom.send({ type: 'rematch_offer', byColor: playerColor });
  }, [isLiveMatch, liveStatus, playerColor]);

  const handleAcceptRematch = useCallback(() => {
    if (!isLiveMatch || liveStatus !== 'connected') return;
    lastRemoteMoveAlertRef.current = '';
    const newHostColor: Color = liveHostColor === 'w' ? 'b' : 'w';
    const myNewColor: Color =
      liveRole === 'host'
        ? newHostColor
        : newHostColor === 'w'
          ? 'b'
          : 'w';
    setLiveHostColor(newHostColor);
    setPlayerColor(myNewColor);
    setOrientation(myNewColor);
    setHistory([{ fen: STANDARD_START_FEN, lastMove: null }]);
    setLiveResignedBy(null);
    setLiveRematchOfferedBy(null);
    setLiveTakebackRequestedBy(null);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHint(null);
    setFeedEntries([
      {
        id: `live-rematch-acc-${Date.now()}`,
        moveNumber: 1,
        ply: 0,
        actor: 'coach',
        quality: 'info',
        title: `Rematch started — You play ${myNewColor === 'w' ? 'White' : 'Black'}`,
        summary: 'Colors have been swapped. Good luck!',
        themes: ['Center Control'],
        source: 'offline',
        timestamp: Date.now(),
      },
    ]);
    p2pRoom.send({ type: 'rematch_accept', newHostColor });
  }, [isLiveMatch, liveStatus, liveHostColor, liveRole]);

  const handleRespondTakeback = useCallback(
    (accept: boolean) => {
      if (!isLiveMatch || !liveTakebackRequestedBy) return;
      const requesterColor = liveTakebackRequestedBy;
      setLiveTakebackRequestedBy(null);

      if (!accept) {
        p2pRoom.send({ type: 'takeback_response', accepted: false });
        return;
      }

      // Pop back so it becomes the requester's turn again (1 ply if it's currently our turn, 2 if theirs)
      lastRemoteMoveAlertRef.current = '';
      const pliesToPop =
        chess.turn() !== requesterColor ? 1 : history.length >= 3 ? 2 : 1;
      const nextHistory = history.slice(
        0,
        Math.max(1, history.length - pliesToPop),
      );
      setHistory(nextHistory);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);
      p2pRoom.send({
        type: 'takeback_response',
        accepted: true,
        history: nextHistory,
      });
    },
    [isLiveMatch, liveTakebackRequestedBy, chess, history],
  );

  // Initialize Stockfish WASM worker once on mount + auto-join ?room= invite links + PWA events
  useEffect(() => {
    let active = true;
    const initialNonce = sessionNonceRef.current;
    const cleanupAudioUnlock = initMoveFeedbackUnlock();

    const urlRoom = getRoomCodeFromUrl();
    if (urlRoom) {
      handleJoinLiveRoom(urlRoom);
    }

    stockfishEngine
      .init()
      .then(() => {
        if (!active) return;
        setEngineReady(true);
        if (!urlRoom) {
          void runBackgroundAnalysis(STANDARD_START_FEN, initialNonce, {
            depth: 12,
            movetimeMs: 650,
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setEngineReady(false);
      });

    void detectGeminiCoachStatus().then((ready) => {
      if (active) setGeminiReady(ready);
    });

    const handleOnline = () => {
      setIsOffline(false);
      void detectGeminiCoachStatus().then((ready) => {
        if (active) setGeminiReady(ready);
      });
    };
    const handleOffline = () => setIsOffline(true);
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      active = false;
      cleanupAudioUnlock();
      p2pRoom.disconnect();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, [runBackgroundAnalysis, handleJoinLiveRoom]);

  // Execute a validated player move (after promotion choice if needed)
  const executePlayerMove = useCallback(
    async (from: Square, to: Square, promotion?: 'q' | 'r' | 'b' | 'n') => {
      const fenBefore = currentFen;
      const boardCopy = new Chess(fenBefore);
      const move = boardCopy.move({ from, to, promotion });
      if (!move) return;

      const nonce = sessionNonceRef.current;
      const fenAfter = boardCopy.fen();
      const ply = history.length;
      const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;

      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);

      // Update board immediately for crisp zero-latency touch feel
      const nextHistory: GameSnapshot[] = [
        ...history,
        {
          fen: fenAfter,
          lastMove: { from: move.from, to: move.to },
          san: move.san,
        },
      ];
      setHistory(nextHistory);

      if (liveAlertsEnabled) {
        playLiveMoveFeedback({
          isOpponent: false,
          isCheck: boardCopy.inCheck(),
          isGameOver: boardCopy.isGameOver(),
        });
      }

      // Branch 0: Live P2P Friend Match
      if (isLiveMatch) {
        setLiveTakebackRequestedBy(null);
        p2pRoom.send({
          type: 'move',
          from: move.from,
          to: move.to,
          promotion,
          fen: fenAfter,
          san: move.san,
          ply,
        });
        if (!liveFairPlay || boardCopy.isGameOver()) {
          await runBackgroundAnalysis(fenAfter, nonce, {
            depth: 12,
            movetimeMs: 700,
          });
        }
        return;
      }

      // Branch A0: Kibitz Intuition Mode tab submission (blind guess -> reveal & score)
      if (isKibitzTabActive && !kibitzTabRevealed) {
        const pos = activeDeckPosition;
        setKibitzTabAnalyzing(true);
        try {
          const analysisBefore =
            analysisCacheRef.current.get(fenBefore) ??
            (await runBackgroundAnalysis(fenBefore, nonce, {
              depth: 12,
              movetimeMs: 650,
            }));
          const analysisAfter = await runBackgroundAnalysis(fenAfter, nonce, {
            depth: 12,
            movetimeMs: 700,
          });
          if (nonce !== sessionNonceRef.current) return;

          const sign = pos.sideToMove === 'w' ? 1 : -1;
          const beforeCp = analysisBefore ? analysisBefore.scoreCp * sign : null;
          const afterCp = analysisAfter ? analysisAfter.scoreCp * sign : null;
          const evalDeltaCp =
            beforeCp !== null && afterCp !== null
              ? Math.round(afterCp - beforeCp)
              : null;

          const matchedHuman = move.san === pos.actualMove;
          const topTwoMoves = pos.humanCandidates
            .slice(0, 2)
            .map((c) => c.move);
          const matchedTopTwo = topTwoMoves.includes(move.san);
          const matchedEngine = move.san === pos.engineBestMove;

          const xpEarned =
            (matchedHuman ? 100 : matchedTopTwo ? 60 : 20) +
            (matchedEngine && !matchedHuman ? 40 : matchedEngine ? 20 : 0);

          const record: KibitzGuessRecord = {
            positionId: pos.id,
            guessedSan: move.san,
            guessedUci: playedUci,
            evalBeforeCp: beforeCp,
            evalAfterCp: afterCp,
            evalDeltaCp,
            matchedHuman,
            matchedTopTwo,
            matchedEngine,
            xpEarned,
            timestamp: Date.now(),
          };

          setKibitzActiveRecord(record);
          setKibitzTabRevealed(true);
          setStats((prev) =>
            recordKibitzIntuitionGuess(prev, record, 'Master Intuition'),
          );
        } finally {
          if (nonce === sessionNonceRef.current) {
            setKibitzTabAnalyzing(false);
          }
        }
        return;
      }

      // Branch A: Kibitz / Human Intuition Mode evaluation
      if (activeKibitzChallenge && !kibitzOutcome) {
        const analysisBefore =
          analysisCacheRef.current.get(fenBefore) ??
          (await runBackgroundAnalysis(fenBefore, nonce, {
            depth: 12,
            movetimeMs: 650,
          }));
        const analysisAfter = await runBackgroundAnalysis(fenAfter, nonce, {
          depth: 12,
          movetimeMs: 700,
        });
        if (nonce !== sessionNonceRef.current) return;

        const isMasterMatch =
          playedUci === activeKibitzChallenge.masterMoveUci;
        const isAltGood =
          activeKibitzChallenge.alternativeGoodUci?.includes(playedUci) ??
          false;

        const sign = activeKibitzChallenge.playerColor === 'w' ? 1 : -1;
        const beforeCp = (analysisBefore?.scoreCp ?? 0) * sign;
        const afterCp = (analysisAfter?.scoreCp ?? 0) * sign;
        const cpDrop = Math.max(0, beforeCp - afterCp);

        const verdict: KibitzOutcome['verdict'] = isMasterMatch
          ? 'master'
          : isAltGood || cpDrop <= 45
            ? 'strong'
            : 'different';

        const solved = verdict === 'master' || verdict === 'strong';
        const topLineText =
          analysisBefore?.lines[0]?.pvSan.slice(0, 4).join(' ') ?? '';
        const evalText = analysisAfter
          ? formatEval(analysisAfter.scoreCp, analysisAfter.mate)
          : '0.0';

        setKibitzOutcome({
          challenge: activeKibitzChallenge,
          playedSan: move.san,
          playedUci,
          verdict,
          evalAfterText: evalText,
          topEngineLine: topLineText,
        });

        setStats((prev) =>
          recordKibitzResult(
            prev,
            activeKibitzChallenge.id,
            solved,
            activeKibitzChallenge.keyTheme,
          ),
        );

        setFeedEntries((prev) => [
          {
            id: `kibitz-${Date.now()}`,
            moveNumber: Math.ceil(ply / 2),
            ply,
            san: move.san,
            actor: 'player',
            quality:
              verdict === 'master'
                ? 'brilliant'
                : verdict === 'strong'
                  ? 'good'
                  : 'inaccuracy',
            title:
              verdict === 'master'
                ? `Master match: ${move.san}!`
                : `Kibitz guess: ${move.san} (Master: ${activeKibitzChallenge.masterMoveSan})`,
            summary: activeKibitzChallenge.masterRationale,
            evalDisplay: evalText,
            themes: [activeKibitzChallenge.keyTheme, 'Master Intuition'],
            source: 'offline',
            timestamp: Date.now(),
          },
          ...prev,
        ]);
        return;
      }

      // Branch B: Standard Sparring / Strategy Lab coaching + engine reply
      const cachedBefore = analysisCacheRef.current.get(fenBefore) ?? null;
      const analysisBefore =
        cachedBefore ??
        (await runBackgroundAnalysis(fenBefore, nonce, {
          depth: 10,
          movetimeMs: 420,
        }));

      const analysisAfter = await runBackgroundAnalysis(fenAfter, nonce, {
        depth: 12,
        movetimeMs: 650,
      });

      if (nonce !== sessionNonceRef.current) return;

      // Build lightweight PGN string for AI coach context
      const pgnText = nextHistory
        .slice(1)
        .map((s, idx) =>
          idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ${s.san}` : s.san,
        )
        .join(' ');

      const coachEntry = await generatePostMoveCoaching({
        fenBefore,
        fenAfter,
        pgn: pgnText,
        move,
        playerColor,
        analysisBefore,
        analysisAfter,
        activeLab,
        ply,
      });

      if (nonce !== sessionNonceRef.current) return;

      setFeedEntries((prev) => [coachEntry, ...prev].slice(0, 35));

      // Update LocalStorage streak, accuracy & tactical themes
      const sign = move.color === 'w' ? 1 : -1;
      const beforeMover = (analysisBefore?.scoreCp ?? 0) * sign;
      const afterMover = (analysisAfter?.scoreCp ?? beforeMover) * sign;
      const accuracy = computeMoveAccuracy(beforeMover, afterMover);

      setStats((prev) =>
        recordAnalyzedMove(prev, {
          accuracy,
          quality: coachEntry.quality,
          themes: coachEntry.themes,
        }),
      );

      // Trigger opponent sparring reply if game continues
      if (!boardCopy.isGameOver() && boardCopy.turn() !== playerColor) {
        await triggerEngineMove(fenAfter, nonce);
      }
    },
    [
      currentFen,
      history,
      isLiveMatch,
      liveFairPlay,
      liveAlertsEnabled,
      isKibitzTabActive,
      kibitzTabRevealed,
      activeDeckPosition,
      activeKibitzChallenge,
      kibitzOutcome,
      playerColor,
      activeLab,
      runBackgroundAnalysis,
      triggerEngineMove,
    ],
  );

  // Mobile-first Tap-to-Move handler (zero drag-and-drop dependency)
  const handleSquareTap = useCallback(
    (square: Square) => {
      unlockMoveFeedback();
      if (isEngineThinking || chess.isGameOver()) return;
      if (isLiveMatch && (liveStatus !== 'connected' || isLiveMatchOver)) return;
      if (isKibitzTabActive && (kibitzTabRevealed || kibitzTabAnalyzing)) return;
      if (activeKibitzChallenge && kibitzOutcome) return;

      const turn = chess.turn();
      if (turn !== playerColor) return;

      const tappedPiece = boardMap[square];

      // 1. If a square is already selected and user tapped a legal destination -> move!
      if (selectedSquare && legalTargets.has(square)) {
        const movingPiece = boardMap[selectedSquare];
        const isPromotion =
          movingPiece?.type === 'p' &&
          ((movingPiece.color === 'w' && square[1] === '8') ||
            (movingPiece.color === 'b' && square[1] === '1'));

        if (isPromotion) {
          setPendingPromotion({
            from: selectedSquare,
            to: square,
            color: movingPiece.color,
          });
          return;
        }

        void executePlayerMove(selectedSquare, square);
        return;
      }

      // 2. If user tapped the same selected square -> deselect
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      // 3. If user tapped one of their own pieces -> select it (instant switch!)
      if (tappedPiece && tappedPiece.color === playerColor) {
        setSelectedSquare(square);
        return;
      }

      // 4. Otherwise clear selection
      setSelectedSquare(null);
    },
    [
      isEngineThinking,
      chess,
      isLiveMatch,
      liveStatus,
      isLiveMatchOver,
      activeKibitzChallenge,
      kibitzOutcome,
      playerColor,
      isKibitzTabActive,
      kibitzTabRevealed,
      kibitzTabAnalyzing,
      boardMap,
      selectedSquare,
      legalTargets,
      executePlayerMove,
    ],
  );

  // 2-Stage Progressive Coach Hint
  const handleHint = useCallback(async () => {
    if (isFairPlayLocked) return;
    if (isEngineThinking || chess.isGameOver()) return;
    if (chess.turn() !== playerColor) return;

    setActiveTab('feed');

    // Stage 1 -> Stage 2 progression
    if (hint?.stage === 1) {
      setHint({ ...hint, stage: 2 });
      return;
    }

    // Already at Stage 2 -> keep highlighted
    if (hint?.stage === 2) return;

    const nonce = sessionNonceRef.current;
    setHintLoading(true);
    try {
      // In Kibitz mode pre-guess, nudge toward the World Champion's candidate piece without spoiling the eval!
      if (activeKibitzChallenge && !kibitzOutcome) {
        const uci = activeKibitzChallenge.masterMoveUci;
        const syntheticAnalysis: EngineAnalysis = {
          fen: currentFen,
          depth: 12,
          scoreCp: 0,
          mate: null,
          bestMoveUci: uci,
          lines: [
            {
              multipv: 1,
              depth: 12,
              scoreCp: 0,
              mate: null,
              pvUci: [uci],
              pvSan: [activeKibitzChallenge.masterMoveSan],
              bestMoveUci: uci,
              bestMoveSan: activeKibitzChallenge.masterMoveSan,
            },
          ],
        };
        const generated = buildProgressiveHint(currentFen, syntheticAnalysis);
        if (generated && nonce === sessionNonceRef.current) {
          setHint(generated);
        }
        return;
      }

      let analysis =
        currentAnalysis && currentAnalysis.fen === currentFen
          ? currentAnalysis
          : analysisCacheRef.current.get(currentFen) ?? null;

      if (!analysis || analysis.lines.length === 0) {
        analysis = await runBackgroundAnalysis(currentFen, nonce, {
          depth: 12,
          movetimeMs: 650,
        });
      }

      if (nonce !== sessionNonceRef.current) return;
      const generated = buildProgressiveHint(currentFen, analysis);
      if (generated) {
        setHint(generated);
      }
    } finally {
      if (nonce === sessionNonceRef.current) {
        setHintLoading(false);
      }
    }
  }, [
    isFairPlayLocked,
    isEngineThinking,
    chess,
    playerColor,
    hint,
    activeKibitzChallenge,
    kibitzOutcome,
    currentFen,
    currentAnalysis,
    runBackgroundAnalysis,
  ]);

  // Takeback (solo instant undo, or polite Takeback Request in live friend match)
  const handleTakeback = useCallback(() => {
    if (history.length <= 1) return;

    if (isLiveMatch) {
      if (liveStatus !== 'connected' || isLiveMatchOver) return;
      if (liveTakebackRequestedBy === playerColor) return;
      setLiveTakebackRequestedBy(playerColor);
      p2pRoom.send({ type: 'takeback_request', byColor: playerColor });
      setActiveTab('feed');
      return;
    }

    const nonce = ++sessionNonceRef.current;
    stockfishEngine.stopActiveSearch();
    setIsEngineThinking(false);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHint(null);

    if (activeKibitzChallenge && kibitzOutcome) {
      setKibitzOutcome(null);
      setHistory((prev) => prev.slice(0, 1));
      return;
    }

    // Pop 2 plies when returning to player's turn after engine reply; otherwise 1 ply
    const pliesToPop =
      chess.turn() === playerColor && history.length >= 3 ? 2 : 1;
    const nextHistory = history.slice(0, Math.max(1, history.length - pliesToPop));
    const targetFen = nextHistory[nextHistory.length - 1].fen;

    setHistory(nextHistory);
    void runBackgroundAnalysis(targetFen, nonce, {
      depth: 12,
      movetimeMs: 600,
    });
  }, [
    history,
    isLiveMatch,
    liveStatus,
    isLiveMatchOver,
    liveTakebackRequestedBy,
    activeKibitzChallenge,
    kibitzOutcome,
    chess,
    playerColor,
    runBackgroundAnalysis,
  ]);

  // Flip Board
  const handleFlip = useCallback(() => {
    setOrientation((prev) => (prev === 'w' ? 'b' : 'w'));
  }, []);

  // Start Standard Game (White or Black)
  const startStandardGame = useCallback(
    (color: Color) => {
      unlockMoveFeedback();
      const nonce = ++sessionNonceRef.current;
      p2pRoom.disconnect();
      clearRoomCodeFromUrl();
      setLiveRoomCode(null);
      setLiveStatus('idle');
      setLiveResignedBy(null);
      setLiveRematchOfferedBy(null);
      setLiveTakebackRequestedBy(null);
      stockfishEngine.stopActiveSearch();
      setIsEngineThinking(false);
      setActiveLab(null);
      setKibitzOutcome(null);
      setPlayerColor(color);
      setOrientation(color);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);
      setHistory([{ fen: STANDARD_START_FEN, lastMove: null }]);
      setFeedEntries([
        {
          ...makeWelcomeEntry(),
          title:
            color === 'w'
              ? 'New game as White — seize the center'
              : 'New game as Black — counterattack with discipline',
        },
      ]);
      setActiveTab('feed');

      if (color === 'b') {
        void triggerEngineMove(STANDARD_START_FEN, nonce);
      } else {
        void runBackgroundAnalysis(STANDARD_START_FEN, nonce, {
          depth: 12,
          movetimeMs: 600,
        });
      }
    },
    [runBackgroundAnalysis, triggerEngineMove],
  );

  // Load a Kibitz Intuition deck position onto the main board (blind or saved)
  const loadKibitzDeckPosition = useCallback(
    (index: number, forceFreshGuess = false) => {
      const normalized =
        ((index % KIBITZ_POSITIONS.length) + KIBITZ_POSITIONS.length) %
        KIBITZ_POSITIONS.length;
      const pos = KIBITZ_POSITIONS[normalized];
      const nonce = ++sessionNonceRef.current;

      stockfishEngine.stopActiveSearch();
      setIsEngineThinking(false);
      setActiveLab(null);
      setKibitzOutcome(null);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);
      setKibitzDeckIndex(normalized);
      setKibitzReplayStep(0);
      setKibitzAiNote(null);
      setKibitzTabAnalyzing(false);
      setStats((prev) => saveKibitzCursor(prev, normalized));

      const existing = forceFreshGuess
        ? null
        : stats.kibitzRecords[pos.id] ?? null;
      setPlayerColor(pos.sideToMove);
      setOrientation(pos.sideToMove);

      if (existing) {
        const board = new Chess(pos.fen);
        const applied = board.move(existing.guessedSan);
        setHistory(
          applied
            ? [
                { fen: pos.fen, lastMove: null },
                {
                  fen: board.fen(),
                  lastMove: { from: applied.from, to: applied.to },
                  san: applied.san,
                },
              ]
            : [{ fen: pos.fen, lastMove: null }],
        );
        setKibitzActiveRecord(existing);
        setKibitzTabRevealed(true);
        void runBackgroundAnalysis(
          applied ? board.fen() : pos.fen,
          nonce,
          { depth: 12, movetimeMs: 650 },
        );
      } else {
        setHistory([{ fen: pos.fen, lastMove: null }]);
        setKibitzActiveRecord(null);
        setKibitzTabRevealed(false);
        // Quietly warm up engine eval while eval bar remains hidden
        void runBackgroundAnalysis(pos.fen, nonce, {
          depth: 12,
          movetimeMs: 650,
        });
      }
    },
    [stats.kibitzRecords, runBackgroundAnalysis],
  );

  const handleOpenKibitzTab = useCallback(() => {
    setActiveTab('kibitz');
    if (liveRoomCode !== null) return;
    loadKibitzDeckPosition(kibitzDeckIndex, false);
  }, [liveRoomCode, kibitzDeckIndex, loadKibitzDeckPosition]);

  const handleReplayKibitzStep = useCallback(() => {
    const pos = activeDeckPosition;
    const line = pos.replayLine ?? [];
    if (line.length === 0) return;

    const nextStep = Math.min(line.length, kibitzReplayStep + 1);
    const board = new Chess(pos.fen);
    const nextHistory: GameSnapshot[] = [{ fen: pos.fen, lastMove: null }];
    for (let i = 0; i < nextStep; i++) {
      const moved = board.move(line[i]);
      if (!moved) break;
      nextHistory.push({
        fen: board.fen(),
        lastMove: { from: moved.from, to: moved.to },
        san: moved.san,
      });
    }
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHistory(nextHistory);
    setKibitzReplayStep(nextStep);
    void runBackgroundAnalysis(board.fen(), sessionNonceRef.current, {
      depth: 12,
      movetimeMs: 600,
    });
  }, [activeDeckPosition, kibitzReplayStep, runBackgroundAnalysis]);

  const handleResetKibitzToCritical = useCallback(() => {
    const pos = activeDeckPosition;
    setSelectedSquare(null);
    setPendingPromotion(null);
    setKibitzReplayStep(0);
    setHistory([{ fen: pos.fen, lastMove: null }]);
    void runBackgroundAnalysis(pos.fen, sessionNonceRef.current, {
      depth: 12,
      movetimeMs: 600,
    });
  }, [activeDeckPosition, runBackgroundAnalysis]);

  const handleAskKibitzCoach = useCallback(
    async (position: KibitzPosition, guessedSan: string) => {
      setKibitzAiLoading(true);
      setKibitzAiNote(null);
      try {
        const res = await explainKibitzHumanVsEngine(position, guessedSan);
        setKibitzAiNote({ source: res.source, rateLimited: res.rateLimited });
        setKibitzActiveRecord((prev) =>
          prev && prev.positionId === position.id
            ? { ...prev, aiDeepDive: res.text }
            : prev,
        );
        setStats((prev) => saveKibitzAiDeepDive(prev, position.id, res.text));
      } finally {
        setKibitzAiLoading(false);
      }
    },
    [],
  );

  // Launch Strategy Lab or Kibitz Challenge
  const launchLab = useCallback(
    (lab: StrategyLab, _challengeIdx = 0) => {
      unlockMoveFeedback();
      const nonce = ++sessionNonceRef.current;
      p2pRoom.disconnect();
      clearRoomCodeFromUrl();
      setLiveRoomCode(null);
      setLiveStatus('idle');
      setLiveResignedBy(null);
      setLiveRematchOfferedBy(null);
      setLiveTakebackRequestedBy(null);
      stockfishEngine.stopActiveSearch();
      setIsEngineThinking(false);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setHint(null);
      setKibitzOutcome(null);
      setActiveLab(lab);
      setActiveTab('feed');

      setStats((prev) => recordLabLaunch(prev, lab.id));

      if (lab.mode === 'kibitz') {
        setActiveTab('kibitz');
        loadKibitzDeckPosition(kibitzDeckIndex, false);
        return;
      }

      // Sparring Strategy Lab
      setPersonalityId(lab.recommendedPersonality);
      setPlayerColor(lab.playerColor);
      setOrientation(lab.playerColor);
      setHistory([{ fen: lab.fen, lastMove: null }]);
      setFeedEntries([
        {
          id: `lab-${lab.id}-${Date.now()}`,
          moveNumber: 1,
          ply: 0,
          actor: 'coach',
          quality: 'book',
          title: `${lab.title} — Lab Active`,
          summary: lab.openingIntro,
          detail: lab.strategicGoals.join(' '),
          themes: [lab.primaryTheme],
          source: 'offline',
          timestamp: Date.now(),
        },
      ]);

      void runBackgroundAnalysis(lab.fen, nonce, {
        depth: 12,
        movetimeMs: 700,
      });
    },
    [runBackgroundAnalysis, kibitzDeckIndex, loadKibitzDeckPosition],
  );

  // Reset current game or active lab (or leave live match / reset kibitz)
  const handleReset = useCallback(() => {
    if (isLiveMatch) {
      handleLeaveLiveMatch();
      return;
    }
    if (isKibitzTabActive) {
      loadKibitzDeckPosition(kibitzDeckIndex, true);
      return;
    }
    if (activeLab) {
      launchLab(activeLab, kibitzIndex);
    } else {
      startStandardGame(playerColor);
    }
  }, [
    isLiveMatch,
    handleLeaveLiveMatch,
    isKibitzTabActive,
    kibitzDeckIndex,
    loadKibitzDeckPosition,
    activeLab,
    kibitzIndex,
    launchLab,
    playerColor,
    startStandardGame,
  ]);

  // Kibitz actions after guessing
  const handleNextKibitz = useCallback(() => {
    if (!activeLab || activeLab.mode !== 'kibitz') return;
    launchLab(activeLab, kibitzIndex + 1);
  }, [activeLab, kibitzIndex, launchLab]);

  const handleRetryKibitz = useCallback(() => {
    if (!activeLab || activeLab.mode !== 'kibitz') return;
    launchLab(activeLab, kibitzIndex);
  }, [activeLab, kibitzIndex, launchLab]);

  const handleSparFromKibitz = useCallback(() => {
    unlockMoveFeedback();
    const nonce = ++sessionNonceRef.current;
    const fenNow = currentFen;
    setActiveLab(null);
    setKibitzOutcome(null);
    setFeedEntries((prev) => [
      {
        id: `spar-kibitz-${Date.now()}`,
        moveNumber: Math.ceil(history.length / 2),
        ply: history.length,
        actor: 'coach',
        quality: 'info',
        title: 'Sparring mode resumed from World Championship position',
        summary: `Playing on against ${selectedPersonality.name} (${selectedPersonality.eloLabel}).`,
        themes: ['Master Intuition'],
        source: 'offline',
        timestamp: Date.now(),
      },
      ...prev,
    ]);
    const board = new Chess(fenNow);
    if (!board.isGameOver() && board.turn() !== playerColor) {
      void triggerEngineMove(fenNow, nonce);
    }
  }, [currentFen, history.length, playerColor, selectedPersonality, triggerEngineMove]);

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const canHint =
    !isFairPlayLocked &&
    !isKibitzTabActive &&
    !isEngineThinking &&
    !chess.isGameOver() &&
    !isLiveMatchOver &&
    chess.turn() === playerColor &&
    !(activeKibitzChallenge && kibitzOutcome);

  const canTakeback = isLiveMatch
    ? history.length > 1 && liveStatus === 'connected' && !isLiveMatchOver
    : history.length > 1;

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-slate-950 text-slate-100 flex flex-col">
      {/* Compact Sticky App Header */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="w-full max-w-[440px] mx-auto px-2.5 py-2 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold tracking-tight text-slate-50 leading-none truncate">
                Chess Coach
              </h1>
              <p className="text-[10px] text-slate-400 leading-tight truncate mt-0.5">
                {isLiveMatch
                  ? `Live Match · ${liveRoomCode?.toUpperCase()}`
                  : activeLab
                    ? activeLab.title
                    : `${selectedPersonality.name} · ${selectedPersonality.eloLabel}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isOffline && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-semibold text-amber-300"
                title="Offline mode active — local Stockfish WASM ready"
              >
                <WifiOff className="w-3 h-3" />
                <span className="hidden min-[410px]:inline">Offline</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setCoachSettingsOpen(true)}
              aria-label="Coach Settings"
              title="Coach Settings — Gemini API key & offline mode"
              className={`inline-flex items-center justify-center p-1.5 rounded-lg border transition active:scale-95 ${
                geminiReady
                  ? 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/35 text-sky-300'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                unlockMoveFeedback();
                setLiveAlertsEnabled((v) => !v);
              }}
              aria-label="Toggle move sound and vibration"
              aria-pressed={liveAlertsEnabled}
              title={
                liveAlertsEnabled
                  ? 'Move sound & vibration ON (tap to mute)'
                  : 'Move sound & vibration muted (tap to enable)'
              }
              className={`inline-flex items-center justify-center p-1.5 rounded-lg border transition active:scale-95 ${
                liveAlertsEnabled
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {liveAlertsEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                isLiveMatch ? setActiveTab('feed') : setLiveModalOpen(true)
              }
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition active:scale-95 ${
                isLiveMatch
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
              title="Play a friend live via shareable link"
            >
              <Users className="w-3 h-3 text-emerald-400" />
              <span>{isLiveMatch ? 'Live' : 'Friend'}</span>
            </button>

            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-[10px] font-bold text-emerald-200 transition active:scale-95"
              >
                <Download className="w-3 h-3" />
                Install
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('stats')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-300 font-mono transition active:scale-95"
              title="Daily practice streak"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              {stats.streakDays}
            </button>
          </div>
        </div>
      </header>

      {/* Main Mobile-First Portrait Column (widens on sm+ for side fallen-piece trays) */}
      <main className="flex-1 w-full max-w-[440px] sm:max-w-[650px] mx-auto px-2.5 pt-2 pb-6 flex flex-col gap-2">
        {/* Compact 4-Personality Strip (or Live Match Turn Bar when playing a friend) */}
        {isLiveMatch ? (
          <div className="w-full max-w-[440px] mx-auto rounded-xl bg-slate-900/90 border border-emerald-500/30 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  liveStatus === 'connected'
                    ? 'bg-emerald-400'
                    : liveStatus === 'error' || liveStatus === 'disconnected'
                      ? 'bg-rose-400'
                      : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span className="font-bold text-slate-200 truncate">
                You ({playerColor === 'w' ? 'White' : 'Black'}) vs. Friend
              </span>
            </div>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                isLiveMatchOver
                  ? 'bg-amber-500/20 text-amber-200'
                  : liveStatus !== 'connected'
                    ? 'bg-slate-800 text-slate-300'
                    : chess.turn() === playerColor
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isLiveMatchOver
                ? 'Game Over'
                : liveStatus !== 'connected'
                  ? liveStatus === 'waiting'
                    ? 'Waiting'
                    : 'Connecting'
                  : chess.turn() === playerColor
                    ? 'Your Turn'
                    : "Friend's Turn"}
            </span>
          </div>
        ) : (
          <div
            className="w-full max-w-[440px] mx-auto grid grid-cols-4 gap-1.5"
            role="radiogroup"
            aria-label="Sparring engine strength"
          >
            {SPARRING_PERSONALITIES.map((p) => {
              const active = p.id === personalityId;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPersonalityId(p.id)}
                  className={`py-1.5 px-1 rounded-lg border text-center transition active:scale-95 ${
                    active
                      ? `${p.accentClass} shadow-sm`
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-bold leading-tight truncate">
                    {p.shortName}
                  </div>
                  <div className="text-[9px] opacity-80 leading-tight truncate">
                    {p.eloLabel}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Live Evaluation Bar (masked for Kibitz pre-guess & Fair-Play live matches) */}
        <EvalBar
          scoreCp={currentAnalysis?.scoreCp ?? 0}
          mate={currentAnalysis?.mate ?? null}
          depth={currentAnalysis?.depth ?? 0}
          isAnalyzing={isAnalyzing}
          engineReady={engineReady}
          hiddenForKibitz={isKibitzAwaitingGuess}
          hiddenForFairPlay={isFairPlayLocked}
        />

        {/* Game Status Banner (Check / Checkmate / Draw / Resign) */}
        {statusBanner && (
          <div className="w-full max-w-[440px] mx-auto px-3 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-center text-xs font-bold text-rose-200">
            {statusBanner}
          </div>
        )}

        {/* Centered Square Interactive Chessboard flanked by Side Fallen-Piece Trays on sm+ */}
        <div className="w-full flex items-stretch justify-center gap-2.5">
          <FallenSideTray
            color="w"
            pieces={fallenSummary.whiteFallen}
            materialLead={
              fallenSummary.netWhiteAdvantage > 0
                ? fallenSummary.netWhiteAdvantage
                : 0
            }
            isPlayer={playerColor === 'w'}
          />
          <div className="w-full max-w-[440px] min-w-0">
            <ChessBoard
              boardMap={boardMap}
              orientation={orientation}
              selectedSquare={selectedSquare}
              legalTargets={legalTargets}
              lastMove={currentSnapshot.lastMove}
              checkSquare={checkSquare}
              hintSourceSquare={hint ? hint.from : null}
              arrows={arrows}
              disabled={
                isEngineThinking ||
                (isLiveMatch && (liveStatus !== 'connected' || isLiveMatchOver))
              }
              pendingPromotion={pendingPromotion}
              onSquareTap={handleSquareTap}
              onSelectPromotion={(piece) => {
                if (!pendingPromotion) return;
                void executePlayerMove(
                  pendingPromotion.from,
                  pendingPromotion.to,
                  piece,
                );
              }}
              onCancelPromotion={() => setPendingPromotion(null)}
            />
          </div>
          <FallenSideTray
            color="b"
            pieces={fallenSummary.blackFallen}
            materialLead={
              fallenSummary.netWhiteAdvantage < 0
                ? -fallenSummary.netWhiteAdvantage
                : 0
            }
            isPlayer={playerColor === 'b'}
          />
        </div>

        {/* Compact Side-by-Side Fallen Pieces Strip on Mobile Portrait (<640px) */}
        <FallenMobileStrip
          whiteFallen={fallenSummary.whiteFallen}
          blackFallen={fallenSummary.blackFallen}
          netWhiteAdvantage={fallenSummary.netWhiteAdvantage}
          playerColor={playerColor}
        />

        {/* Compact Thumb-Reach Bottom Control Bar */}
        <ControlBar
          hint={hint}
          hintLoading={hintLoading}
          canHint={canHint}
          canTakeback={canTakeback}
          fairPlayLocked={isFairPlayLocked}
          isLiveMatch={isLiveMatch}
          takebackPending={liveTakebackRequestedBy === playerColor}
          onHint={handleHint}
          onTakeback={handleTakeback}
          onFlip={handleFlip}
          onReset={handleReset}
        />

        {/* Tabbed Coaching Panel */}
        <section
          className="w-full max-w-[440px] mx-auto mt-1 rounded-2xl bg-slate-900/55 border border-slate-800/90 overflow-hidden flex flex-col"
          aria-label="Coaching and learning panel"
        >
          {/* Thumb-Friendly 4-Tab Bar */}
          <div
            className="grid grid-cols-4 p-1 gap-0.5 bg-slate-900/95 border-b border-slate-800"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'feed'}
              aria-label="Coach Feed"
              onClick={() => setActiveTab('feed')}
              className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 py-1.5 px-1 rounded-xl text-[10px] sm:text-xs font-bold transition ${
                activeTab === 'feed'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Coach</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'labs'}
              aria-label="Strategy Labs"
              onClick={() => setActiveTab('labs')}
              className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 py-1.5 px-1 rounded-xl text-[10px] sm:text-xs font-bold transition ${
                activeTab === 'labs'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Labs</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'kibitz'}
              aria-label="Kibitz Intuition Mode"
              onClick={handleOpenKibitzTab}
              className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 py-1.5 px-1 rounded-xl text-[10px] sm:text-xs font-bold transition ${
                activeTab === 'kibitz'
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Brain className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Kibitz</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'stats'}
              aria-label="Stats & Streak"
              onClick={() => setActiveTab('stats')}
              className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 py-1.5 px-1 rounded-xl text-[10px] sm:text-xs font-bold transition ${
                activeTab === 'stats'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Stats</span>
            </button>
          </div>

          {/* Active Tab Content */}
          <div className="p-3 min-w-0 w-full">
            {activeTab === 'feed' && (
              <div className="space-y-3">
                {isLiveMatch && liveRoomCode && (
                  <LiveMatchCard
                    roomCode={liveRoomCode}
                    role={liveRole}
                    status={liveStatus}
                    statusDetail={liveStatusDetail}
                    playerColor={playerColor}
                    turn={chess.turn()}
                    fairPlay={liveFairPlay}
                    isGameOver={isLiveMatchOver}
                    resignedBy={liveResignedBy}
                    rematchOfferedBy={liveRematchOfferedBy}
                    takebackRequestedBy={liveTakebackRequestedBy}
                    alertsEnabled={liveAlertsEnabled}
                    onToggleAlerts={() => {
                      unlockMoveFeedback();
                      setLiveAlertsEnabled((v) => !v);
                    }}
                    onResign={handleResignLiveMatch}
                    onOfferRematch={handleOfferRematch}
                    onAcceptRematch={handleAcceptRematch}
                    onRespondTakeback={handleRespondTakeback}
                    onRetryConnect={() => handleJoinLiveRoom(liveRoomCode)}
                    onLeave={handleLeaveLiveMatch}
                  />
                )}
                <CoachFeedTab
                  entries={feedEntries}
                  hint={hint}
                  onAdvanceHint={handleHint}
                  moveHistorySan={moveHistorySan}
                  activeLab={activeLab}
                  kibitzChallenge={activeKibitzChallenge}
                  kibitzOutcome={kibitzOutcome}
                  kibitzIndex={kibitzIndex}
                  kibitzTotal={activeLab?.kibitzChallenges?.length ?? 0}
                  onNextKibitz={handleNextKibitz}
                  onRetryKibitz={handleRetryKibitz}
                  onSparFromKibitz={handleSparFromKibitz}
                  isEngineThinking={isEngineThinking}
                />
              </div>
            )}

            {activeTab === 'labs' && (
              <StrategyLabsTab
                activeLabId={activeLab?.id ?? null}
                activeKibitzId={activeKibitzChallenge?.id ?? null}
                labsTried={stats.labsTried}
                kibitzSolvedIds={stats.kibitzSolvedIds}
                onStartStandardGame={startStandardGame}
                onLaunchLab={launchLab}
                onOpenLiveMatch={() => setLiveModalOpen(true)}
              />
            )}

            {activeTab === 'kibitz' && (
              <KibitzModeTab
                positions={KIBITZ_POSITIONS}
                currentIndex={kibitzDeckIndex}
                currentRecord={kibitzActiveRecord}
                isRevealed={kibitzTabRevealed}
                isAnalyzingGuess={kibitzTabAnalyzing}
                kibitzXp={stats.kibitzXp}
                matchRate={getKibitzMatchRate(stats)}
                completedIds={new Set(Object.keys(stats.kibitzRecords))}
                replayStep={kibitzReplayStep}
                isReplaying={kibitzReplayStep > 0}
                onSelectIndex={(idx) => loadKibitzDeckPosition(idx, false)}
                onNextPosition={() =>
                  loadKibitzDeckPosition(kibitzDeckIndex + 1, false)
                }
                onRetryPosition={() =>
                  loadKibitzDeckPosition(kibitzDeckIndex, true)
                }
                onReplayStep={handleReplayKibitzStep}
                onResetToCritical={handleResetKibitzToCritical}
                onAskCoach={handleAskKibitzCoach}
                aiLoading={kibitzAiLoading}
                aiNote={kibitzAiNote}
              />
            )}

            {activeTab === 'stats' && (
              <StatsStreakTab
                stats={stats}
                engineReady={engineReady}
                geminiReady={geminiReady}
                onResetStats={() => setStats(resetAllStats())}
              />
            )}
          </div>
        </section>
      </main>

      {/* Play a Friend Live Setup Modal */}
      <LiveMatchModal
        isOpen={liveModalOpen}
        isOffline={isOffline}
        onClose={() => setLiveModalOpen(false)}
        onCreateRoom={handleCreateLiveRoom}
        onJoinRoom={handleJoinLiveRoom}
      />

      {/* Coach Settings Modal (BYOK Gemini API Key in localStorage) */}
      <CoachSettingsModal
        isOpen={coachSettingsOpen}
        isOffline={isOffline}
        onClose={() => setCoachSettingsOpen(false)}
        onKeyChanged={(source) => setGeminiReady(source !== 'offline')}
      />
    </div>
  );
}

export default App;
