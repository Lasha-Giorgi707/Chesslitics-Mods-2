// Goontin (250), powered by Maia-2. He doesn't know about fumbles: Maia sees Gigachad as a plain rook,
// so he happily parks queens next to him. That's intended.
//
// Maia-2 can't play below its "under 1100" group, so on its own Goontin plays like a ~1000. The author
// chose (2026-12-02, beyond the spec's numbers) to make him a real 250: looser sampling, fewer mates
// spotted, random blunders, and a habit of walking queens into Gigachad's fumbles.
import type { Move } from '../../core/types';
import type { MaiaPosition } from '../../engine/maia/encode';
import { softmax } from '../../engine/maia/encode';
import { inCheck, legalMoves, makeMove, sqName, uciOf, type NMove, type NPos } from './engine';
import { toMaiaPosition, type NnnState } from './rules';

export const GOONTIN = {
  id: 'goontin',
  name: 'Goontin',
  rating: 250,
  avatar: 'goontin',
  /** Maia-2's weakest group ("under 1100" on Lichess), closest to a 250 player. */
  eloSelf: 600,
  eloOppo: 1000,
  /** Sample from the 10 most likely legal moves, renormalised (spec: 5 at 1.0; loosened by the author). */
  topK: 10,
  temperature: 1.6,
  /** If a mate in 1 is available, take it this often (spec: 0.7; lowered by the author). */
  mateInOneChance: 0.3,
  /** If he can move a queen where Gigachad can fumble it next move, do that this often. */
  hangQueenChance: 0.35,
  /** Otherwise play a random legal move this often (a 250 hangs pieces and misses threats). */
  blunderChance: 0.4,
  minThinkMs: 600,
  maxThinkMs: 2000,
};
export type GoontinConfig = typeof GOONTIN;

/** What the bot needs from Maia: scores for a given list of moves in a position Maia can encode. */
export interface NnnMaia {
  policyFor(pos: MaiaPosition, moves: string[], selfElo: number, oppoElo: number): Promise<Map<string, number> | null>;
}

const isMate = (pos: NPos, m: NMove) => {
  const after = makeMove(pos, m).pos;
  return inCheck(after) && legalMoves(after).length === 0;
};

/** Black's moves Goontin considers: promotions are always to a queen. */
export function candidateMoves(pos: NPos): NMove[] {
  return legalMoves(pos).filter((m) => !m.promotion || m.promotion === 'q');
}

/** Softmax over the legal moves only, keep the top K, renormalise, sample. */
export function sampleTopK(moves: NMove[], policy: Map<string, number>, cfg: Pick<GoontinConfig, 'topK' | 'temperature'>, rng: () => number): NMove {
  const probs = softmax(moves.map((m) => policy.get(uciOf(m))!), cfg.temperature);
  const top = probs
    .map((p, i) => [p, i] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, cfg.topK);
  const total = top.reduce((s, [p]) => s + p, 0);
  let r = rng() * total;
  for (const [p, i] of top) {
    r -= p;
    if (r <= 0) return moves[i];
  }
  return moves[top[top.length - 1][1]];
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, g: 5, q: 9, k: 0 };
const material = (pos: NPos) => pos.board.reduce((s, p) => s + (p ? (p.c === 'b' ? 1 : -1) * VALUE[p.t] : 0), 0);

/** Fallback when Maia isn't available: a 2-ply material search (Black's view), random among the best. */
export function fallbackMove(pos: NPos, moves: NMove[], rng: () => number): NMove {
  let best: NMove[] = [];
  let bestScore = -Infinity;
  for (const m of moves) {
    const after = makeMove(pos, m).pos;
    const replies = legalMoves(after);
    let score: number;
    if (!replies.length) score = inCheck(after) ? 1000 : 0;
    else score = Math.min(...replies.map((r) => material(makeMove(after, r).pos)));
    if (score > bestScore) [best, bestScore] = [[m], score];
    else if (score === bestScore) best.push(m);
  }
  return best[Math.floor(rng() * best.length)];
}

/** True if `m` moves a Black queen to a square White's Gigachad can fumble on his next move. */
export function walksIntoFumble(pos: NPos, m: NMove): boolean {
  if (m.piece !== 'q' || m.color !== 'b') return false;
  const after = makeMove(pos, m).pos;
  return legalMoves(after).some((w) => w.piece === 'g' && makeMove(after, w).fumbled === m.to);
}

export interface PickInfo {
  move: NMove;
  how: 'mate-in-1' | 'hang-queen' | 'blunder' | 'maia' | 'fallback';
}

/** Goontin's choice (no delay). */
export async function pickGoontinMove(s: NnnState, maia: NnnMaia | null | undefined, rng: () => number, cfg: GoontinConfig = GOONTIN): Promise<PickInfo> {
  const moves = candidateMoves(s.pos);
  if (!moves.length) throw new Error('No legal moves');
  const mates = moves.filter((m) => isMate(s.pos, m));
  if (mates.length && rng() < cfg.mateInOneChance) return { move: mates[Math.floor(rng() * mates.length)], how: 'mate-in-1' };
  if (rng() < cfg.hangQueenChance) {
    const hangs = moves.filter((m) => walksIntoFumble(s.pos, m));
    if (hangs.length) return { move: hangs[Math.floor(rng() * hangs.length)], how: 'hang-queen' };
  }
  if (rng() < cfg.blunderChance) return { move: moves[Math.floor(rng() * moves.length)], how: 'blunder' };
  let policy: Map<string, number> | null = null;
  try {
    policy = maia ? await maia.policyFor(toMaiaPosition(s.pos), moves.map(uciOf), cfg.eloSelf, cfg.eloOppo) : null;
  } catch {
    policy = null;
  }
  if (!policy) return { move: fallbackMove(s.pos, moves, rng), how: 'fallback' };
  return { move: sampleTopK(moves, policy, cfg, rng), how: 'maia' };
}

/** Goontin's move with the human-feel delay (at least 600 ms, at most ~2 s in total). */
export async function chooseGoontinMove(
  s: NnnState,
  maia: NnnMaia | null | undefined,
  opts: { rng?: () => number; minThinkMs?: number; maxThinkMs?: number } = {},
): Promise<Move> {
  const rng = opts.rng ?? Math.random;
  const minMs = opts.minThinkMs ?? GOONTIN.minThinkMs;
  const maxMs = opts.maxThinkMs ?? GOONTIN.maxThinkMs;
  const t0 = Date.now();
  const { move } = await pickGoontinMove(s, maia, rng);
  const wait = minMs + rng() * Math.max(0, maxMs - minMs) - (Date.now() - t0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const out: Move = { from: sqName(move.from), to: sqName(move.to) };
  if (move.promotion) out.promotion = move.promotion;
  return out;
}
