// Guards Stockfish: invalid positions can crash the engine, so nothing unchecked is ever sent.
// chess.js validates the structure (fields, ranks, one king each, no pawns on rank 1/8, …);
// on top of that we check what it doesn't: castling rights match the board, the en passant square
// is consistent, and the side NOT to move is not in check.
import { Chess, validateFen as structural } from 'chess.js';

export type FenCheck = { ok: true } | { ok: false; error: string };

const CASTLING: Record<string, [king: string, rook: string, color: 'w' | 'b']> = {
  K: ['e1', 'h1', 'w'],
  Q: ['e1', 'a1', 'w'],
  k: ['e8', 'h8', 'b'],
  q: ['e8', 'a8', 'b'],
};

export function validateFen(fen: string): FenCheck {
  const base = structural(fen);
  if (!base.ok) return { ok: false, error: base.error ?? 'invalid FEN' };

  const [, side, castling, ep] = fen.trim().split(/\s+/);
  let board: Chess;
  try {
    board = new Chess(fen, { skipValidation: true });
  } catch (e) {
    return { ok: false, error: `unparseable: ${(e as Error).message}` };
  }
  const is = (sq: string, type: string, color: 'w' | 'b') => {
    const p = board.get(sq as never);
    return p?.type === type && p.color === color;
  };

  for (const c of castling === '-' ? '' : castling) {
    const [k, r, color] = CASTLING[c];
    if (!is(k, 'k', color) || !is(r, 'r', color)) return { ok: false, error: `castling right ${c} without king/rook in place` };
  }

  if (ep !== '-') {
    const [file, rank] = ep;
    const mover = side === 'w' ? 'b' : 'w'; // the side that just double-stepped
    const pawnRank = side === 'w' ? '5' : '4';
    const originRank = side === 'w' ? '7' : '2';
    if (rank !== (side === 'w' ? '6' : '3') || !is(file + pawnRank, 'p', mover) || board.get(ep as never) || board.get((file + originRank) as never))
      return { ok: false, error: 'inconsistent en passant square' };
  }

  const waiting = side === 'w' ? 'b' : 'w';
  const kingSq = board.findPiece({ type: 'k', color: waiting })[0];
  if (board.isAttacked(kingSq, side as 'w' | 'b')) return { ok: false, error: 'side not to move is in check' };
  return { ok: true };
}
