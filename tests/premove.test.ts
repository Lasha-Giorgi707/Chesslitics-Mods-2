import { describe, expect, it } from 'vitest';
import { START_FEN, boardPieces } from '../src/core/chess';
import { applyPremoves, premovePromotes, premoveRecaptures, premoveTargets, type Premove } from '../src/ui/premove';

const start = boardPieces(START_FEN);
const sorted = (xs: string[]) => [...xs].sort();

describe('premove targets (empty-board geometry, minus own pieces)', () => {
  it('pawns: one or two steps from the start rank, and both diagonals', () => {
    expect(sorted(premoveTargets(start, 'e2', 'w'))).toEqual(['d3', 'e3', 'e4', 'f3']);
    expect(sorted(premoveTargets(start, 'e7', 'b'))).toEqual(['d6', 'e5', 'e6', 'f6']);
    expect(sorted(premoveTargets(start, 'a2', 'w'))).toEqual(['a3', 'a4', 'b3']);
  });
  it('sliders ignore enemy pieces in the way (they may be gone by then) but not their own landing squares', () => {
    const bishop = premoveTargets(start, 'c1', 'w');
    expect(bishop).toContain('h6'); // rays pass over every piece: by then the way may be clear
    expect(bishop).not.toContain('d2'); // own piece
    expect(premoveTargets(start, 'a1', 'w')).toContain('a8'); // enemy rook: a possible capture
  });
  it('knights and kings, including castling squares from the home square', () => {
    expect(sorted(premoveTargets(start, 'g1', 'w'))).toEqual(['f3', 'h3']);
    const k = boardPieces('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(sorted(premoveTargets(k, 'e1', 'w'))).toEqual(['c1', 'd1', 'd2', 'e2', 'f1', 'f2', 'g1']);
  });
  it('only the player’s own pieces can be premoved', () => {
    expect(premoveTargets(start, 'e7', 'w')).toEqual([]);
    expect(premoveTargets(start, 'e4', 'w')).toEqual([]);
  });
});

describe('the board shown with queued premoves', () => {
  it('moves pieces, overwrites captures, and chains', () => {
    const q: Premove[] = [
      { from: 'e2', to: 'e4', piece: 'p' },
      { from: 'g1', to: 'f3', piece: 'n' },
      { from: 'f3', to: 'e5', piece: 'n' },
    ];
    const shown = applyPremoves(start, q);
    const at = (sq: string) => shown.find((p) => p.square === sq);
    expect(at('e2')).toBeUndefined();
    expect(at('e4')).toMatchObject({ color: 'w', type: 'p' });
    expect(at('g1')).toBeUndefined();
    expect(at('e5')).toMatchObject({ color: 'w', type: 'n' });
    expect(shown).toHaveLength(32);
    expect(applyPremoves(start, [{ from: 'd1', to: 'd7', piece: 'q' }])).toHaveLength(31); // a capture
  });
  it('castling also moves the rook; promotion changes the piece', () => {
    const k = boardPieces('4k3/P7/8/8/8/8/8/R3K2R w KQ - 0 1');
    const shown = applyPremoves(k, [
      { from: 'e1', to: 'g1', piece: 'k' },
      { from: 'a7', to: 'a8', promotion: 'n', piece: 'p' },
    ]);
    const at = (sq: string) => shown.find((p) => p.square === sq);
    expect(at('g1')?.type).toBe('k');
    expect(at('f1')?.type).toBe('r');
    expect(at('h1')).toBeUndefined();
    expect(at('a8')?.type).toBe('n');
    expect(premovePromotes('p', 'a8', 'w')).toBe(true);
    expect(premovePromotes('p', 'a1', 'w')).toBe(false);
    expect(premovePromotes('p', 'h1', 'b')).toBe(true);
  });
});

describe('recapture premoves onto your own pieces', () => {
  it('a knight can queue a recapture on its own pawn (the opponent may take it first)', () => {
    const pos = boardPieces('rnbqkbnr/pppp1ppp/8/4p3/3P4/5N2/PPP1PPPP/RNBQKB1R b KQkq - 1 2');
    expect(premoveRecaptures(pos, 'f3', 'w')).toContain('d4');
  });
  it('pawns recapture diagonally only; never onto the own king; not castling squares', () => {
    expect(premoveRecaptures(start, 'e2', 'w')).toEqual([]); // nothing of ours on d3 / f3
    const p = boardPieces('4k3/8/8/8/8/3PP3/4P3/R3K2R w KQ - 0 1');
    expect(premoveRecaptures(p, 'e2', 'w')).toEqual(['d3']); // e3 is a step forward: no capture
    expect(premoveRecaptures(p, 'a1', 'w')).not.toContain('e1'); // own king
    expect(premoveRecaptures(p, 'e1', 'w')).not.toContain('h1'); // never castling onto the rook
    // queen: the first own piece on each line (c1, c2, d2, e2), not ones behind them (b1, a1), never e1 (king)
    expect(sorted(premoveRecaptures(start, 'd1', 'w'))).toEqual(['c1', 'c2', 'd2', 'e2']);
  });
  it('recaptures are separate from the normal targets (which skip own pieces)', () => {
    expect(premoveTargets(start, 'g1', 'w')).not.toContain('e2');
    expect(premoveRecaptures(start, 'g1', 'w')).toEqual(['e2']);
  });
});
