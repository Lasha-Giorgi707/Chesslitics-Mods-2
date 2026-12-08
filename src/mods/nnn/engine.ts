// Custom move generator for "Chess, but it's No Nut November". chess.js can't hold these positions
// (Black pawns on rank 1 and rank 8, a Gigachad piece), so this is a small chess engine of its own.
// In normal positions it plays exactly like chess.js (checked by perft tests); on top of that:
//   • Gigachad ('g', White only) moves and captures like a rook.
//   • After Gigachad's own move he "fumbles" the closest Black queen in his zone into a Black pawn
//     (zone radius 1 before December 1st = White's 16th move, radius 2 from then on).
//   • Black pawns on rank 8 step one square down (no double step) and capture diagonally down.
//     Black pawns on rank 1 are frozen: no moves, no attacks.
//   • A move is legal if the mover's king is safe AFTER the fumble (user ruling: a fumble can rescue).
// Squares are numbers a1 = 0 … h8 = 63 (index = rank × 8 + file).
import type { Color } from '../../core/types';

export type NType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k' | 'g';
export type Promo = 'q' | 'r' | 'b' | 'n';
export interface NPiece {
  c: Color;
  t: NType;
}
export type NBoard = (NPiece | null)[];

export interface NPos {
  board: NBoard;
  turn: Color;
  /** Castling rights, FEN style ("KQ", "" …). */
  castling: string;
  /** En passant target square after a double pawn step (may not be capturable). */
  ep: number | null;
  halfmove: number;
  fullmove: number;
}

export interface NMove {
  from: number;
  to: number;
  color: Color;
  piece: NType;
  captured?: NType;
  /** Square of the captured piece (differs from `to` for en passant). */
  captureSq?: number;
  promotion?: Promo;
  castle?: 'k' | 'q';
  rook?: { from: number; to: number };
  enPassant?: boolean;
  double?: boolean;
}

export const DECEMBER_MOVE = 16;
export const fileOf = (s: number) => s & 7;
export const rankOf = (s: number) => s >> 3;
export const sqName = (s: number) => String.fromCharCode(97 + fileOf(s)) + (rankOf(s) + 1);
export const sqIndex = (name: string) => (Number(name[1]) - 1) * 8 + (name.charCodeAt(0) - 97);
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const chebyshev = (a: number, b: number) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
export const manhattan = (a: number, b: number) => Math.abs(fileOf(a) - fileOf(b)) + Math.abs(rankOf(a) - rankOf(b));
export const uciOf = (m: NMove) => sqName(m.from) + sqName(m.to) + (m.promotion ?? '');

/** Fumble zone radius for a Gigachad move played on this full-move number. */
export const zoneRadius = (fullmove: number) => (fullmove >= DECEMBER_MOVE ? 2 : 1);

// ------------------------------------------------------------------------------------------- FEN

const FEN_CHAR: Record<NType, string> = { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k', g: 'g' };

/** FEN with one extra letter: G = Gigachad. Pawns on rank 1/8 are allowed. */
export function parseFen(fen: string): NPos {
  const [placement, turn = 'w', castling = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
  const board: NBoard = new Array(64).fill(null);
  const rows = placement.split('/');
  if (rows.length !== 8) throw new Error(`bad FEN: ${fen}`);
  rows.forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) f += Number(ch);
      else {
        const t = ch.toLowerCase() as NType;
        if (!(t in FEN_CHAR) || f > 7) throw new Error(`bad FEN: ${fen}`);
        board[(7 - i) * 8 + f++] = { c: ch === t ? 'b' : 'w', t };
      }
    }
    if (f !== 8) throw new Error(`bad FEN: ${fen}`);
  });
  return {
    board,
    turn: turn as Color,
    castling: castling === '-' ? '' : castling,
    ep: ep === '-' ? null : sqIndex(ep),
    halfmove: Number(half),
    fullmove: Number(full),
  };
}

export function placementOf(board: NBoard): string {
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = board[r * 8 + f];
      if (!p) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += p.c === 'w' ? p.t.toUpperCase() : p.t;
      }
    }
    rows.push(row + (empty ? empty : ''));
  }
  return rows.join('/');
}

/** FEN (with G for Gigachad). The en passant square is only written when the capture is legal. */
export function toFen(pos: NPos): string {
  const ep = legalEp(pos);
  return [placementOf(pos.board), pos.turn, pos.castling || '-', ep === null ? '-' : sqName(ep), pos.halfmove, pos.fullmove].join(' ');
}

// ------------------------------------------------------------------------------------- attacks

const KNIGHT = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
const KING = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];
const ORTHO = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
];
const DIAG = [
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const step = (s: number, df: number, dr: number): number => {
  const f = fileOf(s) + df;
  const r = rankOf(s) + dr;
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1;
};
const slides = (t: NType) => (t === 'r' || t === 'g' ? ORTHO : t === 'b' ? DIAG : t === 'q' ? KING : null);

/** Is square `s` attacked by any piece of colour `by`? (Frozen rank-1 Black pawns attack nothing.) */
export function isAttacked(board: NBoard, s: number, by: Color): boolean {
  // Pawns: a White pawn attacks diagonally up, a Black pawn diagonally down.
  const pr = by === 'w' ? -1 : 1;
  for (const df of [-1, 1]) {
    const a = step(s, df, pr);
    if (a >= 0 && board[a]?.c === by && board[a]!.t === 'p') return true;
  }
  for (const [df, dr] of KNIGHT) {
    const a = step(s, df, dr);
    if (a >= 0 && board[a]?.c === by && board[a]!.t === 'n') return true;
  }
  for (const [df, dr] of KING) {
    const a = step(s, df, dr);
    if (a >= 0 && board[a]?.c === by && board[a]!.t === 'k') return true;
  }
  for (const [df, dr] of ORTHO)
    for (let a = step(s, df, dr); a >= 0; a = step(a, df, dr)) {
      const p = board[a];
      if (!p) continue;
      if (p.c === by && (p.t === 'r' || p.t === 'q' || p.t === 'g')) return true;
      break;
    }
  for (const [df, dr] of DIAG)
    for (let a = step(s, df, dr); a >= 0; a = step(a, df, dr)) {
      const p = board[a];
      if (!p) continue;
      if (p.c === by && (p.t === 'b' || p.t === 'q')) return true;
      break;
    }
  return false;
}

export const kingSq = (board: NBoard, c: Color) => board.findIndex((p) => p?.c === c && p.t === 'k');
export function inCheck(pos: NPos, c: Color = pos.turn): boolean {
  const k = kingSq(pos.board, c);
  return k >= 0 && isAttacked(pos.board, k, other(c));
}

// ------------------------------------------------------------------------------- move generation

function pseudoMoves(pos: NPos): NMove[] {
  const { board, turn: c } = pos;
  const out: NMove[] = [];
  const add = (from: number, to: number, extra: Partial<NMove> = {}) => {
    const piece = board[from]!.t;
    const target = board[to];
    const m: NMove = { from, to, color: c, piece, ...extra };
    if (target && !m.enPassant) {
      m.captured = target.t;
      m.captureSq = to;
    }
    out.push(m);
  };
  const addPawn = (from: number, to: number, extra: Partial<NMove> = {}) => {
    const last = c === 'w' ? 7 : 0;
    if (rankOf(to) === last) for (const promotion of ['q', 'r', 'b', 'n'] as Promo[]) add(from, to, { ...extra, promotion });
    else add(from, to, extra);
  };

  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || p.c !== c) continue;
    if (p.t === 'p') {
      const dir = c === 'w' ? 1 : -1;
      const r = rankOf(s);
      if (c === 'b' && r === 0) continue; // frozen on rank 1
      const one = step(s, 0, dir);
      if (one >= 0 && !board[one]) {
        addPawn(s, one);
        const startRank = c === 'w' ? 1 : 6; // a Black pawn on rank 8 never double-steps
        const two = step(s, 0, 2 * dir);
        if (r === startRank && !board[two]) add(s, two, { double: true });
      }
      for (const df of [-1, 1]) {
        const t = step(s, df, dir);
        if (t < 0) continue;
        if (board[t] && board[t]!.c !== c) addPawn(s, t);
        else if (t === pos.ep && !board[t]) {
          const victim = t - 8 * dir;
          if (board[victim]?.c === other(c) && board[victim]!.t === 'p') add(s, t, { enPassant: true, captured: 'p', captureSq: victim });
        }
      }
      continue;
    }
    if (p.t === 'n' || p.t === 'k') {
      for (const [df, dr] of p.t === 'n' ? KNIGHT : KING) {
        const t = step(s, df, dr);
        if (t >= 0 && board[t]?.c !== c) add(s, t);
      }
      if (p.t === 'k') castles(pos, s, add);
      continue;
    }
    for (const [df, dr] of slides(p.t)!)
      for (let t = step(s, df, dr); t >= 0; t = step(t, df, dr)) {
        if (board[t]?.c === c) break;
        add(s, t);
        if (board[t]) break;
      }
  }
  return out;
}

function castles(pos: NPos, s: number, add: (from: number, to: number, extra?: Partial<NMove>) => void) {
  const { board, turn: c, castling } = pos;
  const home = c === 'w' ? 4 : 60;
  if (s !== home || !castling) return;
  const enemy = other(c);
  const isRook = (sq: number) => board[sq]?.c === c && board[sq]!.t === 'r';
  if (castling.includes(c === 'w' ? 'K' : 'k') && isRook(home + 3) && !board[home + 1] && !board[home + 2])
    if (!isAttacked(board, home, enemy) && !isAttacked(board, home + 1, enemy))
      add(s, home + 2, { castle: 'k', rook: { from: home + 3, to: home + 1 } });
  if (castling.includes(c === 'w' ? 'Q' : 'q') && isRook(home - 4) && !board[home - 1] && !board[home - 2] && !board[home - 3])
    if (!isAttacked(board, home, enemy) && !isAttacked(board, home - 1, enemy))
      add(s, home - 2, { castle: 'q', rook: { from: home - 4, to: home - 1 } });
}

/**
 * The queen Gigachad fumbles after landing on `at`: the closest enemy queen within the zone, by
 * king-step distance, then straight line before diagonal (Manhattan distance), then lowest square index.
 */
export function fumbleTarget(board: NBoard, at: number, gigaColor: Color, radius: number): number | null {
  let best: number | null = null;
  for (let s = 0; s < 64; s++) {
    const p = board[s];
    if (!p || p.c === gigaColor || p.t !== 'q') continue;
    const d = chebyshev(at, s);
    if (d < 1 || d > radius) continue;
    if (
      best === null ||
      d < chebyshev(at, best) ||
      (d === chebyshev(at, best) && (manhattan(at, s) < manhattan(at, best) || (manhattan(at, s) === manhattan(at, best) && s < best)))
    )
      best = s;
  }
  return best;
}

const CORNER_RIGHT: Record<number, string> = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };

/** Plays a (pseudo-legal) move, including Gigachad's fumble. Returns the new position and the fumbled square. */
export function makeMove(pos: NPos, m: NMove): { pos: NPos; fumbled: number | null } {
  const board = pos.board.slice();
  const mover = board[m.from]!;
  if (m.captureSq !== undefined) board[m.captureSq] = null;
  board[m.from] = null;
  board[m.to] = m.promotion ? { c: mover.c, t: m.promotion } : mover;
  if (m.rook) {
    board[m.rook.to] = board[m.rook.from];
    board[m.rook.from] = null;
  }
  let fumbled: number | null = null;
  if (mover.t === 'g') {
    fumbled = fumbleTarget(board, m.to, mover.c, zoneRadius(pos.fullmove));
    if (fumbled !== null) board[fumbled] = { c: board[fumbled]!.c, t: 'p' };
  }
  let castling = pos.castling;
  if (castling) {
    if (mover.t === 'k') castling = castling.replace(mover.c === 'w' ? /[KQ]/g : /[kq]/g, '');
    for (const sq of [m.from, m.to]) if (CORNER_RIGHT[sq]) castling = castling.replace(CORNER_RIGHT[sq], '');
  }
  return {
    pos: {
      board,
      turn: other(pos.turn),
      castling,
      ep: m.double ? (m.from + m.to) / 2 : null,
      halfmove: mover.t === 'p' || m.captured || fumbled !== null ? 0 : pos.halfmove + 1,
      fullmove: pos.turn === 'b' ? pos.fullmove + 1 : pos.fullmove,
    },
    fumbled,
  };
}

/** Legal moves: the mover's king must be safe after the move and its fumble. */
export function legalMoves(pos: NPos): NMove[] {
  return pseudoMoves(pos).filter((m) => !inCheck(makeMove(pos, m).pos, pos.turn));
}

/** The en passant square if an en passant capture is actually legal, else null. */
export function legalEp(pos: NPos): number | null {
  if (pos.ep === null) return null;
  return legalMoves(pos).some((m) => m.enPassant) ? pos.ep : null;
}

export function perft(pos: NPos, depth: number): number {
  if (depth === 0) return 1;
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(makeMove(pos, m).pos, depth - 1);
  return n;
}

/**
 * Not enough material to mate (same test as chess.js). Frozen Black pawns on rank 1 count as nothing
 * (user ruling). Gigachad counts like a rook.
 */
export function insufficientMaterial(board: NBoard): boolean {
  const pieces: { t: NType; s: number }[] = [];
  board.forEach((p, s) => {
    if (p && p.t !== 'k' && !(p.t === 'p' && p.c === 'b' && rankOf(s) === 0)) pieces.push({ t: p.t, s });
  });
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && (pieces[0].t === 'n' || pieces[0].t === 'b')) return true;
  if (pieces.every((p) => p.t === 'b')) {
    const colour = (s: number) => (fileOf(s) + rankOf(s)) % 2;
    return pieces.every((p) => colour(p.s) === colour(pieces[0].s));
  }
  return false;
}
