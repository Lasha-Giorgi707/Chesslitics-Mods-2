// Tunable bot configs. Coins are integer tenths (500 = 50.0).
//
// All three bots are Maia-2 (CSSLab, MIT licence): a neural net trained on real Lichess blitz games
// that plays the moves humans of a given rating actually play. `rating` is what the UI shows;
// `brain.elo` is what Maia is given, on the Lichess blitz scale. Maia-2 groups ratings into
// "under 1100", 100-point steps from 1100 to 1999, and "2000+", so 600 means "under 1100" (its
// weakest players, closest to a chess.com ~250 player) and anything from 2000 up is its strongest.
import type { BotConfig, StockfishBrain } from '../../core/types';

export const BOTS: BotConfig[] = [
  {
    id: 'debtin',
    name: 'Debtin',
    rating: 250,
    startingCoins: 500,
    lore: 'Spends like there’s no tomorrow.',
    avatar: 'debtin',
    // Full human variety, including the weird moves real beginners play.
    brain: { kind: 'maia', elo: 600, temperature: 1, topP: 1 },
  },
  {
    id: 'earntin',
    name: 'Earntin',
    rating: 999,
    startingCoins: 1500,
    lore: 'Saved up. Plays it safe.',
    avatar: 'earntin',
    brain: { kind: 'maia', elo: 1300, temperature: 1, topP: 0.95 },
  },
  {
    id: 'king-inflatin',
    name: 'King Inflatin',
    rating: 2300,
    startingCoins: 5000, // 500.0
    lore: 'The reason this whole chess economy exists.',
    avatar: 'king-inflatin',
    // Maia-2's top group is 2000+, so King Inflatin always plays Maia's most likely move (temperature 0),
    // which plays clearly stronger than sampling.
    brain: { kind: 'maia', elo: 2000, temperature: 0, topP: 1 },
  },
];

/** The previous Stockfish-based brains, kept so they can be compared or switched back quickly. */
export const LEGACY_STOCKFISH_BRAINS: Record<string, StockfishBrain> = {
  debtin: {
    kind: 'stockfish',
    depth: 6,
    multiPv: 8,
    moneyWeight: 2,
    pick: [
      { p: 0.5, withinCp: 0 },
      { p: 0.4, withinCp: 350 },
      { p: 0.1, withinCp: 700 },
    ],
    maxDropCp: 900,
    alwaysTakeMateInOne: false,
  },
  earntin: {
    kind: 'stockfish',
    depth: 10,
    multiPv: 6,
    moneyWeight: 6,
    pick: [
      { p: 0.75, withinCp: 0 },
      { p: 0.21, withinCp: 150 },
      { p: 0.04, withinCp: 350 },
    ],
    maxDropCp: 900,
    alwaysTakeMateInOne: true,
  },
  'king-inflatin': {
    kind: 'stockfish',
    movetime: 1000,
    multiPv: 1,
    limitStrength: { elo: 2300 },
    moneyWeight: 0,
    pick: [{ p: 1, withinCp: 0 }],
    maxDropCp: 0,
    alwaysTakeMateInOne: false,
  },
};

export const botById = (id: string): BotConfig => {
  const b = BOTS.find((x) => x.id === id);
  if (!b) throw new Error(`Unknown bot ${id}`);
  return b;
};
