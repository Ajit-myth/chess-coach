import { Chess } from 'chess.js';
import type {
  EngineAnalysis,
  EngineLine,
  SparringPersonality,
} from '../types/chess';

interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multiPV?: number;
  onUpdate?: (analysis: EngineAnalysis) => void;
}

export interface OpponentMoveResult {
  moveUci: string;
  san: string;
  wasIntentionalSlip: boolean;
}

type LineHandler = (line: string) => void;

function convertPvUciToSan(fen: string, pvUci: string[]): string[] {
  const chess = new Chess(fen);
  const sanMoves: string[] = [];
  for (const uci of pvUci) {
    if (uci.length < 4) break;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    try {
      const move = chess.move({ from, to, promotion });
      if (!move) break;
      sanMoves.push(move.san);
    } catch {
      break;
    }
  }
  return sanMoves;
}

function parseInfoLine(
  raw: string,
  fen: string,
  sideToMove: 'w' | 'b',
): EngineLine | null {
  if (!raw.startsWith('info ') || !raw.includes(' pv ')) return null;
  if (raw.includes('upperbound') || raw.includes('lowerbound')) return null;

  const depthMatch = raw.match(/\bdepth\s+(\d+)/);
  const multipvMatch = raw.match(/\bmultipv\s+(\d+)/);
  const cpMatch = raw.match(/\bscore\s+cp\s+(-?\d+)/);
  const mateMatch = raw.match(/\bscore\s+mate\s+(-?\d+)/);
  const pvMatch = raw.match(/\bpv\s+(.+)$/);

  if (!depthMatch || !pvMatch || (!cpMatch && !mateMatch)) return null;

  const depth = Number(depthMatch[1]);
  const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
  const sign = sideToMove === 'w' ? 1 : -1;

  let scoreCp = 0;
  let mate: number | null = null;

  if (mateMatch) {
    const rawMate = Number(mateMatch[1]);
    mate = rawMate * sign;
    scoreCp = mate > 0 ? 10000 - Math.abs(mate) * 10 : -10000 + Math.abs(mate) * 10;
  } else if (cpMatch) {
    scoreCp = Number(cpMatch[1]) * sign;
  }

  const pvUci = pvMatch[1].trim().split(/\s+/).slice(0, 8);
  const pvSan = convertPvUciToSan(fen, pvUci);

  if (pvUci.length === 0 || pvSan.length === 0) return null;

  return {
    multipv,
    depth,
    scoreCp,
    mate,
    pvUci,
    pvSan,
    bestMoveUci: pvUci[0],
    bestMoveSan: pvSan[0],
  };
}

class StockfishEngineService {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private status: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  private listeners = new Set<LineHandler>();
  private queue: Promise<unknown> = Promise.resolve();
  private activeSearchStopper: (() => void) | null = null;
  private analysisSeq = 0;

  getStatus(): 'idle' | 'loading' | 'ready' | 'error' {
    return this.status;
  }

  async init(): Promise<void> {
    if (this.status === 'ready' && this.worker) return;
    if (this.readyPromise) return this.readyPromise;

    this.status = 'loading';
    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const workerUrl = `${import.meta.env.BASE_URL}stockfish/stockfish.js`;
        const worker = new Worker(workerUrl);
        this.worker = worker;

        let uciOk = false;
        const timeoutId = window.setTimeout(() => {
          if (this.status !== 'ready') {
            this.status = 'error';
            reject(new Error('Stockfish WASM initialization timed out'));
          }
        }, 15000);

        const onInitLine = (line: string) => {
          if (line === 'uciok' && !uciOk) {
            uciOk = true;
            this.sendRaw('setoption name Hash value 16');
            this.sendRaw('setoption name MultiPV value 2');
            this.sendRaw('isready');
          } else if (line === 'readyok') {
            window.clearTimeout(timeoutId);
            this.listeners.delete(onInitLine);
            this.status = 'ready';
            resolve();
          }
        };

        this.listeners.add(onInitLine);

        worker.onmessage = (event: MessageEvent<string>) => {
          const text = typeof event.data === 'string' ? event.data : String(event.data);
          for (const line of text.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            for (const listener of this.listeners) {
              listener(trimmed);
            }
          }
        };

        worker.onerror = (err) => {
          window.clearTimeout(timeoutId);
          this.status = 'error';
          reject(err instanceof Error ? err : new Error(err.message || 'Worker error'));
        };

        this.sendRaw('uci');
      } catch (err) {
        this.status = 'error';
        reject(err);
      }
    });

    return this.readyPromise;
  }

  private sendRaw(cmd: string): void {
    this.worker?.postMessage(cmd);
  }

  private waitForToken(token: string, timeoutMs = 4000): Promise<void> {
    return new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => {
        this.listeners.delete(handler);
        resolve();
      }, timeoutMs);

      const handler: LineHandler = (line) => {
        if (line === token || line.startsWith(token + ' ')) {
          window.clearTimeout(timer);
          this.listeners.delete(handler);
          resolve();
        }
      };

      this.listeners.add(handler);
    });
  }

  private runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  stopActiveSearch(): void {
    if (this.activeSearchStopper) {
      this.activeSearchStopper();
      this.activeSearchStopper = null;
    }
  }

  async analyzePosition(
    fen: string,
    options: AnalyzeOptions = {},
  ): Promise<EngineAnalysis> {
    const seq = ++this.analysisSeq;
    // Interrupt any currently running background analysis promptly
    this.stopActiveSearch();

    return this.runSerialized(async () => {
      await this.init();

      const chess = new Chess(fen);
      if (chess.isGameOver()) {
        const mateVal = chess.isCheckmate()
          ? chess.turn() === 'w'
            ? -1
            : 1
          : null;
        return {
          fen,
          depth: 0,
          scoreCp: mateVal ? mateVal * 10000 : 0,
          mate: mateVal,
          lines: [],
          bestMoveUci: null,
        };
      }

      // If a newer analysis request already superseded this one, skip heavy search
      if (seq !== this.analysisSeq) {
        return {
          fen,
          depth: 0,
          scoreCp: 0,
          mate: null,
          lines: [],
          bestMoveUci: null,
        };
      }

      const depth = options.depth ?? 13;
      const movetimeMs = options.movetimeMs ?? 850;
      const multiPV = options.multiPV ?? 2;
      const sideToMove = chess.turn();

      this.sendRaw('setoption name UCI_LimitStrength value false');
      this.sendRaw('setoption name Skill Level value 20');
      this.sendRaw(`setoption name MultiPV value ${multiPV}`);
      this.sendRaw('isready');
      await this.waitForToken('readyok', 2000);

      const lineMap = new Map<number, EngineLine>();
      let maxDepth = 0;

      const buildSnapshot = (bestMoveUci: string | null): EngineAnalysis => {
        const sorted = Array.from(lineMap.values()).sort(
          (a, b) => a.multipv - b.multipv,
        );
        const top = sorted[0];
        return {
          fen,
          depth: top?.depth ?? maxDepth,
          scoreCp: top?.scoreCp ?? 0,
          mate: top?.mate ?? null,
          lines: sorted,
          bestMoveUci: bestMoveUci ?? top?.bestMoveUci ?? null,
        };
      };

      return new Promise<EngineAnalysis>((resolve) => {
        let settled = false;

        const finish = (bestMoveUci: string | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(hardTimer);
          this.listeners.delete(onLine);
          if (this.activeSearchStopper === stopper) {
            this.activeSearchStopper = null;
          }
          resolve(buildSnapshot(bestMoveUci));
        };

        const stopper = () => {
          if (!settled) {
            this.sendRaw('stop');
          }
        };
        this.activeSearchStopper = stopper;

        const hardTimer = window.setTimeout(() => {
          this.sendRaw('stop');
          window.setTimeout(() => finish(null), 150);
        }, movetimeMs + 1200);

        const onLine: LineHandler = (line) => {
          if (line.startsWith('info ')) {
            const parsed = parseInfoLine(line, fen, sideToMove);
            if (parsed) {
              maxDepth = Math.max(maxDepth, parsed.depth);
              lineMap.set(parsed.multipv, parsed);
              if (options.onUpdate && parsed.multipv === 1 && parsed.depth >= 6) {
                options.onUpdate(buildSnapshot(null));
              }
            }
          } else if (line.startsWith('bestmove ')) {
            const moveToken = line.split(/\s+/)[1];
            const bestMoveUci =
              moveToken && moveToken !== '(none)' ? moveToken : null;
            finish(bestMoveUci);
          }
        };

        this.listeners.add(onLine);
        this.sendRaw(`position fen ${fen}`);
        this.sendRaw(`go depth ${depth} movetime ${movetimeMs}`);
      });
    });
  }

  async pickOpponentMove(
    fen: string,
    personality: SparringPersonality,
  ): Promise<OpponentMoveResult | null> {
    // Cancel any lingering background analysis so the opponent replies crisply
    this.stopActiveSearch();

    return this.runSerialized(async () => {
      await this.init();

      const chess = new Chess(fen);
      if (chess.isGameOver()) return null;

      const legalMoves = chess.moves({ verbose: true });
      if (legalMoves.length === 0) return null;
      if (legalMoves.length === 1) {
        const only = legalMoves[0];
        return {
          moveUci: `${only.from}${only.to}${only.promotion ?? ''}`,
          san: only.san,
          wasIntentionalSlip: false,
        };
      }

      const sideToMove = chess.turn();
      const moveNumber = Number(fen.split(' ')[5] ?? '1');

      // Club Sparring (~1000 Elo): fetch MultiPV=5 at shallow depth to choose natural
      // developing moves and occasionally introduce an instructive 1-move tactical opening.
      if (personality.id === 'club') {
        this.sendRaw('setoption name UCI_LimitStrength value false');
        this.sendRaw('setoption name Skill Level value 3');
        this.sendRaw('setoption name MultiPV value 5');
        this.sendRaw('isready');
        await this.waitForToken('readyok', 2000);

        const lines = await this.collectLines(fen, personality.depth, personality.movetimeMs, sideToMove);
        if (lines.length > 0) {
          const sign = sideToMove === 'w' ? 1 : -1;
          const scoredForEngine = lines.map((l) => ({
            line: l,
            engineCp: l.scoreCp * sign,
          }));
          const bestEngineCp = scoredForEngine[0].engineCp;

          const allowSlip =
            moveNumber >= 4 &&
            !chess.inCheck() &&
            Math.random() < personality.blunderChance;

          if (allowSlip && scoredForEngine.length >= 3) {
            // Pick a plausible human-like inaccuracy (90..380 cp worse than best, avoiding instant self-mate)
            const tacticalSlip = scoredForEngine.find((item) => {
              const drop = bestEngineCp - item.engineCp;
              return drop >= 80 && drop <= 420 && item.line.mate === null;
            });
            if (tacticalSlip) {
              return {
                moveUci: tacticalSlip.line.bestMoveUci,
                san: tacticalSlip.line.bestMoveSan,
                wasIntentionalSlip: true,
              };
            }
          }

          // Otherwise pick naturally from top 2-3 solid moves weighted toward development
          const pool = scoredForEngine.slice(0, Math.min(3, scoredForEngine.length));
          const acceptable = pool.filter(
            (item) => bestEngineCp - item.engineCp <= 120,
          );
          const candidates = acceptable.length > 0 ? acceptable : [pool[0]];
          const pickIdx =
            candidates.length > 1 && Math.random() < 0.42
              ? Math.min(1, candidates.length - 1)
              : 0;
          const chosen = candidates[pickIdx].line;
          return {
            moveUci: chosen.bestMoveUci,
            san: chosen.bestMoveSan,
            wasIntentionalSlip: false,
          };
        }
      }

      // Tactician (~1350), Grinder (~1650), and Full Stockfish
      if (personality.uciElo) {
        this.sendRaw('setoption name UCI_LimitStrength value true');
        this.sendRaw(`setoption name UCI_Elo value ${personality.uciElo}`);
      } else {
        this.sendRaw('setoption name UCI_LimitStrength value false');
        this.sendRaw(`setoption name Skill Level value ${personality.skillLevel}`);
      }
      this.sendRaw('setoption name MultiPV value 1');
      this.sendRaw('isready');
      await this.waitForToken('readyok', 2000);

      const bestUci = await this.searchBestMove(
        fen,
        personality.depth,
        personality.movetimeMs,
      );

      if (!bestUci) {
        const fallback = legalMoves[0];
        return {
          moveUci: `${fallback.from}${fallback.to}${fallback.promotion ?? ''}`,
          san: fallback.san,
          wasIntentionalSlip: false,
        };
      }

      const verifier = new Chess(fen);
      const from = bestUci.slice(0, 2);
      const to = bestUci.slice(2, 4);
      const promotion = bestUci.length > 4 ? bestUci[4] : undefined;
      const moved = verifier.move({ from, to, promotion });

      return {
        moveUci: bestUci,
        san: moved ? moved.san : bestUci,
        wasIntentionalSlip: false,
      };
    });
  }

  private collectLines(
    fen: string,
    depth: number,
    movetimeMs: number,
    sideToMove: 'w' | 'b',
  ): Promise<EngineLine[]> {
    return new Promise((resolve) => {
      const map = new Map<number, EngineLine>();
      let settled = false;

      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.listeners.delete(onLine);
        resolve(Array.from(map.values()).sort((a, b) => a.multipv - b.multipv));
      };

      const timer = window.setTimeout(() => {
        this.sendRaw('stop');
        window.setTimeout(finish, 150);
      }, movetimeMs + 1000);

      const onLine: LineHandler = (line) => {
        if (line.startsWith('info ')) {
          const parsed = parseInfoLine(line, fen, sideToMove);
          if (parsed) map.set(parsed.multipv, parsed);
        } else if (line.startsWith('bestmove ')) {
          finish();
        }
      };

      this.listeners.add(onLine);
      this.sendRaw(`position fen ${fen}`);
      this.sendRaw(`go depth ${depth} movetime ${movetimeMs}`);
    });
  }

  private searchBestMove(
    fen: string,
    depth: number,
    movetimeMs: number,
  ): Promise<string | null> {
    return new Promise((resolve) => {
      let settled = false;

      const finish = (uci: string | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.listeners.delete(onLine);
        resolve(uci);
      };

      const timer = window.setTimeout(() => {
        this.sendRaw('stop');
        window.setTimeout(() => finish(null), 150);
      }, movetimeMs + 1200);

      const onLine: LineHandler = (line) => {
        if (line.startsWith('bestmove ')) {
          const token = line.split(/\s+/)[1];
          finish(token && token !== '(none)' ? token : null);
        }
      };

      this.listeners.add(onLine);
      this.sendRaw(`position fen ${fen}`);
      this.sendRaw(`go depth ${depth} movetime ${movetimeMs}`);
    });
  }

  terminate(): void {
    this.stopActiveSearch();
    this.worker?.terminate();
    this.worker = null;
    this.readyPromise = null;
    this.status = 'idle';
    this.listeners.clear();
  }
}

export const stockfishEngine = new StockfishEngineService();
