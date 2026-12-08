// Stockfish 19 at full strength. It plays normal chess on the real board and never sees Verity.
// While Verity is friendly, moves that land on his square are removed with UCI `searchmoves`.
import { chessLegalMoves, uciToMove } from '../../core/chess';
import type { BotChoiceOptions, BotConfig, BotEngines, DetailedMove, EngineLike, Move } from '../../core/types';
import { VALUE, hintDue, legalMoves, toEngineFen, type VerityState } from './rules';

export const STOCKFISH_MOVETIME = 1000;

export const STOCKFISH_BOT: BotConfig = {
  id: 'stockfish',
  name: 'Stockfish',
  rating: 3600,
  startingCoins: 0, // not used by this mod
  lore: 'Can’t see Verity.',
  avatar: 'stockfish',
  brain: {
    kind: 'stockfish',
    movetime: STOCKFISH_MOVETIME,
    multiPv: 1,
    moneyWeight: 0,
    pick: [{ p: 1, withinCp: 0 }],
    maxDropCp: 0,
    alwaysTakeMateInOne: false,
  },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** If the engine fails: the most valuable capture, else the first move. */
export function fallbackMove(moves: DetailedMove[]): DetailedMove {
  const caps = moves.filter((m) => m.captured).sort((a, b) => VALUE[b.captured!] - VALUE[a.captured!]);
  return caps[0] ?? moves[0];
}

/**
 * Best move among `moves` for the side to move. A hanging king is captured without asking the engine
 * (that position is invalid for Stockfish and must never be sent to it).
 */
export async function bestMove(state: VerityState, engine: EngineLike | undefined, movetime: number, moves: DetailedMove[]): Promise<DetailedMove> {
  const kill = moves.find((m) => m.captured === 'k');
  if (kill) return kill;
  if (moves.length === 1) return moves[0];
  if (!engine) return fallbackMove(moves);
  const restricted = moves.length < chessLegalMoves(state.fen).length;
  const res = await engine.search({
    fen: toEngineFen(state),
    movetime,
    multiPv: 1,
    searchMoves: restricted ? moves.map((m) => m.uci) : undefined,
  });
  if (!res.ok) return fallbackMove(moves);
  return moves.find((m) => m.uci === res.bestmove) ?? fallbackMove(moves);
}

const movetimeOf = (bot: BotConfig) => (bot.brain.kind === 'stockfish' ? (bot.brain.movetime ?? STOCKFISH_MOVETIME) : STOCKFISH_MOVETIME);

export async function chooseVerityMove(state: VerityState, engines: BotEngines, bot: BotConfig, opts: BotChoiceOptions = {}): Promise<Move> {
  const started = Date.now();
  const rng = opts.rng ?? Math.random;
  const moves = legalMoves(state);
  if (moves.length === 0) throw new Error('Bot has no legal move (the game should be over)');
  const chosen = await bestMove(state, engines.stockfish, movetimeOf(bot), moves);
  if (opts.minThinkMs) {
    const target = opts.minThinkMs + rng() * Math.max(0, (opts.maxThinkMs ?? opts.minThinkMs) - opts.minThinkMs);
    const wait = target - (Date.now() - started);
    if (wait > 0) await sleep(wait);
  }
  return uciToMove(chosen.uci);
}

/** Mode A hint: Stockfish's best move for the PLAYER (never onto Verity), or null if no hint is due. */
export async function findHint(state: VerityState, engine: EngineLike | undefined, movetime = STOCKFISH_MOVETIME): Promise<Move | null> {
  if (!hintDue(state)) return null;
  const moves = legalMoves(state);
  if (!moves.length) return null;
  const m = await bestMove(state, engine, movetime, moves);
  return { from: m.from, to: m.to };
}
