import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { START_FEN, chessLegalMoves, positionKey } from '../../src/core/chess';
import { seededRng } from '../../src/core/random';
import { MaiaService, positionFromFen } from '../../src/engine/maia/MaiaService';
import { BOARD_SIZE, MOVE_VOCAB, encodeBoard, eloCategory, moveIndex, softmax } from '../../src/engine/maia/encode';
import { createNodeRunner } from '../../src/engine/maia/nodeRunner';
import { inflationMod } from '../../src/mods/inflation';
import { sampleFromPolicy } from '../../src/mods/inflation/botBrain';
import { botById } from '../../src/mods/inflation/bots';
import { legalMoves, moveCost } from '../../src/mods/inflation/rules';
import fixtures from './maia-fixtures.json';

const quiet = { log: () => {} };
/** Value of channel `ch` at python-chess square `sq` (a1 = 0 … h8 = 63; row = rank, column = file). */
const at = (t: Float32Array, ch: number, sq: number) => t[ch * 64 + sq];
const enc = (fen: string) => encodeBoard(positionFromFen(fen));

describe('Maia-2 encoding (port of maia2/utils.py board_to_tensor + inference.preprocessing)', () => {
  it('encodes White to move as-is: P N B R Q K = channels 0..5, Black = 6..11', () => {
    const t = enc(START_FEN);
    expect(t.length).toBe(BOARD_SIZE);
    expect(at(t, 5, 4)).toBe(1); // e1 white king
    expect(at(t, 0, 12)).toBe(1); // e2 white pawn
    expect(at(t, 11, 60)).toBe(1); // e8 black king
    expect([...Array(12).keys()].some((c) => at(t, c, 20))).toBe(false); // e3 empty
    expect(at(t, 12, 0)).toBe(1); // side to move = White everywhere
    for (const c of [13, 14, 15, 16]) expect(at(t, c, 37)).toBe(1); // all castling rights
  });
  it('mirrors the board (ranks flipped, colours swapped, castling swapped) when Black is to move', () => {
    const t = enc('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBN1 b Qkq - 0 1');
    expect(at(t, 5, 4)).toBe(1); // Black's king seen as "our" king on e1
    expect(at(t, 6, 36)).toBe(1); // White's e4 pawn → e5, opponent's pawn
    expect(at(t, 12, 9)).toBe(1); // still "White" (= side to move) to move
    expect([at(t, 13, 0), at(t, 14, 0), at(t, 15, 0), at(t, 16, 0)]).toEqual([1, 1, 0, 1]); // kq → KQ, Q → q
  });
  it('marks en passant only when the capture is legal, mirrored for Black', () => {
    expect(at(enc('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'), 17, 20)).toBe(0); // no black pawn can take
    const t = enc('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3');
    expect(at(t, 17, 44)).toBe(1); // e3 mirrored → e6
  });
  it('indexes moves in the side-to-move frame, including castling and promotions', () => {
    expect(moveIndex('e2e4', false)).toBe(moveIndex('e7e5', true));
    expect(moveIndex('e1g1', false)).toBe(moveIndex('e8g8', true));
    expect(moveIndex('a7a8q', false)).toBe(moveIndex('a2a1q', true));
    expect(moveIndex('a7a8q', false)).toBeGreaterThanOrEqual(MOVE_VOCAB - 176); // promotions come last
    expect(moveIndex('a1h8', false)).toBeGreaterThanOrEqual(0);
    expect(moveIndex('a1b4', false)).toBe(-1); // not a queen or knight move
  });
  it('maps ratings to Maia-2 categories', () => {
    expect([600, 1099, 1100, 1350, 1999, 2000, 2400].map(eloCategory)).toEqual([0, 0, 1, 3, 9, 10, 10]);
  });
  it('every legal move of many random positions is in the vocabulary', () => {
    const rng = seededRng(11);
    let fen = START_FEN;
    for (let i = 0; i < 400; i++) {
      const moves = chessLegalMoves(fen);
      if (!moves.length) fen = START_FEN;
      else {
        const black = fen.split(' ')[1] === 'b';
        for (const m of moves) expect(moveIndex(m.uci, black), m.uci).toBeGreaterThanOrEqual(0);
        fen = moves[Math.floor(rng() * moves.length)].after;
      }
    }
  });
});

describe('Maia-2 model (ONNX) matches the Python reference', () => {
  let maia: MaiaService;
  beforeAll(async () => {
    maia = new MaiaService(await createNodeRunner(), quiet);
  });
  afterAll(() => maia.dispose());

  // Fixtures: the official Python preprocessing (maia2/inference.py) feeding the same shipped ONNX file
  // (scripts/maia2/). Agreement here proves the TypeScript encoding and move mapping are identical.
  it.each(fixtures.map((f, i) => [i, f] as const))('reference position %i', async (_i, f) => {
    const policy = (await maia.policy(f.fen, f.elo, f.elo))!;
    expect(policy).not.toBeNull();
    expect(policy.size).toBe(chessLegalMoves(f.fen).length);
    const ucis = [...policy.keys()];
    const probs = softmax([...policy.values()]);
    const ref = (f.top as [string, number][]).filter(([, p]) => p > 0);
    for (const [uci, p] of ref) expect(Math.abs(probs[ucis.indexOf(uci)] - p)).toBeLessThan(0.01);
    if (ref.length < 2 || ref[0][1] - ref[1][1] > 0.02) expect(ucis[probs.indexOf(Math.max(...probs))]).toBe(ref[0][0]);
  });

  it('plays more like a stronger player at a higher rating (blunders less often)', async () => {
    // White can capture an undefended queen. Strong players almost always do.
    const fen = 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const p = async (elo: number) => {
      const pol = (await maia.policy(fen, elo, elo))!;
      const ucis = [...pol.keys()];
      return softmax([...pol.values()])[ucis.indexOf('f3h4')];
    };
    expect(await p(2400)).toBeGreaterThan(await p(600));
  });

  it('matches the official code in the opening, which Maia-2 never trained on (it skips the first 10 plies)', async () => {
    // Official maia2.inference_each (fp32 PyTorch) at 600: g1f3 0.409, f2f4 0.116, g2g3 0.112. The shipped
    // compressed model shifts probabilities a little (int8), so only check it's clearly the favourite.
    const pol = (await maia.policy(START_FEN, 600, 600))!;
    const probs = softmax([...pol.values()]);
    const p = (u: string) => probs[[...pol.keys()].indexOf(u)];
    expect(Math.abs(p('g1f3') - 0.409)).toBeLessThan(0.1);
    expect(p('g1f3')).toBe(Math.max(...probs));
  });

  it('refuses invalid FENs', async () => {
    expect(await maia.policy('4k2R/8/8/8/8/8/8/4K3 w - - 0 1', 1500, 1500)).toBeNull();
  });

  it('refuses moves outside its vocabulary instead of guessing', async () => {
    expect(await maia.policyFor(positionFromFen(START_FEN), ['a1b4'], 1500, 1500)).toBeNull();
  });

  it('a Maia bot only ever plays affordable moves', async () => {
    // White can afford only pawn moves (1.0) — not knights, bishops, queen or king.
    const state = inflationMod.initialState({ white: 15, black: 500 });
    const rng = seededRng(3);
    for (let i = 0; i < 30; i++) {
      const m = await inflationMod.chooseBotMove(state, { maia }, botById('king-inflatin'), { rng });
      const chosen = legalMoves(state).find((x) => x.from === m.from && x.to === m.to)!;
      expect(chosen).toBeDefined();
      expect(moveCost(state, chosen)).toBeLessThanOrEqual(15);
    }
  });
});

describe('top-move bots (King Inflatin)', () => {
  it('never go back to a position they already had when another move exists', async () => {
    const state = inflationMod.initialState({ white: 5000, black: 5000 });
    const moves = chessLegalMoves(state.fen);
    const nf3 = moves.find((m) => m.uci === 'g1f3')!;
    // Maia's favourite is Nf3, but the position after Nf3 was already seen once.
    const maia = { policy: async () => new Map(moves.map((m) => [m.uci, m === nf3 ? 5 : m.uci === 'e2e4' ? 4 : 0])) };
    const seen = { ...state, positionCounts: { ...state.positionCounts, [positionKey(nf3.after)]: 1 } };
    const bot = botById('king-inflatin');
    expect((await inflationMod.chooseBotMove(state, { maia }, bot, {})).to).toBe('f3');
    expect((await inflationMod.chooseBotMove(seen, { maia }, bot, {})).to).toBe('e4');
  });
});

describe('sampling from Maia probabilities', () => {
  const moves = chessLegalMoves(START_FEN).slice(0, 3);
  const policy = new Map([
    [moves[0].uci, Math.log(0.7)],
    [moves[1].uci, Math.log(0.25)],
    [moves[2].uci, Math.log(0.05)],
  ]);
  it('temperature 0 always plays the top move', () => {
    const rng = seededRng(1);
    for (let i = 0; i < 20; i++) expect(sampleFromPolicy(moves, policy, { temperature: 0, topP: 1 }, rng)).toBe(moves[0]);
  });
  it('temperature 1 follows the probabilities', () => {
    const rng = seededRng(2);
    const n = [0, 0, 0];
    for (let i = 0; i < 10000; i++) n[moves.indexOf(sampleFromPolicy(moves, policy, { temperature: 1, topP: 1 }, rng))]++;
    expect(n[0] / 10000).toBeCloseTo(0.7, 1);
    expect(n[1] / 10000).toBeCloseTo(0.25, 1);
    expect(n[2] / 10000).toBeCloseTo(0.05, 1);
  });
  it('top-p drops the unlikely tail', () => {
    const rng = seededRng(4);
    for (let i = 0; i < 2000; i++) expect(sampleFromPolicy(moves, policy, { temperature: 1, topP: 0.9 }, rng)).not.toBe(moves[2]);
  });
});
