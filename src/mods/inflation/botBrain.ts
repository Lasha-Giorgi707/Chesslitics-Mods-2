// Bot move choice. Two brains:
//  • Maia-2 (all current bots): human move probabilities for the rating, restricted to affordable moves.
//  • Stockfish (legacy): search only affordable moves, re-score with money, then weaken by profile.
import { softmax } from '../../engine/maia/encode';
import { chessLegalMoves, isSquareAttacked, other, pieceTypesOf, positionKey, turnOf, uciToMove } from '../../core/chess';
import type {
  BotChoiceOptions,
  BotConfig,
  BotEngines,
  DetailedMove,
  EngineLike,
  MaiaBrain,
  MaiaLike,
  Move,
  PvLine,
  StockfishBrain,
} from '../../core/types';
import {
  BASE_PRICE,
  INF,
  applyMove,
  cheapestOwnPrice,
  legalMoves,
  moveCost,
  movePayout,
  outcome,
  priceTenths,
  toEngineFen,
  type InflationState,
} from './rules';

export const SURVIVAL_PENALTY = 2000;

export interface Candidate {
  move: DetailedMove;
  adjusted: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function chooseInflationMove(
  state: InflationState,
  engines: BotEngines,
  bot: BotConfig,
  opts: BotChoiceOptions = {},
): Promise<Move> {
  const started = Date.now();
  const rng = opts.rng ?? Math.random;
  const moves = legalMoves(state);
  if (moves.length === 0) throw new Error('Bot has no affordable move (should have been a bankruptcy)');

  const chosen =
    moves.length === 1
      ? moves[0]
      : bot.brain.kind === 'maia'
        ? await pickMaia(state, engines.maia, bot.brain, moves, rng)
        : await pickStockfish(state, engines.stockfish, bot.brain, moves, rng);

  if (opts.minThinkMs) {
    const target = opts.minThinkMs + rng() * Math.max(0, (opts.maxThinkMs ?? opts.minThinkMs) - opts.minThinkMs);
    const wait = target - (Date.now() - started);
    if (wait > 0) await sleep(wait);
  }
  return uciToMove(chosen.uci);
}

// ------------------------------------------------------------------------------------------ Maia

/** True if, after this move, the wallet can't cover the cheapest piece we could need next turn. */
function leavesBroke(state: InflationState, move: DetailedMove): boolean {
  const color = move.color;
  if (state.wallets[color] === INF) return false;
  const next = applyMove(state, move).state;
  return (next.wallets[color] as number) < cheapestOwnPrice(next.fen, color, state.n + 1);
}

async function pickMaia(
  state: InflationState,
  maia: MaiaLike | undefined,
  brain: MaiaBrain,
  moves: DetailedMove[],
  rng: () => number,
): Promise<DetailedMove> {
  const policy = maia ? await maia.policy(toEngineFen(state), brain.elo, brain.elo) : null;
  if (!policy) return fallbackMove(state, moves);
  // Maia knows chess, not coins: it only ever chooses among affordable moves, and avoids moves that
  // would leave it unable to pay for anything next turn (unless every move does).
  let pool = moves.filter((m) => policy.has(m.uci));
  if (pool.length === 0) return fallbackMove(state, moves);
  const safe = pool.filter((m) => !leavesBroke(state, m));
  if (safe.length) pool = safe;
  // A bot that always plays its top move walks into the same positions again and again and drifts into
  // threefold-repetition draws, so it never goes back to a position it has already had, unless it must.
  if (brain.temperature <= 0) {
    const fresh = pool.filter((m) => !state.positionCounts[positionKey(m.after)]);
    if (fresh.length) pool = fresh;
  }
  return sampleFromPolicy(pool, policy, brain, rng);
}

/** Samples a move from Maia's probabilities (temperature + nucleus/top-p), like the official engine. */
export function sampleFromPolicy(
  pool: DetailedMove[],
  policy: Map<string, number>,
  brain: Pick<MaiaBrain, 'temperature' | 'topP'>,
  rng: () => number,
): DetailedMove {
  const logits = pool.map((m) => policy.get(m.uci)!);
  if (brain.temperature <= 0) return pool[logits.indexOf(Math.max(...logits))];
  const probs = softmax(logits, brain.temperature);
  const order = probs.map((p, i) => [p, i] as const).sort((a, b) => b[0] - a[0]);
  const kept: (readonly [number, number])[] = [];
  let cum = 0;
  for (const entry of order) {
    if (kept.length && cum >= brain.topP) break;
    kept.push(entry);
    cum += entry[0];
  }
  let r = rng() * cum;
  for (const [p, i] of kept) {
    r -= p;
    if (r <= 0) return pool[i];
  }
  return pool[kept[kept.length - 1][1]];
}

// ------------------------------------------------------------------------------------- Stockfish

async function pickStockfish(
  state: InflationState,
  engine: EngineLike | undefined,
  brain: StockfishBrain,
  moves: DetailedMove[],
  rng: () => number,
): Promise<DetailedMove> {
  if (brain.alwaysTakeMateInOne) {
    const win = findImmediateWin(state, moves);
    if (win) return win;
  }
  if (!engine) return fallbackMove(state, moves);

  const restricted = moves.length < chessLegalMoves(state.fen).length;
  const res = await engine.search({
    fen: toEngineFen(state),
    depth: brain.depth,
    movetime: brain.movetime,
    multiPv: Math.min(brain.multiPv, moves.length),
    searchMoves: restricted ? moves.map((m) => m.uci) : undefined,
    limitStrength: brain.limitStrength,
  });
  if (!res.ok) return fallbackMove(state, moves);

  const byUci = new Map(moves.map((m) => [m.uci, m]));
  // Single-PV brains just play Stockfish's move.
  if (brain.multiPv === 1) return byUci.get(res.bestmove) ?? fallbackMove(state, moves);

  const cands = scoreCandidates(state, res.lines, byUci, brain);
  if (cands.length === 0) return byUci.get(res.bestmove) ?? fallbackMove(state, moves);
  return pickByProfile(cands, brain, rng).move;
}

export function scoreCandidates(
  state: InflationState,
  lines: PvLine[],
  byUci: Map<string, DetailedMove>,
  brain: StockfishBrain,
): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const move = byUci.get(line.pv[0]);
    if (!move || seen.has(move.uci)) continue;
    seen.add(move.uci);
    let adjusted = line.score + (brain.moneyWeight * (movePayout(state, move) - moveCost(state, move))) / 10;
    if (leavesBroke(state, move)) adjusted -= SURVIVAL_PENALTY;
    out.push({ move, adjusted });
  }
  return out.sort((a, b) => b.adjusted - a.adjusted);
}

export function pickByProfile(sorted: Candidate[], brain: StockfishBrain, rng: () => number): Candidate {
  const best = sorted[0].adjusted;
  const pool = sorted.filter((c) => best - c.adjusted <= brain.maxDropCp);
  const r = rng();
  let acc = 0;
  for (const band of brain.pick) {
    acc += band.p;
    if (r < acc) {
      const options = pool.filter((c) => best - c.adjusted <= band.withinCp);
      return options[Math.floor(rng() * options.length)] ?? sorted[0];
    }
  }
  return sorted[0];
}

/** A move that ends the game in our favour right now: checkmate, or the opponent can't afford anything. */
export function findImmediateWin(state: InflationState, moves: DetailedMove[]): DetailedMove | null {
  const mate = moves.find((m) => m.san.endsWith('#'));
  if (mate) return mate;

  const me = turnOf(state.fen);
  const opp = other(me);
  const oppWallet = state.wallets[opp];
  if (oppWallet === INF) return null;
  // A capture can only remove the opponent's piece types, so if they can afford their priciest type
  // at their next price step now, no move of ours can bankrupt them.
  const nextN = me === 'b' ? state.n + 1 : state.n;
  const priciest = Math.max(...[...pieceTypesOf(state.fen, opp)].map((t) => priceTenths(t, nextN)));
  if (oppWallet >= priciest) return null;

  for (const m of moves) {
    const o = outcome(applyMove(state, m).state);
    if (o && o.winner === me) return m;
  }
  return null;
}

/** Used when the engine times out or rejects the position: cheapest move that doesn't hang the mover. */
export function fallbackMove(state: InflationState, moves: DetailedMove[]): DetailedMove {
  const opp = other(turnOf(state.fen));
  const byCost = [...moves].sort((a, b) => moveCost(state, a) - moveCost(state, b));
  for (const m of byCost) {
    const attacked = isSquareAttacked(m.after, m.to, opp);
    const fairTrade = !!m.captured && BASE_PRICE[m.captured] >= BASE_PRICE[m.piece];
    if (!attacked || fairTrade) return m;
  }
  return byCost[0];
}
