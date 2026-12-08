// "Chess, but there's inflation" — the referee. Pure functions over plain data.
// All money is integer tenths of a coin. Prices are always computed fresh from n.
import {
  START_FEN,
  chessLegalMoves,
  givesCheck,
  halfmoveClock,
  inCheck,
  isInsufficientMaterial,
  other,
  pieceTypesOf,
  positionKey,
  sameMove,
  turnOf,
} from '../../core/chess';
import type { Color, DetailedMove, GameEvent, Move, Outcome, PieceType } from '../../core/types';

export { other };

/** Integer tenths, or 'inf' for King Inflatin's infinite treasury. */
export type Coins = number | 'inf';
export const INF = 'inf' as const;

export const BASE_PRICE: Record<PieceType, number> = { p: 1, k: 2, n: 3, b: 3, r: 5, q: 9 };
/** Display order in the inflation panel. */
export const PRICE_ORDER: PieceType[] = ['p', 'k', 'n', 'b', 'r', 'q'];

export const PLAYER_START_COINS = 500; // 50.0

/** +10% per completed full move. */
export const multiplier = (n: number): number => Math.pow(1.1, n);

export function priceTenths(type: PieceType, n: number): number {
  return Math.round(BASE_PRICE[type] * 10 * multiplier(n));
}

/** Coins are always shown with exactly one decimal. Integer maths only, so display == value. */
export function formatCoins(c: Coins): string {
  if (c === INF) return '∞';
  const sign = c < 0 ? '-' : '';
  const a = Math.abs(c);
  return `${sign}${Math.floor(a / 10)}.${a % 10}`;
}

/** e.g. 1.21 → "1.21x" (takes the multiplier value so animated in-between values format too). */
export const formatMultiplier = (m: number): string => `${m.toFixed(2)}x`;

export function canAfford(wallet: Coins, cost: number): boolean {
  return wallet === INF || wallet >= cost;
}

export interface InflationState {
  fen: string;
  /** Completed full moves. Increments after Black's move. */
  n: number;
  wallets: Record<Color, Coins>;
  startWallets: Record<Color, Coins>;
  positionCounts: Record<string, number>;
  lastMove: DetailedMove | null;
  resigned: Color | null;
}

export interface InflationInit {
  white: Coins;
  black: Coins;
  fen?: string;
  n?: number;
}

export function initialState(opts: InflationInit): InflationState {
  const fen = opts.fen ?? START_FEN;
  return {
    fen,
    n: opts.n ?? 0,
    wallets: { w: opts.white, b: opts.black },
    startWallets: { w: opts.white, b: opts.black },
    positionCounts: { [positionKey(fen)]: 1 },
    lastMove: null,
    resigned: null,
  };
}

/** Inflation has no special pieces, so the engine board is the real board. */
export const toEngineFen = (s: InflationState): string => s.fen;

/** Cost of a move = current price of the moving piece. Castling → king, promotion/en passant → pawn. */
export function moveCost(state: InflationState, move: DetailedMove): number {
  return priceTenths(move.piece, state.n);
}

/** Payout = captured piece's current price (same n as the cost). */
export function movePayout(state: InflationState, move: DetailedMove): number {
  return move.captured ? priceTenths(move.captured, state.n) : 0;
}

export interface MoveOption {
  move: DetailedMove;
  cost: number;
  affordable: boolean;
}

/** Chess-legal moves for the side to move, each tagged with its cost and whether it's affordable. */
export function chessMovesWithCost(state: InflationState): MoveOption[] {
  const wallet = state.wallets[turnOf(state.fen)];
  return chessLegalMoves(state.fen).map((move) => {
    const cost = moveCost(state, move);
    return { move, cost, affordable: canAfford(wallet, cost) };
  });
}

/** Chess-legal AND affordable (wallet >= cost before the move; payouts can't help). */
export function legalMoves(state: InflationState): DetailedMove[] {
  if (state.resigned) return [];
  return chessMovesWithCost(state)
    .filter((m) => m.affordable)
    .map((m) => m.move);
}

function outcomeFrom(state: InflationState, options: MoveOption[]): Outcome | null {
  const toMove = turnOf(state.fen);
  if (state.resigned) return { winner: other(state.resigned), reason: 'resigned' };
  if (options.length === 0) {
    return inCheck(state.fen) ? { winner: other(toMove), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  }
  if (!options.some((m) => m.affordable)) {
    return { winner: other(toMove), reason: inCheck(state.fen) ? 'debtmate' : 'bankrupt' };
  }
  if ((state.positionCounts[positionKey(state.fen)] ?? 0) >= 3) return { winner: null, reason: 'repetition' };
  if (halfmoveClock(state.fen) >= 100) return { winner: null, reason: 'fifty' };
  if (isInsufficientMaterial(state.fen)) return { winner: null, reason: 'insufficient' };
  return null;
}

export function outcome(state: InflationState): Outcome | null {
  return outcomeFrom(state, chessMovesWithCost(state));
}

export function applyMove(state: InflationState, req: Move): { state: InflationState; events: GameEvent[] } {
  const options = chessMovesWithCost(state);
  if (outcomeFrom(state, options)) throw new Error('Game is over');
  const chosen = options.find((m) => sameMove(m.move, req));
  if (!chosen) throw new Error(`Illegal move ${req.from}${req.to}${req.promotion ?? ''}`);
  if (!chosen.affordable) throw new Error(`Unaffordable move ${chosen.move.uci}`);

  const { move, cost } = chosen;
  const color = move.color;
  const payout = movePayout(state, move);
  const w = state.wallets[color];
  // Deduct first, then pay out. (Affordability was already checked against the pre-move wallet.)
  const afterCost: Coins = w === INF ? INF : w - cost;
  const afterPayout: Coins = afterCost === INF ? INF : afterCost + payout;

  const events: GameEvent[] = [{ type: 'move', move }];
  if (w !== INF) events.push({ type: 'pay', color, amount: cost, balance: afterCost });
  if (payout > 0) events.push({ type: 'payout', color, amount: payout, square: move.captureSquare ?? move.to, balance: afterPayout });

  const n = color === 'b' ? state.n + 1 : state.n;
  if (n !== state.n) events.push({ type: 'inflation', n });
  if (givesCheck(move)) events.push({ type: 'check', color: other(color) });

  const key = positionKey(move.after);
  return {
    state: {
      ...state,
      fen: move.after,
      n,
      wallets: { ...state.wallets, [color]: afterPayout },
      positionCounts: { ...state.positionCounts, [key]: (state.positionCounts[key] ?? 0) + 1 },
      lastMove: move,
    },
    events,
  };
}

export function resign(state: InflationState, color: Color): InflationState {
  return { ...state, resigned: color };
}

/** Cheapest price among the piece types `color` still has, at multiplier step `n`. */
export function cheapestOwnPrice(fen: string, color: Color, n: number): number {
  let min = Infinity;
  for (const t of pieceTypesOf(fen, color)) min = Math.min(min, priceTenths(t, n));
  return min;
}
