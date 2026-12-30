import type { StrategyLab } from '../types/chess';

export const STRATEGY_LABS: StrategyLab[] = [
  {
    id: 'evans-gambit',
    title: 'Evans Gambit',
    subtitle: 'Sacrifice a wing pawn for lightning development & initiative',
    tag: 'Attacking Gambit',
    mode: 'sparring',
    // After 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5
    fen: 'r1bqk1nr/pppp1ppp/2n5/b3p3/2B1P3/2P2N2/P2P1PPP/RNBQK2R w KQkq - 1 6',
    playerColor: 'w',
    recommendedPersonality: 'club',
    concepts: ['Tempo Gain', 'Central Domination', 'King Attack'],
    strategicGoals: [
      'Strike the center immediately with d4 and castle kingside (O-O) while Black’s king is still stuck on e8.',
      'Use the open a3–f8 diagonal (Ba3) and Qb3 to target f7 and stop Black from castling comfortably.',
      'Trade time and piece activity for the sacrificed b4 pawn — never play passively in a gambit.',
    ],
    openingIntro:
      'You just offered the iconic Evans Gambit (4.b4 Bxb4 5.c3 Ba5). You are down a wing pawn, but Black lost two tempi moving the bishop. Seize the center with d4 or castle rapidly and launch an attack!',
    primaryTheme: 'Gambit Initiative',
  },
  {
    id: 'queens-gambit',
    title: "Queen's Gambit",
    subtitle: 'Central control, Carlsbad minority attacks & positional squeeze',
    tag: 'Positional Mastery',
    mode: 'sparring',
    // After 1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.cxd5 exd5 5.Bg5 Be7 6.e3 c6 7.Bd3 Nbd7 8.Qc2 O-O
    fen: 'r1bq1rk1/pp1nbppp/2p2n2/3p2B1/3P4/2NBP3/PPQ2PPP/R3K1NR w KQ - 4 9',
    playerColor: 'w',
    recommendedPersonality: 'grinder',
    concepts: ['Minority Attack', 'Pawn Structure', 'Outpost Control'],
    strategicGoals: [
      'Complete kingside development (Nf3 or Nge2, then O-O) and bring a rook to the half-open c-file (Rc1).',
      'Prepare the classic Carlsbad minority attack (Rb1, b4–b5) to shatter Black’s c6–d5 pawn chain and leave a backward pawn on c6.',
      'Control the key e5 outpost and keep Black’s light-squared bishop passive behind its pawns.',
    ],
    openingIntro:
      'Welcome to the Queen’s Gambit Declined Exchange (Carlsbad) structure. Complete development, claim the semi-open c-file, and prepare the queenside b4–b5 minority attack to squeeze Black positionally.',
    primaryTheme: 'Pawn Structure',
  },
  {
    id: 'sicilian-dragon',
    title: 'Sicilian Najdorf / Dragon Setup',
    subtitle: 'Asymmetric counterattacking imbalances on opposite wings',
    tag: 'Dynamic Counterplay',
    mode: 'sparring',
    // After 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 g6 6.Be3 Bg7 7.f3 O-O 8.Qd2 Nc6 9.Bc4 Bd7 10.O-O-O
    fen: 'r2q1rk1/pp1bppbp/2np1np1/8/2BNP3/2N1BP2/PPPQ2PP/2KR3R b - - 6 10',
    playerColor: 'b',
    recommendedPersonality: 'tactician',
    concepts: ['Opposite-Side Castling', 'c-File Counterplay', 'Dragon Diagonal'],
    strategicGoals: [
      'Play as Black! Seize the half-open c-file immediately (Rc8) and eye Ne5–c4 to harass White’s king shelter.',
      'Unleash the fianchettoed Dragon bishop on g7 along the long h8–a1 diagonal toward White’s king on c1.',
      'Look for dynamic counter-strikes (Qa5, Rfc8, or even tactical exchange sacrifices Rxc3!) before White’s h4–h5 pawn storm lands.',
    ],
    openingIntro:
      'You are playing Black in the razor-sharp Sicilian Dragon Yugoslav Attack. White just castled queenside (10.O-O-O). Race for counterplay down the c-file (Rc8, Ne5, Qa5) and weaponize your g7 Dragon bishop!',
    primaryTheme: 'Piece Activity',
  },
  {
    id: 'king-pawn-opposition',
    title: 'King & Pawn Opposition Lab',
    subtitle: 'Pure endgame calculation, key squares & winning technique',
    tag: 'Endgame Technique',
    mode: 'sparring',
    // Classic winning key-square opposition: White Ke4, e3 vs Black Ke7 (1.Ke5! wins, 1.e4? Ke6! draws!)
    fen: '8/4k3/8/8/4K3/4P3/8/8 w - - 0 1',
    playerColor: 'w',
    recommendedPersonality: 'stockfish',
    concepts: ['Direct Opposition', 'Key Squares (d5/e5/f5)', 'King Leads Pawn'],
    strategicGoals: [
      'Rule #1: Lead with your KING, not your pawn! Pushing 1.e4? allows 1...Ke6! and throws away the win into a draw.',
      'Seize one of the three key squares two ranks ahead of your e3 pawn (d5, e5, or f5) — 1.Ke5! immediately claims direct opposition.',
      'Force Black’s king to step aside, outflank to the 6th rank, and escort the pawn smoothly to promotion.',
    ],
    openingIntro:
      'Pure endgame calculation! White is winning, but ONLY with accurate technique. Do NOT push 1.e4? hastily — step onto a key square (d5, e5, or f5) with your king to claim opposition against Stockfish!',
    primaryTheme: 'Endgame Opposition',
  },
  {
    id: 'kibitz-mode',
    title: 'Kibitz / Human Intuition Mode',
    subtitle: 'Guess the World Champion move before seeing Stockfish eval',
    tag: 'Master Intuition',
    mode: 'kibitz',
    // Defaults to first challenge (Fischer vs Spassky 1972 G6)
    fen: '2r2qk1/r2n2p1/p3p2p/2pp4/8/Q3P3/PP2BPPP/2R2RK1 w - - 0 20',
    playerColor: 'w',
    recommendedPersonality: 'grinder',
    concepts: ['Candidate Moves', 'Strategic Intuition', 'Pattern Recognition'],
    strategicGoals: [
      'The evaluation bar is hidden until you play your move — trust your own human calculation first.',
      'Ask: Which piece is worst placed? Where is the structural target? Is there a forcing central break or outpost?',
      'After playing, compare your intuition with both the World Champion’s move and Stockfish’s evaluation.',
    ],
    openingIntro:
      'Evaluation is hidden! Put yourself in the World Champion’s seat, read the position deeply, and tap your move on the board before Stockfish reveals the truth.',
    primaryTheme: 'Master Intuition',
    kibitzChallenges: [
      {
        id: 'fischer-spassky-1972-g6',
        title: 'Break the Hanging Center',
        event: '1972 World Championship · Game 6',
        players: 'Bobby Fischer (White) vs. Boris Spassky',
        fen: '2r2qk1/r2n2p1/p3p2p/2pp4/8/Q3P3/PP2BPPP/2R2RK1 w - - 0 20',
        playerColor: 'w',
        masterMoveUci: 'e3e4',
        masterMoveSan: 'e4',
        alternativeGoodUci: ['b2b4'],
        prompt:
          'White has just traded on e6, leaving Black with a loosened e6–d5–c5 pawn mass and an exposed king. How did Fischer rip open the position on move 20?',
        masterRationale:
          '20.e4! immediately undermines Black’s central pawns, opens lines for the e2-bishop and f1-rook, and clears the path for Fischer’s legendary kingside attack (which famously earned a standing ovation from Spassky!).',
        keyTheme: 'Center Control',
      },
      {
        id: 'karpov-kasparov-1985-g16',
        title: 'The Immortal Octopus Knight',
        event: '1985 World Championship · Game 16',
        players: 'Anatoly Karpov vs. Garry Kasparov (Black)',
        fen: 'r2qr1k1/5ppp/p4n2/1pbP1bB1/1n6/N1N2B2/PP1Q1PPP/3R1RK1 b - - 1 16',
        playerColor: 'b',
        masterMoveUci: 'b4d3',
        masterMoveSan: 'Nd3',
        prompt:
          'Kasparov sacrificed a pawn in the Sicilian for fierce piece activity. Which paralyzing outpost did Black’s b4-knight leap into on move 16?',
        masterRationale:
          '16...Nd3! planted the legendary "Octopus Knight" deep in White’s camp. Supported on d3, it cuts White’s board in half, blocks the d-file, eyes f2 and b2, and completely suffocated Karpov’s pieces.',
        keyTheme: 'Piece Activity',
      },
      {
        id: 'botvinnik-tal-1960-g6',
        title: 'The Magician’s Knight Sacrifice',
        event: '1960 World Championship · Game 6',
        players: 'Mikhail Botvinnik vs. Mikhail Tal (Black)',
        fen: '2r3k1/pp4bp/3p2p1/3Ppb1n/1qr5/2N1B1PP/PP2QPBK/R1R5 b - - 1 21',
        playerColor: 'b',
        masterMoveUci: 'h5f4',
        masterMoveSan: 'Nf4',
        alternativeGoodUci: ['c4c3'],
        prompt:
          'Black’s pieces swarm around White’s kingside and queenside, but Botvinnik hopes to consolidate. How did Mikhail Tal detonate the board with pure attacking intuition?',
        masterRationale:
          '21...Nf4!! sacrifices a full knight to unleash Black’s g7-bishop laser, crack open the light squares around White’s king, and throw the World Champion into an unsolvable tactical storm.',
        keyTheme: 'Gambit Initiative',
      },
      {
        id: 'anand-gelfand-2012-g8',
        title: 'The 17-Move Queen Trap',
        event: '2012 World Championship · Game 8',
        players: 'Viswanathan Anand (White) vs. Boris Gelfand',
        fen: 'rn2r1k1/pp3p1p/3p2p1/2pP3P/2P5/2N5/PPKQ3P/1R3B1q w - - 0 17',
        playerColor: 'w',
        masterMoveUci: 'd2f2',
        masterMoveSan: 'Qf2',
        prompt:
          'Black’s queen just greedily gobbled the rook on h1. Look at the trapped queen’s escape squares — what quiet killer move forced Gelfand to resign immediately?',
        masterRationale:
          '17.Qf2!! calmly seals every escape square of Black’s queen while threatening Bg2/Bf3/Rxh1. Gelfand resigned on the spot in the shortest decisive game in modern World Championship history!',
        keyTheme: 'Tactical Alertness',
      },
    ],
  },
];

export function getLabById(id: string): StrategyLab | undefined {
  return STRATEGY_LABS.find((lab) => lab.id === id);
}
