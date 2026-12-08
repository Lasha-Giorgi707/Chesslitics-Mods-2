// Premoves (shared by every mod). While the bot is thinking the player can queue a chain of moves.
// The board shows the position as if they had been played. When the player's turn comes, the game
// controller plays the first one if it is legal then, and drops the whole chain if it isn't.
import type { BoardPiece } from '../core/chess';
import type { BoardPieceType, Color, Move, Square } from '../core/types';

export interface Premove extends Move {
  /** The piece that moves (kept so mods can price it, e.g. inflation). */
  piece: BoardPieceType;
}

const file = (sq: Square) => sq.charCodeAt(0) - 97;
const rank = (sq: Square) => Number(sq[1]) - 1;
const sq = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 0 && r < 8 ? String.fromCharCode(97 + f) + (r + 1) : null);

/** The board as it will look once the queued premoves are played (captures overwrite, castling moves the rook). */
export function applyPremoves(pieces: BoardPiece[], premoves: Premove[]): BoardPiece[] {
  if (!premoves.length) return pieces;
  const map = new Map(pieces.map((p) => [p.square, p]));
  for (const m of premoves) {
    const p = map.get(m.from);
    if (!p) continue;
    map.delete(m.from);
    if (p.type === 'k' && Math.abs(file(m.to) - file(m.from)) === 2) {
      const r = m.from[1];
      const [rf, rt] = file(m.to) > file(m.from) ? ['h' + r, 'f' + r] : ['a' + r, 'd' + r];
      const rook = map.get(rf);
      if (rook) {
        map.delete(rf);
        map.set(rt, { ...rook, square: rt });
      }
    }
    map.set(m.to, { square: m.to, color: p.color, type: m.promotion ?? p.type });
  }
  return [...map.values()];
}

/**
 * Every square a piece could reach on an empty board (pawns: one or two steps forward and both diagonals;
 * kings: also the castling squares from their home square), and whether a move there can be a capture
 * (not a pawn's step forward or castling).
 */
function reach(piece: BoardPiece, color: Color): { to: Square; canCapture: boolean }[] {
  const from = piece.square;
  const f = file(from);
  const r = rank(from);
  const out: { to: Square | null; canCapture: boolean }[] = [];
  const add = (to: Square | null, canCapture = true) => out.push({ to, canCapture });
  const ray = (df: number, dr: number) => {
    for (let i = 1; i < 8; i++) add(sq(f + df * i, r + dr * i));
  };
  const KING = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => [df, dr])).filter(([df, dr]) => df || dr);
  switch (piece.type) {
    case 'p': {
      const dir = color === 'w' ? 1 : -1;
      add(sq(f, r + dir), false);
      add(sq(f - 1, r + dir));
      add(sq(f + 1, r + dir));
      if (r === (color === 'w' ? 1 : 6)) add(sq(f, r + 2 * dir), false);
      break;
    }
    case 'n':
      for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) add(sq(f + df, r + dr));
      break;
    case 'b':
      for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) ray(df, dr);
      break;
    case 'r':
    case 'g': // Gigachad moves like a rook
      for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ray(df, dr);
      break;
    case 'q':
      for (const [df, dr] of KING) ray(df, dr);
      break;
    case 'k':
      for (const [df, dr] of KING) add(sq(f + df, r + dr));
      if (from === (color === 'w' ? 'e1' : 'e8')) add(sq(6, r), false), add(sq(2, r), false);
      break;
  }
  return out.filter((x): x is { to: Square; canCapture: boolean } => !!x.to);
}

const ownPiece = (pieces: BoardPiece[], from: Square, color: Color) => {
  const piece = pieces.find((p) => p.square === from);
  return piece && piece.color === color ? piece : null;
};

/**
 * Squares a piece could premove to: everywhere it could go on an empty board, except squares held by the
 * player's own pieces in the shown position (those are premoveRecaptures). Legality is checked when the
 * premove fires.
 */
export function premoveTargets(pieces: BoardPiece[], from: Square, color: Color): Square[] {
  const piece = ownPiece(pieces, from, color);
  if (!piece) return [];
  const own = new Set(pieces.filter((p) => p.color === color).map((p) => p.square));
  return [...new Set(reach(piece, color).map((x) => x.to).filter((s) => !own.has(s)))];
}

/**
 * Recapture premoves (chess.com style): the player's own pieces this piece could capture on if the opponent
 * takes them first, e.g. Nxd5 queued onto your own pawn on d5. Never the own king (it can't be taken), and
 * not with a pawn's step forward or castling, which can't capture. If the opponent doesn't take there, the
 * premove is illegal when it fires and the chain is dropped as usual.
 */
export function premoveRecaptures(pieces: BoardPiece[], from: Square, color: Color): Square[] {
  const piece = ownPiece(pieces, from, color);
  if (!piece) return [];
  const own = new Map(pieces.filter((p) => p.color === color && p.square !== from).map((p) => [p.square, p]));
  // Enemy pieces in between may still move away, but the player's own can't, so a line stops at the first one.
  const ownInBetween = (to: Square) => {
    const df = Math.sign(file(to) - file(from));
    const dr = Math.sign(rank(to) - rank(from));
    if (Math.abs(file(to) - file(from)) !== Math.abs(rank(to) - rank(from)) && df && dr) return false; // knight jump
    for (let f = file(from) + df, r = rank(from) + dr; f !== file(to) || r !== rank(to); f += df, r += dr) if (own.has(sq(f, r)!)) return true;
    return false;
  };
  return [
    ...new Set(
      reach(piece, color)
        .filter((x) => x.canCapture && own.has(x.to) && own.get(x.to)!.type !== 'k' && !ownInBetween(x.to))
        .map((x) => x.to),
    ),
  ];
}

/** A pawn premove onto the last rank needs a promotion piece. */
export const premovePromotes = (piece: BoardPieceType, to: Square, color: Color) => piece === 'p' && to[1] === (color === 'w' ? '8' : '1');
