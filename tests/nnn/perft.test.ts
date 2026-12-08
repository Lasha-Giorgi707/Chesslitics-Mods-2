// The custom No Nut November engine must play normal chess exactly like chess.js.
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { legalMoves, makeMove, parseFen, perft, toFen, uciOf } from '../../src/mods/nnn/engine';

// Standard perft positions (chessprogramming.org) with their published node counts.
const POSITIONS: { name: string; fen: string; counts: number[] }[] = [
  { name: 'start', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', counts: [20, 400, 8902, 197281] },
  { name: 'kiwipete', fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', counts: [48, 2039, 97862] },
  { name: 'position 3', fen: '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', counts: [14, 191, 2812, 43238, 674624] },
  { name: 'position 4', fen: 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', counts: [6, 264, 9467, 422333] },
  { name: 'position 4 mirrored', fen: 'r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1', counts: [6, 264, 9467, 422333] },
  { name: 'position 5', fen: 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', counts: [44, 1486, 62379] },
  { name: 'position 6', fen: 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', counts: [46, 2079, 89890] },
];

describe('perft: custom engine = published numbers', () => {
  for (const p of POSITIONS)
    it(p.name, () => {
      const pos = parseFen(p.fen);
      p.counts.forEach((n, i) => expect(perft(pos, i + 1), `depth ${i + 1}`).toBe(n));
    }, 60_000);
});

describe('perft: custom engine = chess.js, move by move', () => {
  for (const p of POSITIONS)
    it(p.name, () => {
      // Same legal moves (by UCI) at the root and after every reply, and the same FEN after each move.
      const pos = parseFen(p.fen);
      const cj = new Chess(p.fen);
      const ours = legalMoves(pos).map(uciOf).sort();
      expect(ours).toEqual(cj.moves({ verbose: true }).map((m) => m.lan).sort());
      for (const m of legalMoves(pos)) {
        const next = makeMove(pos, m).pos;
        const c2 = new Chess(p.fen);
        c2.move(uciOf(m));
        expect(toFen(next), uciOf(m)).toBe(c2.fen());
        expect(legalMoves(next).map(uciOf).sort(), uciOf(m)).toEqual(c2.moves({ verbose: true }).map((x) => x.lan).sort());
      }
    }, 60_000);

  it('random games: same moves and FEN as chess.js at every step', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let g = 0; g < 60; g++) {
      const cj = new Chess();
      let pos = parseFen(cj.fen());
      for (let ply = 0; ply < 200 && !cj.isGameOver(); ply++) {
        const ours = legalMoves(pos);
        expect(ours.map(uciOf).sort()).toEqual(cj.moves({ verbose: true }).map((m) => m.lan).sort());
        const m = ours[Math.floor(rnd() * ours.length)];
        pos = makeMove(pos, m).pos;
        cj.move(uciOf(m));
        expect(toFen(pos)).toBe(cj.fen());
      }
    }
  }, 60_000);
});
