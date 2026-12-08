import { describe, expect, it } from 'vitest';
import { uciToMove } from '../src/core/chess';
import { randomColor, seededRng } from '../src/core/random';
import type { PieceType } from '../src/core/types';
import {
  INF,
  PRICE_ORDER,
  applyMove,
  formatCoins,
  initialState,
  legalMoves,
  outcome,
  priceTenths,
  type InflationState,
} from '../src/mods/inflation/rules';

const BASE: Record<PieceType, bigint> = { p: 1n, k: 2n, n: 3n, b: 3n, r: 5n, q: 9n };
/** Exact rational price in tenths, rounded half up (independent of floating point). */
function exactPrice(t: PieceType, n: number): number {
  const num = BASE[t] * 10n * 11n ** BigInt(n);
  const den = 10n ** BigInt(n);
  return Number((2n * num + den) / (2n * den));
}

const play = (s: InflationState, uci: string) => applyMove(s, uciToMove(uci));

describe('prices', () => {
  it('matches the exact price table for n = 0..30', () => {
    for (let n = 0; n <= 30; n++) for (const t of PRICE_ORDER) expect(priceTenths(t, n), `${t} n=${n}`).toBe(exactPrice(t, n));
  });
  it('spot values', () => {
    expect(PRICE_ORDER.map((t) => priceTenths(t, 0))).toEqual([10, 20, 30, 30, 50, 90]);
    expect(PRICE_ORDER.map((t) => priceTenths(t, 1))).toEqual([11, 22, 33, 33, 55, 99]);
    expect(priceTenths('r', 2)).toBe(61); // 60.5 rounds up
    expect(priceTenths('q', 10)).toBe(233); // 9 * 2.5937 = 23.34
  });
  it('formats with exactly one decimal', () => {
    expect(formatCoins(500)).toBe('50.0');
    expect(formatCoins(124)).toBe('12.4');
    expect(formatCoins(7)).toBe('0.7');
    expect(formatCoins(0)).toBe('0.0');
    expect(formatCoins(INF)).toBe('∞');
  });
});

describe('inflation multiplier', () => {
  it('increments only after Black completes a move', () => {
    let s = initialState({ white: 500, black: 500 });
    expect(s.n).toBe(0);
    let r = play(s, 'e2e4');
    expect(r.state.n).toBe(0);
    expect(r.events.some((e) => e.type === 'inflation')).toBe(false);
    expect(r.state.wallets.w).toBe(490);
    r = play(r.state, 'e7e5');
    expect(r.state.n).toBe(1);
    expect(r.events).toContainEqual({ type: 'inflation', n: 1 });
    expect(r.state.wallets.b).toBe(490); // Black's 1st move still at x1.00
    r = play(r.state, 'g1f3');
    expect(r.state.wallets.w).toBe(490 - 33); // move 2 at x1.10
    expect(r.state.n).toBe(1);
  });
});

describe('move costs', () => {
  it('castling costs the king price; the rook is free', () => {
    const s = initialState({ white: 500, black: 500, fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 4', n: 3 });
    const r = play(s, 'e1g1');
    expect(r.state.wallets.w).toBe(500 - priceTenths('k', 3));
    expect(r.state.fen.startsWith('r3k2r/8/8/8/8/8/8/R4RK1')).toBe(true);
  });
  it('promotion costs a pawn; the new piece is then priced as its new type', () => {
    let s = initialState({ white: 500, black: 500, fen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' });
    let r = play(s, 'a7a8q');
    expect(r.state.wallets.w).toBe(500 - priceTenths('p', 0));
    r = play(r.state, 'h8h7');
    s = r.state; // n = 1
    r = play(s, 'a8b8');
    expect(r.state.wallets.w).toBe(s.wallets.w as number - priceTenths('q', 1));
  });
  it('capturing a promoted piece pays its current type price', () => {
    const s = initialState({ white: 500, black: 500, fen: 'Q6k/8/8/8/8/8/7K/r7 b - - 0 5', n: 4 });
    const r = play(s, 'a1a8');
    expect(r.state.wallets.b).toBe(500 - priceTenths('r', 4) + priceTenths('q', 4));
  });
  it('en passant costs a pawn and pays a pawn', () => {
    const s = initialState({ white: 100, black: 100, fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', n: 1 });
    const r = play(s, 'e5d6');
    const p = priceTenths('p', 1);
    expect(r.events).toContainEqual({ type: 'pay', color: 'w', amount: p, balance: 100 - p });
    expect(r.events).toContainEqual({ type: 'payout', color: 'w', amount: p, square: 'd5', balance: 100 });
    expect(r.state.wallets.w).toBe(100);
    expect(r.state.fen.split(' ')[0]).toBe('4k3/8/3P4/8/8/8/8/4K3');
  });
  it('a capture payout cannot make an unaffordable move legal', () => {
    // White knight could take the queen (payout 9.0) but costs 3.0; wallet is 2.9.
    const s = initialState({ white: 29, black: 500, fen: '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1' });
    const legal = legalMoves(s).map((m) => m.uci);
    expect(legal).not.toContain('e3d5');
    expect(legal.length).toBeGreaterThan(0); // king moves (2.0) are affordable
    expect(() => play(s, 'e3d5')).toThrow(/Unaffordable/);
  });
  it('deducts the cost before adding the payout', () => {
    const s = initialState({ white: 30, black: 500, fen: '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1' });
    const r = play(s, 'e3d5');
    const kinds = r.events.map((e) => e.type);
    expect(kinds.indexOf('pay')).toBeLessThan(kinds.indexOf('payout'));
    expect(r.state.wallets.w).toBe(0 + 90);
  });
});

describe('game end', () => {
  it('bankrupt when no legal move is affordable', () => {
    const s = initialState({ white: 9, black: 500, fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' });
    expect(legalMoves(s)).toEqual([]);
    expect(outcome(s)).toEqual({ winner: 'b', reason: 'bankrupt' });
  });
  it('"debt mate" when bankrupt while in check', () => {
    const s = initialState({ white: 15, black: 500, fen: '4k3/8/8/8/8/8/3P4/r3K3 w - - 0 1' });
    // King moves would cost 2.0, wallet 1.5. In check, has chess-legal moves, can't afford any.
    expect(outcome(s)).toEqual({ winner: 'b', reason: 'debtmate' });
  });
  it('checkmate is checked before bankruptcy', () => {
    const s = initialState({ white: 0, black: 0, fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1' });
    expect(outcome(s)).toEqual({ winner: 'w', reason: 'checkmate' });
  });
  it('stalemate is checked before bankruptcy', () => {
    const s = initialState({ white: 0, black: 0, fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1' });
    expect(outcome(s)).toEqual({ winner: null, reason: 'stalemate' });
  });
  it('an infinite wallet never bankrupts and shows ∞', () => {
    let s = initialState({ white: 0, black: INF, fen: '4k3/8/8/8/8/8/8/4K3 b - - 0 1', n: 200 });
    s = { ...s, fen: 'q3k3/8/8/8/8/8/8/4K2R b - - 0 1' };
    expect(outcome(s)).toBeNull();
    const r = play(s, 'a8a1');
    expect(r.state.wallets.b).toBe(INF);
    expect(formatCoins(r.state.wallets.b)).toBe('∞');
    expect(r.events.some((e) => e.type === 'pay')).toBe(false);
  });
  it('resignation', () => {
    const s = { ...initialState({ white: 500, black: 500 }), resigned: 'w' as const };
    expect(outcome(s)).toEqual({ winner: 'b', reason: 'resigned' });
  });
});

describe('standard draws still end the game', () => {
  it('threefold repetition', () => {
    let s = initialState({ white: INF, black: INF });
    for (const m of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']) {
      s = play(s, m).state;
      expect(outcome(s)).toBeNull();
    }
    s = play(s, 'f6g8').state;
    expect(outcome(s)).toEqual({ winner: null, reason: 'repetition' });
  });
  it('50-move rule', () => {
    let s = initialState({ white: INF, black: INF, fen: '4k3/8/8/8/8/8/8/R3K3 w - - 99 80', n: 79 });
    expect(outcome(s)).toBeNull();
    s = play(s, 'a1a2').state;
    expect(outcome(s)).toEqual({ winner: null, reason: 'fifty' });
  });
  it('insufficient material', () => {
    let s = initialState({ white: 500, black: 500, fen: '4k3/8/8/8/8/8/8/3qK3 w - - 0 1' });
    s = play(s, 'e1d1').state;
    expect(outcome(s)).toEqual({ winner: null, reason: 'insufficient' });
  });
  it('wallets do not matter for draws', () => {
    // Black to move with K vs K and plenty of money → draw by insufficient material.
    const s = initialState({ white: 0, black: 500, fen: '4k3/8/8/8/8/8/8/4K3 b - - 0 1' });
    expect(outcome(s)).toEqual({ winner: null, reason: 'insufficient' });
  });
});

describe('random colour', () => {
  it('maps the rng to a colour', () => {
    expect(randomColor(() => 0.1)).toBe('w');
    expect(randomColor(() => 0.9)).toBe('b');
  });
  it('is roughly 50/50', () => {
    const rng = seededRng(42);
    let w = 0;
    for (let i = 0; i < 10000; i++) if (randomColor(rng) === 'w') w++;
    expect(w).toBeGreaterThan(4700);
    expect(w).toBeLessThan(5300);
  });
});
