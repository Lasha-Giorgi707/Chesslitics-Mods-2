import { describe, expect, it } from 'vitest';
import { START_FEN, uciToMove } from '../src/core/chess';
import { seededRng } from '../src/core/random';
import type { Color, EngineLike, SearchRequest } from '../src/core/types';
import { validateFen } from '../src/engine/fenValidate';
import { chooseVerityMove, findHint, STOCKFISH_BOT } from '../src/mods/verity/bot';
import {
  applyMove,
  calendarDay,
  hintDue,
  initialState,
  kingCaptures,
  legalMoves,
  monsterStep,
  monsterTarget,
  outcome,
  pickMeal,
  playMove,
  removePiece,
  resolveVerity,
  type VerityEvent,
  type VerityMode,
  type VerityState,
} from '../src/mods/verity/rules';

/** A state with a custom position. `player` is the human's colour; Stockfish has the other one. */
function at(fen: string, o: { mode?: VerityMode; player?: Color; verity?: string; mutated?: boolean } = {}): VerityState {
  const mode = o.mode ?? 'helps';
  const s = initialState({ mode, playerColor: o.player ?? 'w' });
  return { ...s, fen, verity: o.verity ?? s.verity, mutated: o.mutated ?? mode === 'hungry', positionCounts: {} };
}
const play = (s: VerityState, uci: string) => applyMove(s, uciToMove(uci));
const ucis = (s: VerityState) => legalMoves(s).map((m) => m.uci);
const eats = (events: VerityEvent[]) => events.filter((e) => e.type === 'verity-eat');

/** Engine stub: records every request and plays the first allowed move. */
function stubEngine(onSearch?: (r: SearchRequest) => void): EngineLike & { calls: SearchRequest[] } {
  const calls: SearchRequest[] = [];
  return {
    calls,
    async search(r) {
      calls.push(r);
      onSearch?.(r);
      return { ok: true, bestmove: r.searchMoves?.[0] ?? '0000', lines: [] };
    },
  };
}

describe('days', () => {
  it('1 day = 5 full moves', () => {
    const fen = (n: number) => START_FEN.replace(/ 1$/, ` ${n}`);
    expect([1, 5, 6, 10, 11, 15, 16].map((n) => calendarDay(fen(n)))).toEqual([
      { day: 1, moveInDay: 1, moveNumber: 1 },
      { day: 1, moveInDay: 5, moveNumber: 5 },
      { day: 2, moveInDay: 1, moveNumber: 6 },
      { day: 2, moveInDay: 5, moveNumber: 10 },
      { day: 3, moveInDay: 1, moveNumber: 11 },
      { day: 3, moveInDay: 5, moveNumber: 15 },
      { day: 4, moveInDay: 1, moveNumber: 16 },
    ]);
  });

  it('the day ends right after Black’s 5th/10th/15th move, not before', () => {
    // Black (Stockfish) has a pawn on d5 in the zone the whole time.
    const base = 'rnbqkbnr/ppp1pppp/8/3p4/8/8/PPPPPPPP/RNBQKBNR';
    for (const n of [4, 5, 6, 9, 10, 11, 14, 15]) {
      const white = play(at(`${base} w KQkq - 0 ${n}`), 'g1f3');
      expect(eats(white.events), `after White's move ${n}`).toEqual([]);
      const black = play(white.state, 'g8f6');
      expect(eats(black.events).length, `after Black's move ${n}`).toBe(n % 5 === 0 ? 1 : 0);
    }
  });
});

describe('friendly meals', () => {
  // Stockfish plays Black. Verity on h4.
  it('eats Stockfish’s lowest-value piece in c3–f6, never the king', () => {
    expect(pickMeal('4k3/8/2q5/3n4/4P3/8/8/4K3 w - - 0 1', 'b', 'h4')).toBe('d5'); // N3 beats Q9, white pawn ignored
    expect(pickMeal('8/8/8/3k4/8/8/8/4K3 w - - 0 1', 'b', 'h4')).toBeNull(); // only the king
    expect(pickMeal('8/8/8/8/8/8/8/k3K3 w - - 0 1', 'b', 'h4')).toBeNull(); // empty zone
    expect(pickMeal('4k3/8/8/8/8/8/1p6/4K3 w - - 0 1', 'b', 'h4')).toBeNull(); // b2 is outside the zone
    expect(pickMeal('4k3/8/8/8/8/2P5/8/4K3 w - - 0 1', 'w', 'h4')).toBe('c3'); // Stockfish as White
  });
  it('ties: closest to Verity, then lowest square index', () => {
    expect(pickMeal('4k3/8/8/5p2/8/2p5/8/4K3 w - - 0 1', 'b', 'h4')).toBe('f5'); // 2 steps vs 5
    expect(pickMeal('4k3/8/8/8/8/5n1b/8/4K3 w - - 0 1', 'b', 'h4')).toBe('f3'); // knight, bishop h3 is off-zone
    expect(pickMeal('4k3/8/5n2/8/8/5b2/8/4K3 w - - 0 1', 'b', 'h4')).toBe('f3'); // both 2 steps, f3 (21) < f6 (45)
  });
  it('the piece vanishes, Verity stays on h4, and an empty zone means a hungry toast', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 5';
    const r = play(at(fen), 'g8f6');
    expect(eats(r.events)).toEqual([{ type: 'verity-eat', square: 'd5', color: 'b', piece: 'p', cause: 'meal' }]);
    expect(r.state.verity).toBe('h4');
    expect(r.state.fen.split(' ')[0]).toBe('rnbqkb1r/ppp1pppp/5n2/8/8/5N2/PPPPPPPP/RNBQKB1R');
    const hungry = play(at('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 5'), 'b8a6'); // a6 is outside the zone
    expect(hungry.events).toContainEqual({ type: 'verity-hungry' });
  });
  it('Mode B has no meals', () => {
    const r = play(at('rnbqkbnr/ppp1pppp/8/3p4/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 5', { mode: 'hungry', player: 'b' }), 'g8f6');
    expect(r.events.some((e) => e.type === 'verity-eat' && e.cause === 'meal')).toBe(false);
  });
});

describe('hints', () => {
  it('only on the player’s 2nd, 5th, 8th, 11th and 14th moves', () => {
    for (const player of ['w', 'b'] as const) {
      const due: number[] = [];
      for (let n = 1; n <= 20; n++) {
        const fen = `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ${player} KQkq - 0 ${n}`;
        if (hintDue(at(fen, { player, mutated: n > 15 }))) due.push(n);
      }
      expect(due, player).toEqual([2, 5, 8, 11, 14]);
    }
  });
  it('never on Stockfish’s turn, never in Mode B', () => {
    expect(hintDue(at('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 2', { player: 'w' }))).toBe(false);
    expect(hintDue(at('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 2', { mode: 'hungry' }))).toBe(false);
  });
  it('asks the engine for the player’s move, excluding Verity’s square', async () => {
    const engine = stubEngine();
    // White rook on h1 could go to h4 (Verity) — not allowed.
    const s = at('4k3/8/8/8/8/8/8/4K2R w - - 0 2');
    const hint = await findHint(s, engine);
    expect(engine.calls).toHaveLength(1);
    expect(engine.calls[0].searchMoves).not.toContain('h1h4');
    expect(engine.calls[0].searchMoves).toContain('h1h3');
    expect(hint).toEqual(uciToMove(engine.calls[0].searchMoves![0]));
  });
});

describe('mutation', () => {
  const fen = (n: number) => `rnbqkbnr/ppp1pppp/8/3p4/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 ${n}`;
  it('happens exactly after move 15, after the meal', () => {
    for (const n of [5, 10, 14]) expect(play(at(fen(n)), 'g8f6').state.mutated, `move ${n}`).toBe(false);
    const r = play(at(fen(15)), 'g8f6');
    expect(r.state.mutated).toBe(true);
    const kinds = r.events.map((e) => e.type);
    expect(kinds.indexOf('verity-eat')).toBeLessThan(kinds.indexOf('verity-mutate'));
    expect(r.state.verity).toBe('h4'); // the first monster step comes after Stockfish's next move
  });
  it('Mode B starts mutated', () => {
    expect(initialState({ mode: 'hungry', playerColor: 'w' }).mutated).toBe(true);
    expect(initialState({ mode: 'helps', playerColor: 'w' }).mutated).toBe(false);
  });
});

describe('monster targeting and steps', () => {
  it('targets the closest piece of either colour', () => {
    expect(monsterTarget('4k3/8/8/8/1Q6/8/6p1/4K3 w - - 0 1', 'h4')).toBe('g2'); // 2 steps beats 6
  });
  it('ties: lowest value, then lowest square index', () => {
    expect(monsterTarget('4k3/8/6q1/8/8/8/6p1/4K3 w - - 0 1', 'h4')).toBe('g2'); // both 2 steps: pawn beats queen
    expect(monsterTarget('4k3/8/6n1/8/8/8/6b1/4K3 w - - 0 1', 'h4')).toBe('g2'); // N = B, g2 (14) < g6 (46)
    expect(monsterTarget('8/8/8/8/6K1/6P1/8/k7 w - - 0 1', 'h4')).toBe('g3'); // both 1 step: pawn beats king
    expect(monsterTarget('8/8/8/8/7K/8/8/k6Q w - - 0 1', 'h5')).toBe('h4'); // a closer king beats a farther queen
  });
  it('steps onto an adjacent target and eats it', () => {
    expect(monsterStep('4k3/8/8/8/8/6p1/8/4K3 w - - 0 1', 'h4')).toEqual({ from: 'h4', to: 'g3', target: 'g3', eats: true });
  });
  it('otherwise takes the step that most reduces the distance', () => {
    // Target: king e1 (3 steps). Only g3 gets to 2 steps.
    expect(monsterStep('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'h4')).toEqual({ from: 'h4', to: 'g3', target: 'e1', eats: false });
  });
  it('prefers the step closest to the straight line', () => {
    // Target d4 (only white king besides black king far away). From h4: g3, g4, g5 all reach 3 steps; g4 is on the line.
    expect(monsterStep('k7/8/8/8/3K4/8/8/8 w - - 0 1', 'h4')?.to).toBe('g4');
    // Target d6 from h4: g5 is the diagonal step.
    expect(monsterStep('k7/8/3K4/8/8/8/8/8 w - - 0 1', 'h4')?.to).toBe('g5');
  });
  // Note: "prefer empty squares" can never decide a step. A piece next to Verity is 1 step away, so it
  // is always the target itself and gets eaten. The rule is implemented anyway.
  it('several adjacent pieces: lowest value, then lowest square index', () => {
    expect(monsterStep('k7/8/8/8/8/8/6PP/6P1 w - - 0 1', 'h1')).toMatchObject({ to: 'g1', eats: true }); // g1 (6) < g2 (14) < h2 (15)
    expect(monsterStep('k7/8/8/8/8/8/6QP/6R1 w - - 0 1', 'h1')).toMatchObject({ to: 'h2', eats: true }); // the pawn
  });
});

describe('Verity acts only after Stockfish’s moves', () => {
  it('Mode B, player White: no step after the player’s move, one step after Stockfish’s', () => {
    let s = initialState({ mode: 'hungry', playerColor: 'w' });
    const r1 = play(s, 'e2e4');
    expect(r1.state.verity).toBe('h4');
    expect(r1.events.some((e) => e.type === 'verity-step')).toBe(false);
    const r2 = play(r1.state, 'e7e5');
    expect(r2.events.filter((e) => e.type === 'verity-step')).toHaveLength(1);
    expect(r2.state.verity).not.toBe('h4');
    s = initialState({ mode: 'hungry', playerColor: 'b' });
    const w = play(s, 'e2e4');
    expect(w.events.filter((e) => e.type === 'verity-step')).toHaveLength(1);
    const b = play(w.state, 'e7e5');
    expect(b.events.some((e) => e.type === 'verity-step')).toBe(false);
  });
  it('friendly Verity never moves', () => {
    let s = initialState({ mode: 'helps', playerColor: 'w' });
    for (const u of ['e2e4', 'e7e5', 'g1f3', 'b8c6']) s = play(s, u).state;
    expect(s.verity).toBe('h4');
  });
  it('playMove leaves the turn pending until Verity resolves', () => {
    const p = playMove(initialState({ mode: 'hungry', playerColor: 'b' }), uciToMove('e2e4'));
    expect(p.state.pending).toBe(true);
    expect(legalMoves(p.state)).toEqual([]);
    expect(outcome(p.state)).toBeNull();
    const r = resolveVerity(p.state);
    expect(r.state.pending).toBe(false);
    expect(r.events[0].type).toBe('verity-step');
  });
});

describe('eating kings', () => {
  it('eating a king ends the game: "Eaten by Verity"', () => {
    // Stockfish (Black) moves; the white king on g3 is Verity's closest piece.
    const s = at('k7/8/8/8/8/6K1/8/r7 b - - 0 30', { mode: 'hungry', player: 'w' });
    const r = play(s, 'a1a2');
    expect(r.events).toContainEqual({ type: 'verity-eat', square: 'g3', color: 'w', piece: 'k', cause: 'step' });
    expect(outcome(r.state)).toEqual({ winner: 'b', reason: 'eaten' });
    expect(legalMoves(r.state)).toEqual([]);
  });
  it('a Stockfish king that walks onto monster Verity is eaten', () => {
    const s = at('8/8/8/8/6k1/8/P7/K7 b - - 0 30', { mode: 'hungry', player: 'w' });
    expect(ucis(s)).toContain('g4h4');
    const r = play(s, 'g4h4');
    expect(outcome(r.state)).toEqual({ winner: 'w', reason: 'eaten' });
  });
});

describe('Verity’s square', () => {
  it('friendly: neither side may land on it', () => {
    expect(ucis(at('4k3/8/8/8/8/8/8/4K2R w - - 0 1'))).not.toContain('h1h4');
    expect(ucis(at('4k2r/8/8/8/8/8/8/4K3 b - - 0 1'))).not.toContain('h8h4');
  });
  it('monster: the player still may not, Stockfish may — and its piece is eaten', () => {
    expect(ucis(at('4k3/8/8/8/8/8/8/4K2R w - - 0 1', { mode: 'hungry' }))).not.toContain('h1h4');
    const s = at('4k2r/8/8/8/8/8/8/K7 b - - 0 1', { mode: 'hungry', player: 'w' });
    expect(ucis(s)).toContain('h8h4');
    const r = play(s, 'h8h4');
    expect(r.events).toContainEqual({ type: 'verity-eat', square: 'h4', color: 'b', piece: 'r', cause: 'landed' });
    expect(r.state.fen.split(' ')[0]).not.toContain('r');
    expect(r.events.filter((e) => e.type === 'verity-step')).toHaveLength(1); // he still takes his step
  });
  it('excludes castling when the rook would land on friendly Verity', () => {
    const s = at('4k3/8/8/8/8/8/8/4K2R w K - 0 1', { verity: 'f1' });
    expect(ucis(s)).not.toContain('e1g1');
    expect(ucis(at('4k3/8/8/8/8/8/8/4K2R w K - 0 1'))).toContain('e1g1');
  });
  it('sliding pieces pass through him for both sides', () => {
    const w = at('4k3/8/8/8/R7/8/8/4K3 w - - 0 1', { verity: 'd4' });
    expect(ucis(w)).toEqual(expect.arrayContaining(['a4c4', 'a4e4', 'a4h4']));
    expect(ucis(w)).not.toContain('a4d4');
    const b = at('4k3/8/8/8/8/8/8/b3K3 b - - 0 1', { verity: 'c3' });
    expect(ucis(b)).toContain('a1e5');
    expect(ucis(b)).not.toContain('a1c3');
  });
});

describe('king capture', () => {
  it('generates captures of an attacked enemy king for the side to move', () => {
    const caps = kingCaptures('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
    expect(caps.map((m) => m.uci)).toEqual(['e1e8']);
    // Even with a pinned attacker / own king in check, the capture ends the game first.
    expect(kingCaptures('4k3/8/8/8/8/8/4R3/r3K3 w - - 0 1').map((m) => m.uci)).toEqual(['e2e8']);
  });
  it('the player may capture it and win: "King captured"', () => {
    const s = at('4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');
    const r = play(s, 'e1e8');
    expect(outcome(r.state)).toEqual({ winner: 'w', reason: 'king-captured' });
  });
  it('after a meal exposes Stockfish’s king, the player can take it', () => {
    // Black pawn d5 blocks the white bishop b3 from the black king g8. The day-1 meal eats d5.
    const s = at('6k1/7p/8/3p4/8/1B6/8/4K3 b - - 0 5', { player: 'w' });
    const r = play(s, 'h7h6');
    expect(r.events).toContainEqual({ type: 'verity-eat', square: 'd5', color: 'b', piece: 'p', cause: 'meal' });
    expect(ucis(r.state)).toContain('b3g8');
    expect(outcome(play(r.state, 'b3g8').state)).toEqual({ winner: 'w', reason: 'king-captured' });
  });
  it('the bot captures the player’s king without calling the engine', async () => {
    const engine = stubEngine(() => {
      throw new Error('engine must not be called');
    });
    // White king e8 is attacked by the black rook e1, and it's Black's (Stockfish's) turn.
    const s = at('4K3/8/8/8/8/8/8/4r1k1 b - - 0 1', { player: 'w' });
    const m = await chooseVerityMove(s, { stockfish: engine }, STOCKFISH_BOT);
    expect(m).toEqual({ from: 'e1', to: 'e8' });
    expect(engine.calls).toHaveLength(0);
  });
});

describe('FEN cleanup after Verity eats', () => {
  it('clears castling rights for an eaten rook or king', () => {
    expect(removePiece('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'h1')).toBe('r3k2r/8/8/8/8/8/8/R3K3 w Qkq - 0 1');
    expect(removePiece('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'a8')).toBe('4k2r/8/8/8/8/8/8/R3K2R w KQk - 0 1');
    expect(removePiece('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1', 'e1')).toBe('r3k2r/8/8/8/8/8/8/R6R b kq - 0 1');
    expect(removePiece('r3k2r/8/8/8/8/8/8/R3K2R w K - 0 1', 'a1')).toBe('r3k2r/8/8/8/8/8/8/4K2R w K - 0 1');
  });
  it('clears en passant if the double-stepped pawn is eaten', () => {
    expect(removePiece('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'd5')).toBe('4k3/8/8/4P3/8/8/8/4K3 w - - 0 2');
    expect(removePiece('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'e5')).toBe('4k3/8/8/3p4/8/8/8/4K3 w - d6 0 2');
    expect(removePiece('4k3/8/8/8/3Pp3/8/8/4K3 b - d3 0 2', 'd4')).toBe('4k3/8/8/8/4p3/8/8/4K3 b - - 0 2');
  });
  it('a monster step that eats a rook clears its castling right in the live game', () => {
    // Verity on g2: the white rook h1 is his closest piece (the white king e1 is 2 steps away).
    const s = at('4k3/8/8/8/8/8/8/4K2R b K - 0 20', { mode: 'hungry', player: 'w', verity: 'g2' });
    const r = play(s, 'e8d8');
    expect(r.events).toContainEqual({ type: 'verity-eat', square: 'h1', color: 'w', piece: 'r', cause: 'step' });
    expect(r.state.fen.split(' ')[2]).toBe('-');
    expect(validateFen(r.state.fen).ok).toBe(true);
  });
});

describe('the engine only ever sees valid positions', () => {
  it('random games in both modes, with a validating fake Stockfish', async () => {
    const rng = seededRng(42);
    let searches = 0;
    const engine = stubEngine((r) => {
      searches++;
      const v = validateFen(r.fen);
      if (!v.ok) throw new Error(`engine got an invalid FEN (${v.error}): ${r.fen}`);
    });
    const ends: Record<string, number> = {};
    for (let g = 0; g < 120; g++) {
      const mode: VerityMode = g % 2 ? 'hungry' : 'helps';
      const player: Color = g % 4 < 2 ? 'w' : 'b';
      let s = initialState({ mode, playerColor: player });
      for (let ply = 0; ply < 600 && !outcome(s); ply++) {
        if (s.fen.split(' ')[1] === player) {
          await findHint(s, engine);
          const moves = legalMoves(s);
          const m = moves[Math.floor(rng() * moves.length)];
          s = applyMove(s, m).state;
        } else {
          s = applyMove(s, await chooseVerityMove(s, { stockfish: engine }, STOCKFISH_BOT)).state;
        }
      }
      const o = outcome(s);
      expect(o, `game ${g} ended`).not.toBeNull();
      ends[o!.reason] = (ends[o!.reason] ?? 0) + 1;
    }
    expect(searches).toBeGreaterThan(100);
    expect(Object.keys(ends).length).toBeGreaterThan(1);
  });
});
