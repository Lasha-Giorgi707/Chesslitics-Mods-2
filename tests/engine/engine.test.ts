import { afterAll, describe, expect, it } from 'vitest';
import { START_FEN } from '../../src/core/chess';
import { EngineService, EngineVersionError, type EngineTransport } from '../../src/engine/EngineService';
import { validateFen } from '../../src/engine/fenValidate';
import { nodeTransport } from '../../src/engine/nodeTransport';
import { mateToCp, parseInfo } from '../../src/engine/uci';
import { fallbackMove } from '../../src/mods/inflation/botBrain';
import { LEGACY_STOCKFISH_BRAINS, botById } from '../../src/mods/inflation/bots';
import { inflationMod } from '../../src/mods/inflation';
import { legalMoves } from '../../src/mods/inflation/rules';

const quiet = { log: () => {} };

describe('UCI parsing', () => {
  it('parses multipv cp lines', () => {
    expect(parseInfo('info depth 8 seldepth 17 multipv 2 score cp 13 nodes 13794 nps 599739 hashfull 3 time 23 pv d2d4 d7d5 c2c4')).toEqual({
      depth: 8,
      multipv: 2,
      score: 13,
      pv: ['d2d4', 'd7d5', 'c2c4'],
    });
  });
  it('converts mate scores to ±(100000 − plies)', () => {
    expect(mateToCp(1)).toBe(99999);
    expect(mateToCp(3)).toBe(99995);
    expect(mateToCp(-2)).toBe(-99996);
    expect(parseInfo('info depth 5 multipv 1 score mate 1 pv h5f7')?.score).toBe(99999);
  });
  it('ignores bound and pv-less lines', () => {
    expect(parseInfo('info depth 9 multipv 1 score cp 30 lowerbound nodes 1 pv e2e4')).toBeNull();
    expect(parseInfo('info string NNUE evaluation using nn.nnue')).toBeNull();
  });
});

describe('FEN validator', () => {
  it('accepts normal positions', () => {
    expect(validateFen(START_FEN).ok).toBe(true);
    expect(validateFen('rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3').ok).toBe(true);
  });
  it.each([
    ['two white kings', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBKKBNR w - - 0 1'],
    ['no black king', '8/8/8/8/8/8/8/4K3 w - - 0 1'],
    ['pawn on rank 8', 'P3k3/8/8/8/8/8/8/4K3 w - - 0 1'],
    ['pawn on rank 1', '4k3/8/8/8/8/8/8/p3K3 w - - 0 1'],
    ['side not to move in check', '4k2R/8/8/8/8/8/8/4K3 w - - 0 1'],
    ['castling right without rook', '4k3/8/8/8/8/8/8/4K3 w K - 0 1'],
    ['bad en passant square', '4k3/8/8/8/8/8/8/4K3 w - e6 0 1'],
    ['wrong field count', '4k3/8/8/8/8/8/8/4K3 w - -'],
    ['rank too long', '4k4/8/8/8/8/8/8/4K3 w - - 0 1'],
  ])('rejects: %s', (_name, fen) => {
    expect(validateFen(fen).ok).toBe(false);
  });
  it('the engine service refuses invalid FENs without sending them', async () => {
    const sent: string[] = [];
    const svc = new EngineService(() => {
      const t = nodeTransport();
      return { ...t, send: (c: string) => (sent.push(c), t.send(c)), onLine: t.onLine, terminate: t.terminate } satisfies EngineTransport;
    }, quiet);
    await svc.start();
    const r = await svc.search({ fen: '4k2R/8/8/8/8/8/8/4K3 w - - 0 1', multiPv: 1, depth: 3 });
    expect(r).toMatchObject({ ok: false, reason: 'invalid-fen' });
    expect(sent.some((c) => c.startsWith('position'))).toBe(false);
    svc.terminate();
  });
});

describe('EngineService with Stockfish 19', () => {
  const svc = new EngineService(nodeTransport, quiet);
  afterAll(() => svc.terminate());

  it('boots and reports Stockfish 19', async () => {
    const name = await svc.start();
    expect(name).toMatch(/^Stockfish 19/);
  });

  it('rejects an engine that is not Stockfish 19', async () => {
    const fake = (): EngineTransport => {
      let cb: (l: string) => void = () => {};
      return {
        send: (c) => c === 'uci' && setTimeout(() => (cb('id name Stockfish 17.1'), cb('uciok'))),
        onLine: (f) => (cb = f),
        terminate: () => {},
      };
    };
    await expect(new EngineService(fake, quiet).start()).rejects.toBeInstanceOf(EngineVersionError);
  });

  it('returns MultiPV lines sorted by rank', async () => {
    await svc.newGame();
    const r = await svc.search({ fen: START_FEN, depth: 8, multiPv: 4 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.lines.map((l) => l.multipv)).toEqual([1, 2, 3, 4]);
    expect(new Set(r.lines.map((l) => l.pv[0])).size).toBe(4);
    expect(r.lines[0].score).toBeGreaterThanOrEqual(r.lines[3].score);
  });

  it('restricts the search with searchmoves', async () => {
    const only = ['a2a3', 'h2h4', 'b1a3'];
    const r = await svc.search({ fen: START_FEN, depth: 8, multiPv: 3, searchMoves: only });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(only).toContain(r.bestmove);
    expect(r.lines.every((l) => only.includes(l.pv[0]))).toBe(true);
  });

  it('finds a mate in one with a mate score', async () => {
    const r = await svc.search({ fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', depth: 6, multiPv: 1 });
    expect(r).toMatchObject({ ok: true, bestmove: 'a1a8' });
    if (r.ok) expect(r.lines[0].score).toBe(99999);
  });
});

describe('watchdog', () => {
  it('recovers from a forced timeout and keeps working', async () => {
    const svc = new EngineService(nodeTransport, { ...quiet, timeoutMs: 300 });
    await svc.start();
    const t0 = Date.now();
    const slow = await svc.search({ fen: START_FEN, depth: 60, multiPv: 1 });
    expect(slow).toEqual({ ok: false, reason: 'timeout' });
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(svc.restarts).toBe(1);
    const fast = await svc.search({ fen: START_FEN, depth: 4, multiPv: 1 });
    expect(fast.ok).toBe(true);
    svc.terminate();
  });

  it('a hung engine never freezes the bot: it falls back to an affordable move', async () => {
    const hung = (): EngineTransport => {
      let cb: (l: string) => void = () => {};
      return {
        send: (c) => {
          if (c === 'uci') setTimeout(() => (cb('id name Stockfish 19 Lite WASM'), cb('uciok')));
          if (c === 'isready') setTimeout(() => cb('readyok'));
          // never answers "go"
        },
        onLine: (f) => (cb = f),
        terminate: () => {},
      };
    };
    const svc = new EngineService(hung, { ...quiet, timeoutMs: 200 });
    const state = inflationMod.initialState({ white: 15, black: 500 });
    const bot = { ...botById('earntin'), brain: LEGACY_STOCKFISH_BRAINS.earntin };
    const move = await inflationMod.chooseBotMove(state, { stockfish: svc }, bot);
    const affordable = legalMoves(state).map((m) => m.uci);
    expect(affordable).toContain(move.from + move.to);
    expect(fallbackMove(state, legalMoves(state)).piece).toBe('p'); // cheapest
  });
});
