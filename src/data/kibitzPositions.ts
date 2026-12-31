import type { KibitzPosition } from '../types/chess';

/**
 * Curated championship & super-GM intuition positions.
 * - Includes 5 turning points from the 2026 FIDE World Chess Championship
 *   (D. Gukesh vs. Javokhir Sindarov, Geneva 2026) and 7 iconic modern
 *   World Championship / super-GM games.
 * - Every FEN, actualMove, engineBestMove, humanCandidates[].move, and
 *   replayLine[] is verified legal in `chess.js` by `scripts/verify-kibitz.mjs`.
 * - `engineBestMove` values were computed directly via Stockfish 17.1 WASM
 *   (MultiPV 3, depth 13).
 */
export const KIBITZ_POSITIONS: KibitzPosition[] = [
  {
    id: 'wcc26-g11-bd5',
    title: 'Active Bishop or Kingside Clamp?',
    event: '2026 World Chess Championship, Game 11',
    players: 'Javokhir Sindarov (White) vs. D. Gukesh',
    year: 2026,
    difficulty: 'Intermediate',
    fen: '2q5/p2b1rk1/3P1p2/P1p1p1pp/8/2Q1P1PP/3R2B1/6K1 w - - 1 36',
    sideToMove: 'w',
    actualMove: 'Bd5',
    humanCandidates: [
      { move: 'Bd5', label: 'Centralize with tempo', likelihood: 48 },
      { move: 'h4', label: 'Freeze kingside pawns', likelihood: 31 },
      { move: 'Bf3', label: 'Target h5 weakness', likelihood: 21 },
    ],
    engineBestMove: 'h4',
    strategicTheme: 'Prophylaxis',
    explanation:
      'Sindarov chose the natural forcing 36.Bd5 to kick Black’s rook off f7 and activate his bishop immediately on a dream central outpost. Stockfish slightly prefers 36.h4 first to fix Black’s kingside pawns before fighting over the dark squares.',
    replayLine: ['Bd5', 'Be6', 'Qc4', 'Bxd5', 'Qxd5'],
  },
  {
    id: 'wcc26-g10-ng5',
    title: 'Petrov Exchange Sacrifice Storm',
    event: '2026 World Chess Championship, Game 10',
    players: 'D. Gukesh (White) vs. Javokhir Sindarov',
    year: 2026,
    difficulty: 'Advanced',
    fen: '1r3rk1/ppp2ppp/2np1b2/7b/q6P/2PBBN2/PPP2PPQ/1K1R3R w - - 13 17',
    sideToMove: 'w',
    actualMove: 'Ng5',
    humanCandidates: [
      { move: 'Ng5', label: 'Sacrifice the exchange', likelihood: 44 },
      { move: 'Qh3', label: 'Unpin & eye kingside', likelihood: 34 },
      { move: 'Rdg1', label: 'Prepare g4 storm', likelihood: 22 },
    ],
    engineBestMove: 'Ng5',
    strategicTheme: 'Exchange Sacrifice',
    explanation:
      'Gukesh boldly offered the d1-rook with 17.Ng5, trusting that ripping open the h7-b1 diagonal and dragging Black’s pieces toward defense would outweigh material. Stockfish backs the champion’s intuition as its top line after 17...Bxd1 18.Rxd1.',
    replayLine: ['Ng5', 'Bxd1', 'Rxd1', 'Rfe8', 'Nxh7'],
  },
  {
    id: 'wcc26-g5-bd5',
    title: 'Pinning for the Decisive Net',
    event: '2026 World Chess Championship, Game 5',
    players: 'Javokhir Sindarov (White) vs. D. Gukesh',
    year: 2026,
    difficulty: 'Advanced',
    fen: '6k1/1p2Rr2/2p2p1p/8/nq3P2/8/2b3BP/B5RK w - - 2 36',
    sideToMove: 'w',
    actualMove: 'Bd5+',
    humanCandidates: [
      { move: 'Bd5+', label: 'Deflect the pinned rook', likelihood: 54 },
      { move: 'Bxc6+', label: 'Discovered attack check', likelihood: 29 },
      { move: 'Re2', label: 'Target the c2 bishop', likelihood: 17 },
    ],
    engineBestMove: 'Bd5+',
    strategicTheme: 'Tactical Deflection',
    explanation:
      'Under severe attack, Sindarov slashed open the a2–g8 diagonal with 36.Bd5+, exploiting the absolute pin against f7 while threatening devastating checks along the g-file. Both human instinct and Stockfish rank it as the only move that keeps White on top (and after 36...Kf8?? in the game, mate followed swiftly).',
    replayLine: ['Bd5+', 'Kf8', 'Rxf7+', 'Ke8', 'Rg8+', 'Qf8', 'Rgxf8#'],
  },
  {
    id: 'wcc26-g7-rb2',
    title: 'Second-Rank Invasion Choice',
    event: '2026 World Chess Championship, Game 7',
    players: 'Javokhir Sindarov vs. D. Gukesh (Black)',
    year: 2026,
    difficulty: 'Intermediate',
    fen: '1r1qr1k1/5pp1/4p2p/3pP2P/p1PbnBN1/P5P1/4QPK1/2R1R3 b - - 1 26',
    sideToMove: 'b',
    actualMove: 'Rb2',
    humanCandidates: [
      { move: 'Rb2', label: 'Hit queen & f2 pawn', likelihood: 52 },
      { move: 'Rb3', label: 'Target a3 & c3 grip', likelihood: 30 },
      { move: 'Nc3', label: 'Fork queen & rook', likelihood: 18 },
    ],
    engineBestMove: 'Rb3',
    strategicTheme: 'Time-Trouble Practicality',
    explanation:
      'Gukesh instinctively slammed 26...Rb2 onto the second rank with tempo against White’s queen, forcing an immediate tactical simplification where Black kept a pleasant initiative. Stockfish marginally prefers 26...Rb3 to keep queens on while strangling White’s queenside pawns.',
    replayLine: ['Rb2', 'Rc2', 'Qb8', 'Rxb2', 'Qxb2'],
  },
  {
    id: 'wcc26-g13-nc4',
    title: 'Clinching the Crown in Geneva',
    event: '2026 World Chess Championship, Game 13',
    players: 'Javokhir Sindarov vs. D. Gukesh (Black)',
    year: 2026,
    difficulty: 'Intermediate',
    fen: 'r3kb1r/3q1pp1/pnp1p1bp/3pP3/3P4/4BNNP/PP3PP1/2RQ1RK1 b kq - 1 17',
    sideToMove: 'b',
    actualMove: 'Nc4',
    humanCandidates: [
      { move: 'Nc4', label: 'Seize queenside outpost', likelihood: 49 },
      { move: 'Be7', label: 'Calm development', likelihood: 35 },
      { move: 'Bh7', label: 'Prophylactic retreat', likelihood: 16 },
    ],
    engineBestMove: 'Nc4',
    strategicTheme: 'Outpost Control',
    explanation:
      'Needing a win in the match’s decisive Game 13, Gukesh bypassed passive development for the sharp 17...Nc4, hitting both b2 and the e3-bishop to generate real imbalances. Stockfish agrees that jumping onto c4 fights best for equality and active counterplay.',
    replayLine: ['Nc4', 'Qe2', 'Be7', 'b3', 'Nxe3'],
  },
  {
    id: 'carlsen-nepo21-g6',
    title: 'Queen vs. Two Rooks Imbalance',
    event: '2021 World Championship, Game 6',
    players: 'Magnus Carlsen (White) vs. Ian Nepomniachtchi',
    year: 2021,
    difficulty: 'Advanced',
    fen: '2rr4/5pkp/4pp2/pp6/3bq3/PP1N2P1/2QRPP1P/2R3K1 w - - 4 26',
    sideToMove: 'w',
    actualMove: 'Qxc8',
    humanCandidates: [
      { move: 'Qxc8', label: 'Trade queen for two rooks', likelihood: 46 },
      { move: 'Qd1', label: 'Maintain queens & pin', likelihood: 32 },
      { move: 'Qb1', label: 'Safe retreat, hold tension', likelihood: 22 },
    ],
    engineBestMove: 'Qxc8',
    strategicTheme: 'Positional Imbalance',
    explanation:
      'Carlsen gave up his queen for both Black rooks and a pawn with 26.Qxc8, steering into the longest World Championship game in history where his practical endgame grinding thrived. Stockfish concurs that trading off queens turns White’s risk into a clean, pressuring structure.',
    replayLine: ['Qxc8', 'Rxc8', 'Rxc8', 'Qd5'],
  },
  {
    id: 'carlsen-karjakin16-tb4',
    title: 'Championship-Clinching Queen Sac',
    event: '2016 World Championship Tiebreak, Game 4',
    players: 'Magnus Carlsen (White) vs. Sergey Karjakin',
    year: 2016,
    difficulty: 'Intermediate',
    fen: '2R5/4bppk/1p1p4/5R1P/4PQ2/5P2/r4q1P/7K w - - 5 50',
    sideToMove: 'w',
    actualMove: 'Qh6+',
    humanCandidates: [
      { move: 'Qh6+', label: 'Deflection mate in two', likelihood: 62 },
      { move: 'Rg5', label: 'Block the g-file attack', likelihood: 21 },
      { move: 'Rh8+', label: 'Force king corner check', likelihood: 17 },
    ],
    engineBestMove: 'Qh6+',
    strategicTheme: 'Deflection',
    explanation:
      'With only seconds left in rapid tiebreaks, Carlsen slammed down 50.Qh6+! — sacrificing the queen to force a textbook mate via 50...Kxh6 51.Rh8# or 50...gxh6 51.Rxf7#. Stockfish confirms forced mate in two, crowning the moment in World Championship lore.',
  },
  {
    id: 'kasparov-topalov99',
    title: "Kasparov's Immortal Rook Sacrifice",
    event: 'Hoogovens Wijk aan Zee, Round 4',
    players: 'Garry Kasparov (White) vs. Veselin Topalov',
    year: 1999,
    difficulty: 'Advanced',
    fen: 'b2r3r/k4p1p/p2q1np1/NppP4/3p1Q2/P4PPB/1PP4P/1K1RR3 w - - 1 24',
    sideToMove: 'w',
    actualMove: 'Rxd4',
    humanCandidates: [
      { move: 'Rxd4', label: 'Start the king hunt', likelihood: 45 },
      { move: 'Nc6+', label: 'Tactical check first', likelihood: 35 },
      { move: 'c4', label: 'Stabilize queenside', likelihood: 20 },
    ],
    engineBestMove: 'Rxd4',
    strategicTheme: 'Exchange Sacrifice',
    explanation:
      'Kasparov stunned the chess world with 24.Rxd4! to rip away the d-pawn shielding Black’s king and prepare 25.Re7+! after 24...cxd4. Remarkably, Stockfish 17.1 still confirms 24.Rxd4 as White’s sharpest continuation — even if Black could have fought harder by declining with 24...Kb6.',
    replayLine: ['Rxd4', 'cxd4', 'Re7+', 'Kb6', 'Qxd4+'],
  },
  {
    id: 'fischer-spassky72-g6',
    title: 'Break the Hanging Center',
    event: '1972 World Championship, Game 6',
    players: 'Bobby Fischer (White) vs. Boris Spassky',
    year: 1972,
    difficulty: 'Intermediate',
    fen: '2r2qk1/r2n2p1/p3p2p/2pp4/8/Q3P3/PP2BPPP/2R2RK1 w - - 0 20',
    sideToMove: 'w',
    actualMove: 'e4',
    humanCandidates: [
      { move: 'e4', label: 'Rip open the center', likelihood: 56 },
      { move: 'b3', label: 'Slow queenside clamp', likelihood: 24 },
      { move: 'Qa5', label: 'Fix the queenside', likelihood: 20 },
    ],
    engineBestMove: 'e4',
    strategicTheme: 'Center Break',
    explanation:
      'Fischer timed 20.e4! to undermine Black’s hanging d5–c5 pawns just as White’s bishop and rook aimed straight toward the kingside. Stockfish agrees that opening the center immediately maximizes White’s coordination in one of chess history’s most praised games.',
  },
  {
    id: 'karpov-kasparov85-g16',
    title: 'The Immortal Octopus Knight',
    event: '1985 World Championship, Game 16',
    players: 'Anatoly Karpov vs. Garry Kasparov (Black)',
    year: 1985,
    difficulty: 'Intermediate',
    fen: 'r2qr1k1/5ppp/p4n2/1pbP1bB1/1n6/N1N2B2/PP1Q1PPP/3R1RK1 b - - 1 16',
    sideToMove: 'b',
    actualMove: 'Nd3',
    humanCandidates: [
      { move: 'Nd3', label: 'Plant the Octopus Knight', likelihood: 58 },
      { move: 'Qd6', label: 'Block d-pawn cleanly', likelihood: 26 },
      { move: 'h6', label: 'Question the g5 bishop', likelihood: 16 },
    ],
    engineBestMove: 'Qd6',
    strategicTheme: 'Outpost Control',
    explanation:
      'Kasparov jumped straight onto the legendary d3 outpost with 16...Nd3!, paralyzing White’s entire army under real match pressure. Stockfish prefers the quieter 16...Qd6 first to deny White counterplay against the d-file, illustrating how humans prize psychological strangulation.',
  },
  {
    id: 'botvinnik-tal60-g6',
    title: 'The Magician’s Knight Sacrifice',
    event: '1960 World Championship, Game 6',
    players: 'Mikhail Botvinnik vs. Mikhail Tal (Black)',
    year: 1960,
    difficulty: 'Advanced',
    fen: '2r3k1/pp4bp/3p2p1/3Ppb1n/1qr5/2N1B1PP/PP2QPBK/R1R5 b - - 1 21',
    sideToMove: 'b',
    actualMove: 'Nf4',
    humanCandidates: [
      { move: 'Nf4', label: 'Explosive piece sacrifice', likelihood: 47 },
      { move: 'Nf6', label: 'Solid regrouping', likelihood: 31 },
      { move: 'Bd7', label: 'Prepare quiet pressure', likelihood: 22 },
    ],
    engineBestMove: 'Nf6',
    strategicTheme: 'Time-Trouble Practicality',
    explanation:
      'Tal ignited the board with 21...Nf4!, betting that Botvinnik could not solve the tactical minefield along the g7-diagonal over the board. Stockfish prefers the cool-headed 21...Nf6 to keep full tension without risking material, proving why Tal’s intuition terrified champions.',
  },
  {
    id: 'anand-gelfand12-g8',
    title: 'The 17-Move Queen Trap',
    event: '2012 World Championship, Game 8',
    players: 'Viswanathan Anand (White) vs. Boris Gelfand',
    year: 2012,
    difficulty: 'Intermediate',
    fen: 'rn2r1k1/pp3p1p/3p2p1/2pP3P/2P5/2N5/PPKQ3P/1R3B1q w - - 0 17',
    sideToMove: 'w',
    actualMove: 'Qf2',
    humanCandidates: [
      { move: 'Qf2', label: 'Seal queen escape squares', likelihood: 55 },
      { move: 'Bd3', label: 'Attack h1 immediately', likelihood: 28 },
      { move: 'hxg6', label: 'Crack f7 first', likelihood: 17 },
    ],
    engineBestMove: 'Qf2',
    strategicTheme: 'Quiet Killer Move',
    explanation:
      'Instead of rushing with 17.Bd3, Anand played the icy 17.Qf2!, calmly removing Black’s queen retreat squares and forcing immediate resignation. Stockfish agrees completely, rating 17.Qf2 miles ahead of every natural-looking attacking alternative.',
  },
];

export function getKibitzPositionById(id: string): KibitzPosition | undefined {
  return KIBITZ_POSITIONS.find((p) => p.id === id);
}
