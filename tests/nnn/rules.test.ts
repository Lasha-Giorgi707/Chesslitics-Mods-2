import { describe, expect, it } from 'vitest';
import { fumbleTarget, isAttacked, legalMoves as genMoves, parseFen, sqIndex, sqName, uciOf, zoneRadius } from '../../src/mods/nnn/engine';
import { applyMove, calendarPage, initialState, legalMoves, nextPremove, outcome, piecesOf, positionKey, START_FEN, type NnnState } from '../../src/mods/nnn/rules';

const ucis = (s: NnnState) => legalMoves(s).map(uciOf).sort();
const from = (s: NnnState, sq: string) => legalMoves(s).filter((m) => sqName(m.from) === sq).map((m) => sqName(m.to)).sort();
const play = (s: NnnState, uci: string) => applyMove(s, { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: (uci[4] as 'q') || undefined });
const at = (s: NnnState, sq: string) => s.pos.board[sqIndex(sq)];
const fen = (f: string) => initialState(f);

describe('setup', () => {
  it('White is normal with Gigachad on d1; Black has king e8, pawns and 7 queens', () => {
    const s = initialState();
    expect(START_FEN.split(' ')[0]).toBe('qqqqkqqq/pppppppp/8/8/8/8/PPPPPPPP/RNBGKBNR');
    expect(at(s, 'd1')).toEqual({ c: 'w', t: 'g' });
    for (const sq of ['a8', 'b8', 'c8', 'd8', 'f8', 'g8', 'h8']) expect(at(s, sq)).toEqual({ c: 'b', t: 'q' });
    expect(at(s, 'e8')).toEqual({ c: 'b', t: 'k' });
    expect(s.pos.turn).toBe('w');
    expect(s.pos.castling).toBe('KQ'); // Black has no rooks, so no castling
    expect(legalMoves(s)).toHaveLength(20);
  });
});

describe('Gigachad moves exactly like a rook', () => {
  it('slides along ranks and files, never diagonally', () => {
    expect(from(fen('4k3/8/8/8/3G4/8/8/4K3 w - - 0 1'), 'd4')).toEqual(
      ['a4', 'b4', 'c4', 'd1', 'd2', 'd3', 'd5', 'd6', 'd7', 'd8', 'e4', 'f4', 'g4', 'h4'].sort(),
    );
  });
  it('captures the first enemy piece on a line and stops there', () => {
    const t = from(fen('4k3/3n4/8/8/3G4/8/8/4K3 w - - 0 1'), 'd4');
    expect(t).toContain('d7');
    expect(t).not.toContain('d8');
  });
  it('gives check like a rook', () => {
    const { events } = play(fen('4k3/8/8/8/8/8/8/G3K3 w - - 0 1'), 'a1a8');
    expect(events).toContainEqual({ type: 'check', color: 'b' });
  });
  it('can block a check', () => {
    // Queen on e4 checks the king on e1 along the e-file; Gigachad a2 can block on e2.
    const s = fen('k7/8/8/8/4q3/8/G7/4K3 w - - 0 1');
    expect(from(s, 'a2')).toContain('e2');
    expect(from(s, 'a2')).not.toContain('b2');
  });
  it('can be pinned', () => {
    // Queen e7 pins Gigachad e2 to the king on e1: he may move along the file only.
    expect(from(fen('k7/4q3/8/8/8/8/4G3/4K3 w - - 0 1'), 'e2')).toEqual(['e3', 'e4', 'e5', 'e6', 'e7']);
  });
  it('a White pawn promotes to a normal queen (never a Gigachad)', () => {
    const s = fen('k7/4P3/8/8/8/8/8/4K3 w - - 0 1');
    expect(legalMoves(s).filter((m) => m.promotion).map((m) => m.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
    expect(at(play(s, 'e7e8q').state, 'e8')).toEqual({ c: 'w', t: 'q' });
  });
});

describe('fumbles', () => {
  it('Gigachad landing next to a Black queen turns it into a Black pawn on the same square', () => {
    const { state, events } = play(fen('4k3/8/8/8/8/8/2q5/G3K3 w - - 0 1'), 'a1b1');
    expect(at(state, 'c2')).toEqual({ c: 'b', t: 'p' });
    expect(events).toContainEqual({ type: 'fumble', square: 'c2', gigachad: 'b1' });
  });
  it('happens on Gigachad capturing too (the captured queen is gone, the next closest is fumbled)', () => {
    const { state, events } = play(fen('4k3/8/1q6/q7/8/8/8/G3K3 w - - 0 1'), 'a1a5');
    expect(at(state, 'a5')).toEqual({ c: 'w', t: 'g' });
    expect(at(state, 'b6')).toEqual({ c: 'b', t: 'p' });
    expect(events.filter((e) => e.type === 'fumble')).toHaveLength(1);
  });
  it('only on Gigachad’s own move: a Black queen moving next to him stays a queen', () => {
    const { state, events } = play(fen('4k3/8/8/8/8/8/5q2/G6K b - - 0 1'), 'f2b2');
    expect(at(state, 'b2')).toEqual({ c: 'b', t: 'q' });
    expect(events.some((e) => e.type === 'fumble')).toBe(false);
  });
  it('no other White piece fumbles', () => {
    const { state } = play(fen('4k3/8/8/8/8/8/2q5/R3K3 w - - 0 1'), 'a1b1');
    expect(at(state, 'c2')).toEqual({ c: 'b', t: 'q' });
  });
  it('fumbles only ONE queen per landing', () => {
    const { state } = play(fen('4k3/8/8/8/8/8/qqq5/G3K3 w - - 0 1'), 'a1b1');
    expect(at(state, 'b2')).toEqual({ c: 'b', t: 'p' }); // straight line beats the diagonals
    const queens = state.pos.board.filter((p) => p?.c === 'b' && p.t === 'q');
    expect(queens).toHaveLength(2);
  });
  it('a Black queen gained by promotion can be fumbled', () => {
    let s = fen('k7/8/8/8/8/8/1p6/3GK3 b - - 0 1');
    s = play(s, 'b2b1q').state;
    expect(at(s, 'b1')).toEqual({ c: 'b', t: 'q' });
    s = play(s, 'd1c1').state;
    expect(at(s, 'b1')).toEqual({ c: 'b', t: 'p' }); // now a frozen pawn on rank 1
  });
});

describe('closest queen only, with each tie-break', () => {
  const E5 = sqIndex('e5');
  const board = (queens: string[]) => {
    const b = parseFen('8/8/8/8/8/8/8/8 w - - 0 1').board;
    for (const q of queens) b[sqIndex(q)] = { c: 'b', t: 'q' };
    return b;
  };
  const pick = (queens: string[], radius: number) => {
    const t = fumbleTarget(board(queens), E5, 'w', radius);
    return t === null ? null : sqName(t);
  };
  it('1. smallest king-step distance wins', () => expect(pick(['c7', 'f6'], 2)).toBe('f6'));
  it('2. straight line before diagonal (smaller Manhattan distance)', () => {
    expect(pick(['d6', 'f5'], 1)).toBe('f5');
    expect(pick(['c5', 'c6', 'c7'], 2)).toBe('c5'); // (2,0) before (2,1) before (2,2)
    expect(pick(['c6', 'c7'], 2)).toBe('c6');
  });
  it('3. lowest square index (a1 = 0 … h8 = 63)', () => {
    expect(pick(['f5', 'd5'], 1)).toBe('d5');
    expect(pick(['e6', 'e4', 'f5', 'd5'], 1)).toBe('e4');
    expect(pick(['f6', 'd4'], 1)).toBe('d4');
  });
  it('queens outside the zone are ignored', () => {
    expect(pick(['c7'], 1)).toBeNull();
    expect(pick(['a1'], 2)).toBeNull();
  });
});

describe('zone radius: 1 square before December 1st, 2 squares from White’s 16th move', () => {
  it('radius by full move', () => {
    expect(zoneRadius(15)).toBe(1);
    expect(zoneRadius(16)).toBe(2);
    expect(zoneRadius(40)).toBe(2);
  });
  it('a queen two squares away is safe on move 15 and fumbled on move 16', () => {
    const base = '4k3/8/8/8/8/3q4/8/G3K3 w - - 0 ';
    expect(at(play(fen(base + '15'), 'a1b1').state, 'd3')).toEqual({ c: 'b', t: 'q' });
    expect(at(play(fen(base + '16'), 'a1b1').state, 'd3')).toEqual({ c: 'b', t: 'p' });
  });
  it('the calendar turns to December (event) after Black’s 15th move', () => {
    const { events } = play(fen('4k3/8/8/8/8/8/8/G3K3 b - - 0 15'), 'e8d8');
    expect(events).toContainEqual({ type: 'december' });
    expect(play(fen('4k3/8/8/8/8/8/8/G3K3 b - - 0 14'), 'e8d8').events).not.toContainEqual({ type: 'december' });
  });
});

describe('fumbled pawns', () => {
  it('rank 8: one square down only, captures diagonally down', () => {
    const s = fen('3pk3/2B1B3/8/8/8/8/8/4K3 b - - 0 1');
    expect(from(s, 'd8')).toEqual(['c7', 'd7', 'e7']);
    const blocked = fen('3pk3/3N4/8/8/8/8/8/4K3 b - - 0 1');
    expect(from(blocked, 'd8')).toEqual([]);
  });
  it('rank 8: no double step even with two empty squares', () => {
    expect(from(fen('3pk3/8/8/8/8/8/8/4K3 b - - 0 1'), 'd8')).toEqual(['d7']);
  });
  it('rank 7: a fumbled queen becomes a normal pawn with its double step', () => {
    let s = fen('4k3/3q4/8/8/8/8/8/G3K3 w - - 0 1');
    s = play(s, 'a1a7').state; // lands next to d7? no: a7 is 3 files away
    expect(at(s, 'd7')).toEqual({ c: 'b', t: 'q' });
    s = fen('4k3/3q4/8/8/8/8/8/2G1K3 w - - 0 1');
    s = play(s, 'c1c7').state; // c7 is next to d7
    expect(at(s, 'd7')).toEqual({ c: 'b', t: 'p' });
    expect(from(s, 'd7')).toEqual(['d5', 'd6']);
  });
  it('rank 1: frozen, attacks nothing, and can be captured', () => {
    const s = fen('4k3/8/8/8/8/8/8/R1p1K3 b - - 0 1');
    expect(from(s, 'c1')).toEqual([]);
    expect(isAttacked(s.pos.board, sqIndex('b2'), 'b')).toBe(false);
    expect(isAttacked(s.pos.board, sqIndex('d2'), 'b')).toBe(false);
    const w = fen('4k3/8/8/8/8/8/8/R1p1K3 w - - 0 1');
    expect(from(w, 'a1')).toContain('c1');
    expect(at(play(w, 'a1c1').state, 'c1')).toEqual({ c: 'w', t: 'r' });
  });
  it('Black pawns reaching rank 1 by moving promote normally', () => {
    expect(genMoves(parseFen('4k3/8/8/8/8/8/1p6/4K3 b - - 0 1')).filter((m) => m.promotion)).toHaveLength(4);
  });
});

describe('Gigachad captured: the game goes on', () => {
  it('no game end, White keeps playing without him', () => {
    const s2 = play(fen('4k3/8/8/8/8/8/3q4/3G2K1 b - - 0 1'), 'd2d1');
    expect(s2.state.pos.board.some((p) => p?.t === 'g')).toBe(false);
    expect(outcome(s2.state)).toBeNull();
    expect(legalMoves(s2.state).length).toBeGreaterThan(0);
  });
});

describe('user rulings', () => {
  it('legality is judged after the fumble: fumbling the checking queen gets you out of check', () => {
    // Queen e4 checks e1. Gigachad a3→d3 doesn't block, but lands next to e4 and fumbles it.
    const s = fen('k7/8/8/8/4q3/G7/8/4K3 w - - 0 1');
    expect(from(s, 'a3')).toContain('d3');
    expect(from(s, 'a3')).not.toContain('c3');
  });
  it('a fumble can break a pin (zone radius 2 in December only)', () => {
    // Queen e5 pins Gigachad c3 to the king on a1. c3→c5 lands 2 squares from e5.
    expect(from(fen('7k/8/8/4q3/8/2G5/8/K7 w - - 0 15'), 'c3')).not.toContain('c5');
    expect(from(fen('7k/8/8/4q3/8/2G5/8/K7 w - - 0 16'), 'c3')).toContain('c5');
  });
  it('a frozen rank-1 pawn counts as no material', () => {
    expect(outcome(fen('4k3/8/8/8/8/8/8/2p1K3 w - - 0 1'))).toEqual({ winner: null, reason: 'insufficient' });
    expect(outcome(fen('4k3/8/8/8/8/8/2p5/4K3 w - - 0 1'))).toBeNull(); // a normal pawn does count
  });
  it('a fumble resets the 50-move counter', () => {
    const s = fen('4k3/8/8/8/8/8/2q5/G3K3 w - - 40 30');
    expect(play(s, 'a1b1').state.pos.halfmove).toBe(0);
    expect(play(s, 'e1f1').state.pos.halfmove).toBe(41);
  });
  it('the same position before and after December 1st counts as different', () => {
    const nov = fen('4k3/8/8/8/8/8/8/G3K3 w - - 0 15');
    const dec = fen('4k3/8/8/8/8/8/8/G3K3 w - - 0 16');
    expect(positionKey(nov.pos)).not.toBe(positionKey(dec.pos));
    expect(positionKey(dec.pos)).toBe(positionKey(fen('4k3/8/8/8/8/8/8/G3K3 w - - 0 30').pos));
  });
  it('threefold repetition still ends the game', () => {
    let s = fen('4k3/8/8/8/8/8/8/G3K3 w - - 0 20');
    for (const u of ['a1a2', 'e8d8', 'a2a1', 'd8e8', 'a1a2', 'e8d8', 'a2a1', 'd8e8']) s = play(s, u).state;
    expect(outcome(s)).toEqual({ winner: null, reason: 'repetition' });
  });
});

describe('calendar: 1 full move = 2 days', () => {
  it('move 1 = Nov 1, move 2 = Nov 3, move 15 = Nov 29, move 16 = Dec 1', () => {
    expect(calendarPage(1)).toMatchObject({ month: 'NOVEMBER', day: 1, december: false, movesUntilDecember: 15 });
    expect(calendarPage(2)).toMatchObject({ month: 'NOVEMBER', day: 3 });
    expect(calendarPage(15)).toMatchObject({ month: 'NOVEMBER', day: 29, movesUntilDecember: 1 });
    expect(calendarPage(16)).toMatchObject({ month: 'DECEMBER', day: 1, december: true, movesUntilDecember: 0 });
    expect(calendarPage(17)).toMatchObject({ month: 'DECEMBER', day: 3 });
  });
});

describe('game end', () => {
  it('checkmate', () => {
    const s = fen('k7/8/1K6/8/8/8/8/7G w - - 0 1');
    const { state } = play(s, 'h1h8');
    expect(outcome(state)).toEqual({ winner: 'w', reason: 'checkmate' });
  });
  it('stalemate', () => {
    expect(outcome(fen('k1K5/7G/8/8/8/8/8/8 b - - 0 1'))).toEqual({ winner: null, reason: 'stalemate' });
  });
  it('50-move rule', () => {
    expect(outcome(fen('4k3/8/8/8/8/8/8/G3K3 w - - 100 80'))).toEqual({ winner: null, reason: 'fifty' });
  });
  it('ucis helper sanity', () => expect(ucis(initialState())).toContain('e2e4'));
});

describe('recapture premoves (queued onto your own piece)', () => {
  // White: knight f3, pawn d4. Black's bishop on b6 can take d4. White premoved Nf3xd4 onto its own pawn.
  const base = 'rn1qk1nr/ppp2ppp/1b6/4p3/3P4/5N2/PPP2PPP/RNB1KB1R b KQkq - 0 6';
  const queue = [{ from: 'f3', to: 'd4' }];

  it('fires as a capture when the opponent took there', () => {
    const after = applyMove(initialState(base), { from: 'b6', to: 'd4' }).state;
    expect(nextPremove(after, queue)).toEqual({ play: queue[0], cancelled: false });
    const { state } = applyMove(after, queue[0]);
    expect(piecesOf(state.pos).find((p) => p.square === 'd4')).toMatchObject({ color: 'w', type: 'n' });
  });

  it('is cancelled when the opponent played elsewhere (your piece is still there)', () => {
    const after = applyMove(initialState(base), { from: 'b8', to: 'c6' }).state;
    expect(nextPremove(after, queue)).toEqual({ play: null, cancelled: true });
  });
});
