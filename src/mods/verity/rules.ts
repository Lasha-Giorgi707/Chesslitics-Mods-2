// "Chess, but Verity helps me": the referee. Pure functions over plain data.
//
// Verity lives only on our board, never in the FEN, so Stockfish can't see him. He is not a chess
// piece: he never blocks lines, and nothing may land on his square while he's friendly (the player
// can never land on him). Once he's a monster, a Stockfish piece that lands on him is eaten.
//
// A turn is two steps so the UI can show them one after the other:
//   playMove()      the chess move. The state is then `pending` until Verity has acted.
//   resolveVerity() Verity's reaction (meal, mutation, monster step). Afterwards it's the next turn.
// applyMove() does both at once (tests, simulation). Game end is judged at the start of a turn,
// i.e. after Verity has acted: if he eats the mating piece, it isn't mate.
import { Chess } from 'chess.js';
import {
  START_FEN,
  chessLegalMoves,
  fullmoveNumber,
  givesCheck,
  halfmoveClock,
  inCheck,
  isInsufficientMaterial,
  other,
  positionKey,
  sameMove,
  turnOf,
} from '../../core/chess';
import type { Color, DetailedMove, Move, Outcome, PieceType, Square } from '../../core/types';

export type VerityMode = 'helps' | 'hungry';

export const VERITY_START: Square = 'h4';
export const MOVES_PER_DAY = 5;
/** Mode A: friendly on days 1–3, mutates right after the day-3 meal (end of move 15). */
export const MUTATION_MOVE = 15;
/** Mode A: the player's moves that get a hint arrow. */
export const HINT_MOVES = [2, 5, 8, 11, 14];
/** Piece values for Verity's choices. Kings are last. */
export const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export interface VerityState {
  fen: string;
  mode: VerityMode;
  /** Stockfish's colour. Verity steps only after its moves, and friendly meals are its pieces. */
  stockfish: Color;
  verity: Square;
  mutated: boolean;
  /** The chess move has been played but Verity hasn't reacted yet. Nobody may move. */
  pending: boolean;
  /** Repetition counts. The key includes Verity's square and phase. */
  positionCounts: Record<string, number>;
  lastMove: DetailedMove | null;
  resigned: Color | null;
  /** Set when a king is eaten by Verity or captured. */
  ended: Outcome | null;
}

export interface VerityInit {
  mode: VerityMode;
  playerColor: Color;
}

export type EatCause = 'meal' | 'landed' | 'step';

export type VerityEvent =
  | { type: 'move'; move: DetailedMove }
  | { type: 'check'; color: Color }
  | { type: 'verity-step'; from: Square; to: Square }
  | { type: 'verity-eat'; square: Square; color: Color; piece: PieceType; cause: EatCause }
  | { type: 'verity-hungry' }
  | { type: 'verity-mutate' };

// ------------------------------------------------------------------------------------- squares

const fileOf = (sq: Square) => sq.charCodeAt(0) - 97;
const rankOf = (sq: Square) => Number(sq[1]) - 1;
const squareAt = (file: number, rank: number): Square => String.fromCharCode(97 + file) + (rank + 1);

/** a1 = 0, b1 = 1, … h8 = 63. Used for the "lowest square index" tie-breaks. */
export const squareIndex = (sq: Square): number => fileOf(sq) + 8 * rankOf(sq);

/** Distance in king steps (Chebyshev). */
export const kingSteps = (a: Square, b: Square): number => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

const euclid2 = (a: Square, b: Square): number => (fileOf(a) - fileOf(b)) ** 2 + (rankOf(a) - rankOf(b)) ** 2;

/** The friendly meal zone c3–f6 (16 squares). */
export const inCentre = (sq: Square): boolean => fileOf(sq) >= 2 && fileOf(sq) <= 5 && rankOf(sq) >= 2 && rankOf(sq) <= 5;

export interface Piece {
  square: Square;
  color: Color;
  type: PieceType;
}

/** Pieces read straight from the FEN placement field (works with a king missing, too). */
export function piecesOf(fen: string): Piece[] {
  const out: Piece[] = [];
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, i) => {
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else {
        out.push({ square: squareAt(file, 7 - i), color: ch === ch.toUpperCase() ? 'w' : 'b', type: ch.toLowerCase() as PieceType });
        file++;
      }
    }
  });
  return out;
}

export const pieceAt = (fen: string, sq: Square): Piece | undefined => piecesOf(fen).find((p) => p.square === sq);

const CASTLE_CORNER: Record<string, string> = { a1: 'Q', h1: 'K', a8: 'q', h8: 'k' };

/**
 * Removes the piece on `sq` and keeps the FEN valid for Stockfish: castling rights go with an eaten
 * king or rook, and the en passant square goes if the pawn that just double-stepped was eaten.
 */
export function removePiece(fen: string, sq: Square): string {
  const f = fen.split(' ');
  const rows = f[0].split('/');
  const r = 7 - rankOf(sq);
  const cells = [...rows[r]].flatMap((ch) => (/\d/.test(ch) ? Array<string>(Number(ch)).fill('1') : [ch]));
  const ch = cells[fileOf(sq)];
  if (ch === '1') return fen;
  cells[fileOf(sq)] = '1';
  rows[r] = cells.join('').replace(/1+/g, (m) => String(m.length));
  f[0] = rows.join('/');

  const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
  const type = ch.toLowerCase();
  let castling = f[2] === '-' ? '' : f[2];
  if (type === 'k') castling = castling.replace(color === 'w' ? /[KQ]/g : /[kq]/g, '');
  if (type === 'r' && CASTLE_CORNER[sq]) {
    const right = CASTLE_CORNER[sq];
    if ((right === right.toUpperCase()) === (color === 'w')) castling = castling.replace(right, '');
  }
  f[2] = castling || '-';

  if (f[3] !== '-' && sq === f[3][0] + (f[3][1] === '3' ? '4' : '5')) f[3] = '-';
  return f.join(' ');
}

// ------------------------------------------------------------------------------- Verity's brain

const byValueThen = (a: Piece, b: Piece, ref: Square) =>
  VALUE[a.type] - VALUE[b.type] || kingSteps(a.square, ref) - kingSteps(b.square, ref) || squareIndex(a.square) - squareIndex(b.square);

/** Friendly meal: Stockfish's lowest-value piece in c3–f6 (never the king). Ties: closest to Verity, then square index. */
export function pickMeal(fen: string, stockfish: Color, verity: Square): Square | null {
  const food = piecesOf(fen).filter((p) => p.color === stockfish && p.type !== 'k' && inCentre(p.square));
  food.sort((a, b) => byValueThen(a, b, verity));
  return food[0]?.square ?? null;
}

/** Monster target: the closest piece of either colour (king steps). Ties: lowest value, then square index. */
export function monsterTarget(fen: string, verity: Square): Square | null {
  const all = piecesOf(fen);
  all.sort((a, b) => kingSteps(a.square, verity) - kingSteps(b.square, verity) || VALUE[a.type] - VALUE[b.type] || squareIndex(a.square) - squareIndex(b.square));
  return all[0]?.square ?? null;
}

export interface Step {
  from: Square;
  to: Square;
  target: Square;
  /** He lands on a piece and eats it. */
  eats: boolean;
}

/**
 * One king step toward the target. Adjacent target: step onto it and eat it. Otherwise the step that
 * most reduces the distance; ties prefer empty squares, then the one closest to the straight line to
 * the target, then the lowest square index. If that square holds a piece, he eats it.
 */
export function monsterStep(fen: string, verity: Square): Step | null {
  const target = monsterTarget(fen, verity);
  if (!target) return null;
  if (kingSteps(verity, target) === 1) return { from: verity, to: target, target, eats: true };
  const occupied = new Set(piecesOf(fen).map((p) => p.square));
  const next: Square[] = [];
  for (let df = -1; df <= 1; df++)
    for (let dr = -1; dr <= 1; dr++) {
      const f = fileOf(verity) + df;
      const r = rankOf(verity) + dr;
      if ((df || dr) && f >= 0 && f < 8 && r >= 0 && r < 8) next.push(squareAt(f, r));
    }
  const best = Math.min(...next.map((s) => kingSteps(s, target)));
  const to = next
    .filter((s) => kingSteps(s, target) === best)
    .sort((a, b) => Number(occupied.has(a)) - Number(occupied.has(b)) || euclid2(a, target) - euclid2(b, target) || squareIndex(a) - squareIndex(b))[0];
  return { from: verity, to, target, eats: occupied.has(to) };
}

// ------------------------------------------------------------------------------------ the rules

const repKey = (fen: string, verity: Square, mutated: boolean) => `${positionKey(fen)} ${verity}${mutated ? 'M' : 'F'}`;

export function initialState(opts: VerityInit): VerityState {
  const mutated = opts.mode === 'hungry';
  return {
    fen: START_FEN,
    mode: opts.mode,
    stockfish: other(opts.playerColor),
    verity: VERITY_START,
    mutated,
    pending: false,
    positionCounts: { [repKey(START_FEN, VERITY_START, mutated)]: 1 },
    lastMove: null,
    resigned: null,
    ended: null,
  };
}

/** Stockfish's board is the real board. Verity is never in the FEN. */
export const toEngineFen = (s: VerityState): string => s.fen;

/** Whether `color` is forbidden from landing on Verity: always for the player, for Stockfish while he's friendly. */
export const verityBlocks = (s: VerityState, color: Color): boolean => color !== s.stockfish || !s.mutated;

const landsOn = (m: DetailedMove, sq: Square) => m.to === sq || m.rookMove?.to === sq;

/**
 * If the side to move attacks the enemy king (Verity can leave a king hanging), it may capture it and
 * win. One move per attacker, pins ignored: the game ends on the spot.
 */
export function kingCaptures(fen: string): DetailedMove[] {
  const c = new Chess(fen, { skipValidation: true });
  const me = c.turn();
  const kingSq = c.findPiece({ type: 'k', color: other(me) })[0];
  if (!kingSq || !c.isAttacked(kingSq, me)) return [];
  return c.attackers(kingSq, me).map((from) => {
    const piece = c.get(from)!.type;
    const after = new Chess(fen, { skipValidation: true });
    after.remove(kingSq);
    after.remove(from);
    const promotes = piece === 'p' && (kingSq[1] === '1' || kingSq[1] === '8');
    after.put({ type: promotes ? 'q' : piece, color: me }, kingSq);
    return {
      from,
      to: kingSq,
      color: me,
      piece,
      captured: 'k',
      captureSquare: kingSq,
      enPassant: false,
      san: `${piece === 'p' ? from[0] : piece.toUpperCase()}x${kingSq}`,
      uci: from + kingSq,
      after: after.fen(),
    };
  });
}

/** Moves for the side to move, ignoring whether the game is over. */
function movesFor(s: VerityState): DetailedMove[] {
  const side = turnOf(s.fen);
  let moves = chessLegalMoves(s.fen).filter((m) => m.captured !== 'k');
  if (verityBlocks(s, side)) moves = moves.filter((m) => !landsOn(m, s.verity));
  return [...kingCaptures(s.fen), ...moves];
}

/** Chess-legal AND Verity-legal moves for the side to move. */
export function legalMoves(s: VerityState): DetailedMove[] {
  if (s.ended || s.resigned || s.pending) return [];
  return movesFor(s);
}

export function outcome(s: VerityState): Outcome | null {
  if (s.ended) return s.ended;
  if (s.resigned) return { winner: other(s.resigned), reason: 'resigned' };
  if (s.pending) return null;
  if (movesFor(s).length === 0) return inCheck(s.fen) ? { winner: other(turnOf(s.fen)), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  if ((s.positionCounts[repKey(s.fen, s.verity, s.mutated)] ?? 0) >= 3) return { winner: null, reason: 'repetition' };
  if (halfmoveClock(s.fen) >= 100) return { winner: null, reason: 'fifty' };
  if (isInsufficientMaterial(s.fen)) return { winner: null, reason: 'insufficient' };
  return null;
}

/** Plays the chess move. Unless it captured a king, the result is `pending` until resolveVerity(). */
export function playMove(s: VerityState, req: Move): { state: VerityState; events: VerityEvent[] } {
  if (s.pending) throw new Error('Verity has not acted yet');
  if (outcome(s)) throw new Error('Game is over');
  const move = legalMoves(s).find((m) => sameMove(m, req));
  if (!move) throw new Error(`Illegal move ${req.from}${req.to}${req.promotion ?? ''}`);
  const events: VerityEvent[] = [{ type: 'move', move }];
  if (move.captured === 'k') return { state: { ...s, fen: move.after, lastMove: move, ended: { winner: move.color, reason: 'king-captured' } }, events };
  if (givesCheck(move)) events.push({ type: 'check', color: other(move.color) });
  return { state: { ...s, fen: move.after, lastMove: move, pending: true }, events };
}

/** Verity reacts to the move just played: monster landing/step after Stockfish's moves, end-of-day meals and the mutation. */
export function resolveVerity(s: VerityState): { state: VerityState; events: VerityEvent[] } {
  if (!s.pending || !s.lastMove) return { state: s, events: [] };
  const move = s.lastMove;
  const events: VerityEvent[] = [];
  let { fen, verity, mutated } = s;
  let ended: Outcome | null = null;

  const eat = (sq: Square, cause: EatCause) => {
    const p = pieceAt(fen, sq)!;
    fen = removePiece(fen, sq);
    events.push({ type: 'verity-eat', square: sq, color: p.color, piece: p.type, cause });
    if (p.type === 'k') ended = { winner: other(p.color), reason: 'eaten' };
  };

  if (s.mutated && move.color === s.stockfish) {
    // Stockfish can't see him: whatever it put on his square is eaten. Then he takes his step.
    if (pieceAt(fen, verity)) eat(verity, 'landed');
    const step = ended ? null : monsterStep(fen, verity);
    if (step) {
      events.push({ type: 'verity-step', from: step.from, to: step.to });
      verity = step.to;
      if (step.eats) eat(step.to, 'step');
    }
  }

  // Mode A, days 1–3: at the end of each day (right after Black's 5th/10th/15th move) he eats.
  const justPlayed = fullmoveNumber(s.fen) - 1; // Black's move bumps the counter
  if (s.mode === 'helps' && !s.mutated && move.color === 'b' && justPlayed % MOVES_PER_DAY === 0) {
    const meal = pickMeal(fen, s.stockfish, verity);
    if (meal) eat(meal, 'meal');
    else events.push({ type: 'verity-hungry' });
    if (justPlayed === MUTATION_MOVE) {
      mutated = true;
      events.push({ type: 'verity-mutate' });
    }
  }

  const key = repKey(fen, verity, mutated);
  return {
    state: { ...s, fen, verity, mutated, pending: false, ended, positionCounts: { ...s.positionCounts, [key]: (s.positionCounts[key] ?? 0) + 1 } },
    events,
  };
}

export function applyMove(s: VerityState, req: Move): { state: VerityState; events: VerityEvent[] } {
  const a = playMove(s, req);
  const b = resolveVerity(a.state);
  return { state: b.state, events: [...a.events, ...b.events] };
}

export function resign(s: VerityState, color: Color): VerityState {
  return { ...s, resigned: color };
}

// ------------------------------------------------------------------------------- UI helpers

/** Mode A: does the player get a hint arrow on this turn? */
export function hintDue(s: VerityState): boolean {
  if (s.mode !== 'helps' || s.mutated || s.pending || turnOf(s.fen) === s.stockfish || outcome(s)) return false;
  return HINT_MOVES.includes(fullmoveNumber(s.fen));
}

/** Calendar page for the current move: 1 day = 5 full moves. */
export function calendarDay(fen: string): { day: number; moveInDay: number; moveNumber: number } {
  const n = fullmoveNumber(fen);
  return { day: Math.floor((n - 1) / MOVES_PER_DAY) + 1, moveInDay: ((n - 1) % MOVES_PER_DAY) + 1, moveNumber: n };
}
