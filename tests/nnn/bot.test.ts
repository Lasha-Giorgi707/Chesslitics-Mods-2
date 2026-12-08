import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/random';
import { MaiaService } from '../../src/engine/maia/MaiaService';
import { encodeBoard, moveIndex } from '../../src/engine/maia/encode';
import MOVES from '../../src/engine/maia/maia2-moves.json';
import { createNodeRunner } from '../../src/engine/maia/nodeRunner';
import { GOONTIN, candidateMoves, fallbackMove, pickGoontinMove, sampleTopK, walksIntoFumble, type NnnMaia } from '../../src/mods/nnn/bot';
import { legalMoves, makeMove, sqName, uciOf } from '../../src/mods/nnn/engine';
import { applyMove, initialState, nextPremove, toMaiaPosition, type NnnState } from '../../src/mods/nnn/rules';

const quiet = { log: () => {} };
const fen = (f: string) => initialState(f);
/** Channel `ch` at python-chess square `sq` of an encoded board. */
const ch = (t: Float32Array, c: number, sq: number) => t[c * 64 + sq];
const mirror = (u: string) => u[0] + (9 - Number(u[1])) + u[2] + (9 - Number(u[3])) + u.slice(4);
const play = (s: NnnState, uci: string) => applyMove(s, { from: uci.slice(0, 2), to: uci.slice(2, 4) }).state;

describe('Maia encoding of No Nut November positions', () => {
  it('Gigachad is a White rook; Black to move is mirrored', () => {
    const pos = toMaiaPosition(play(initialState(), 'e2e4').pos);
    expect(pos.pieces.find((p) => p.square === 'd1')).toEqual({ square: 'd1', color: 'w', type: 'r' });
    const t = encodeBoard(pos);
    // Black to move: Gigachad d1 → d8 in the mirrored frame, as an opponent (channel 6 + 3) rook.
    expect(ch(t, 9, 59)).toBe(1);
    // Black's queens a8..h8 become "our" queens on rank 1 (channel 4), Black's king e8 → e1 (channel 5).
    expect(ch(t, 4, 0)).toBe(1);
    expect(ch(t, 5, 4)).toBe(1);
  });
  it('Black pawns on rank 8 and rank 1 are encoded as ordinary pawns', () => {
    const t = encodeBoard(toMaiaPosition(fen('3pk3/8/8/8/8/8/8/2p1K2G b - - 0 1').pos));
    expect(ch(t, 0, 3)).toBe(1); // d8 pawn → "our" pawn on d1
    expect(ch(t, 0, 58)).toBe(1); // c1 pawn → "our" pawn on c8
    expect(ch(t, 9, 63)).toBe(1); // Gigachad h1 → opponent rook on h8
  });
  it('every legal move maps into Maia’s vocabulary and back, including promotions and rank-8 pawn moves', () => {
    const positions = [
      initialState(),
      play(initialState(), 'e2e4'),
      fen('3pk3/2B1B3/8/8/8/8/1p6/4K2G b - - 0 20'), // rank-8 pawn steps/captures, rank-2 promotions
      fen('qqq1kqqq/pppp1ppp/8/3G4/8/8/PPP1PPPP/RNB1KBNR b KQ - 0 5'),
      fen('4k3/1P6/8/8/8/8/8/3GK3 w - - 0 1'), // White promotion
    ];
    for (const s of positions) {
      const black = s.pos.turn === 'b';
      for (const m of legalMoves(s.pos)) {
        const u = uciOf(m);
        const i = moveIndex(u, black);
        expect(i, u).toBeGreaterThanOrEqual(0);
        expect(black ? mirror(MOVES[i]) : MOVES[i]).toBe(u);
      }
    }
  });
});

describe('Goontin with the real Maia-2 model', () => {
  let maia: MaiaService;
  beforeAll(async () => {
    maia = new MaiaService(await createNodeRunner(), quiet);
  });
  afterAll(() => maia.dispose());

  it('scores exactly the legal moves he considers (queen promotions only)', async () => {
    const s = fen('3pk3/2B1B3/8/8/8/8/1p6/4K2G b - - 0 20');
    const moves = candidateMoves(s.pos).map(uciOf);
    expect(moves).toContain('b2b1q');
    expect(moves).not.toContain('b2b1n');
    const pol = (await maia.policyFor(toMaiaPosition(s.pos), moves, 600, 1000))!;
    expect([...pol.keys()].sort()).toEqual([...moves].sort());
  });

  it('never plays an illegal move (200 positions from random games)', async () => {
    const rng = seededRng(5);
    let s = initialState();
    for (let i = 0; i < 200; i++) {
      const legal = legalMoves(s.pos);
      if (!legal.length) s = initialState();
      if (s.pos.turn === 'b' && legalMoves(s.pos).length) {
        const { move, how } = await pickGoontinMove(s, maia, rng);
        expect(how).not.toBe('fallback');
        expect(legalMoves(s.pos).map(uciOf)).toContain(uciOf(move));
        s = { ...s, pos: makeMove(s.pos, move).pos };
      } else if (legal.length) s = { ...s, pos: makeMove(s.pos, legal[Math.floor(rng() * legal.length)]).pos };
    }
  });

  it('answers 1.e4 with a sensible move', async () => {
    const s = play(initialState(), 'e2e4');
    const pol = (await maia.policyFor(toMaiaPosition(s.pos), candidateMoves(s.pos).map(uciOf), 600, 1000))!;
    const best = [...pol.entries()].sort((a, b) => b[1] - a[1])[0][0];
    expect(best).toMatch(/^[a-h][78][a-h][3-7]$/); // a pawn or queen move from his own side, nothing absurd
  });
});

describe('Goontin’s move choice', () => {
  const s = play(initialState(), 'e2e4');
  const moves = candidateMoves(s.pos);
  // Fake policy: logits 10, 9, 8, … in move order.
  const policy = new Map(moves.map((m, i) => [uciOf(m), 10 - i]));

  it('samples only from the top 10 legal moves, renormalised, at temperature 1.6', () => {
    const rng = seededRng(9);
    const counts = new Map<string, number>();
    for (let i = 0; i < 20000; i++) {
      const u = uciOf(sampleTopK(moves, policy, GOONTIN, rng));
      counts.set(u, (counts.get(u) ?? 0) + 1);
    }
    const top = moves.slice(0, 10).map(uciOf);
    expect([...counts.keys()].sort()).toEqual([...top].sort());
    const w = top.map((_, i) => Math.exp(-i / 1.6));
    const z = w.reduce((a, b) => a + b, 0);
    top.forEach((u, i) => expect(counts.get(u)! / 20000).toBeCloseTo(w[i] / z, 1));
  });

  it('takes a mate in 1 about 30% of the time (no blunders/hangs in this check)', async () => {
    // Black: Qh4# is available (fool's mate pattern). The fake policy puts the mate last.
    const m = fen('qqqqkqqq/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBGKBNR b KQ - 0 2');
    const cand = candidateMoves(m.pos);
    const mate = cand.find((x) => uciOf(x) === 'd8h4')!;
    expect(mate).toBeDefined();
    const fake: NnnMaia = { policyFor: async (_p, ms) => new Map(ms.map((u) => [u, u === 'd8h4' ? -50 : 0])) };
    const rng = seededRng(3);
    let mates = 0;
    const N = 2000;
    const cfg = { ...GOONTIN, hangQueenChance: 0, blunderChance: 0 };
    for (let i = 0; i < N; i++) if (uciOf((await pickGoontinMove(m, fake, rng, cfg)).move) === 'd8h4') mates++;
    expect(mates / N).toBeGreaterThan(0.26);
    expect(mates / N).toBeLessThan(0.34);
  });

  it('walks queens into Gigachad’s fumbles about 35% of the time when he can', async () => {
    // Gigachad on d4. Qa5-c5 lands next to d4's rook line: Gigachad to d5/c4… fumbles it. Qa5-a6 doesn't.
    const h = fen('4k3/8/8/q7/3G4/8/8/4K3 b - - 0 5');
    const cand = candidateMoves(h.pos);
    const hangs = cand.filter((x) => walksIntoFumble(h.pos, x)).map(uciOf);
    expect(hangs).toContain('a5c5');
    expect(hangs).not.toContain('a5a8');
    const fake: NnnMaia = { policyFor: async (_p, ms) => new Map(ms.map((u) => [u, hangs.includes(u) ? -50 : 0])) };
    const rng = seededRng(4);
    const cfg = { ...GOONTIN, blunderChance: 0 };
    let n = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) if ((await pickGoontinMove(h, fake, rng, cfg)).how === 'hang-queen') n++;
    expect(n / N).toBeGreaterThan(0.31);
    expect(n / N).toBeLessThan(0.39);
  });

  it('plays a random legal move about 40% of the time otherwise', async () => {
    const fake: NnnMaia = { policyFor: async (_p, ms) => new Map(ms.map((u) => [u, 0])) };
    const rng = seededRng(6);
    const cfg = { ...GOONTIN, hangQueenChance: 0 };
    let n = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) if ((await pickGoontinMove(s, fake, rng, cfg)).how === 'blunder') n++;
    expect(n / N).toBeGreaterThan(0.36);
    expect(n / N).toBeLessThan(0.44);
  });

  it('falls back to a 2-ply material search when Maia is missing, fails or throws', async () => {
    // White's Gigachad hangs on d5 (the a5 queen can take it): the fallback takes it.
    const hang = fen('1qq1kqqq/pppppppp/8/q2G4/8/8/PPPPPPPP/RNB1KBNR b KQ - 0 3');
    const broken: NnnMaia[] = [{ policyFor: async () => null }, { policyFor: async () => Promise.reject(new Error('boom')) }];
    const cfg = { ...GOONTIN, hangQueenChance: 0, blunderChance: 0 };
    for (const mm of [null, ...broken]) {
      const r = await pickGoontinMove(hang, mm, seededRng(1), cfg);
      expect(r.how).toBe('fallback');
      expect(sqName(r.move.to)).toBe('d5');
    }
    expect(legalMoves(hang.pos)).toContainEqual(fallbackMove(hang.pos, candidateMoves(hang.pos), seededRng(2)));
  });
});

describe('premoves', () => {
  it('a premoved Gigachad move fumbles like a normal move', () => {
    // White queued Gd1→d3 (after e4 d4 opened the way); Black has just put a queen on c4.
    let s = fen('qq1qkqqq/pppppppp/8/8/2q5/8/PPP1PPPP/RNBGKBNR w KQ - 0 3');
    const step = nextPremove(s, [{ from: 'd1', to: 'd3' }]);
    expect(step).toEqual({ play: { from: 'd1', to: 'd3' }, cancelled: false });
    const { state, events } = applyMove(s, step.play!);
    s = state;
    expect(events).toContainEqual({ type: 'fumble', square: 'c4', gigachad: 'd3' });
  });
  it('a premove that became illegal is cancelled, with the rest of the queue', () => {
    // Gigachad was captured on d3 by the bot's move: the queued Gigachad move can't play.
    const s = fen('qqqqkqqq/pppppppp/8/8/8/3q4/PPP1PPPP/RNB1KBNR w KQ - 0 3');
    expect(nextPremove(s, [{ from: 'd3', to: 'd5' }, { from: 'e2', to: 'e4' }])).toEqual({ play: null, cancelled: true });
  });
});
