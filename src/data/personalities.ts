import type { SparringPersonality, SparringPersonalityId } from '../types/chess';

export const SPARRING_PERSONALITIES: SparringPersonality[] = [
  {
    id: 'club',
    name: 'Club Sparring',
    shortName: 'Club',
    eloLabel: '~1000 Elo',
    description:
      'Plays natural developing moves and occasionally leaves a 1-move tactic to test your alertness.',
    skillLevel: 1,
    depth: 7,
    movetimeMs: 280,
    blunderChance: 0.28,
    accentClass: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
  },
  {
    id: 'tactician',
    name: 'Tactical Tactician',
    shortName: 'Tactician',
    eloLabel: '~1350 Elo',
    description:
      'Sharp club fighter that punishes hanging pieces, forks, and weak back ranks.',
    skillLevel: 6,
    uciElo: 1350,
    depth: 10,
    movetimeMs: 420,
    blunderChance: 0.06,
    accentClass: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
  },
  {
    id: 'grinder',
    name: 'Positional Grinder',
    shortName: 'Grinder',
    eloLabel: '~1650 Elo',
    description:
      'Fights patiently for central outposts, cleaner pawn structures, and endgame edges.',
    skillLevel: 12,
    uciElo: 1650,
    depth: 12,
    movetimeMs: 550,
    blunderChance: 0,
    accentClass: 'text-sky-400 border-sky-500/40 bg-sky-500/10',
  },
  {
    id: 'stockfish',
    name: 'Full Stockfish',
    shortName: 'Stockfish',
    eloLabel: 'Full NNUE',
    description:
      'Unrestricted local Stockfish 17.1 WASM — also powers the live eval bar, hints, and blunder detection.',
    skillLevel: 20,
    depth: 14,
    movetimeMs: 700,
    blunderChance: 0,
    accentClass: 'text-violet-400 border-violet-500/40 bg-violet-500/10',
  },
];

export function getPersonalityById(
  id: SparringPersonalityId,
): SparringPersonality {
  return (
    SPARRING_PERSONALITIES.find((p) => p.id === id) ?? SPARRING_PERSONALITIES[0]
  );
}
