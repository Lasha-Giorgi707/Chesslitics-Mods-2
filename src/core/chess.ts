// Thin, pure adapter around chess.js. Everything works on FEN strings so game state stays
// plain, serialisable data (repetition is tracked by the mod state, not by chess.js history).
import { Chess, DEFAULT_POSITION, type Move as CjsMove } from 'chess.js';
import type { BoardPieceType, Color, DetailedMove, Move, PieceType, Square } from './types';

export const START_FEN = DEFAULT_POSITION;

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function load(fen: string): Chess {
  return new Chess(fen);
}

function toDetailed(m: CjsMove): DetailedMove {
  const enPassant = m.isEnPassant();
  const d: DetailedMove = {
    from: m.from,
    to: m.to,
    color: m.color,
    piece: m.piece,
    enPassant,
    san: m.san,
    uci: m.lan,
    after: m.after,
  };
  if (m.promotion) d.promotion = m.promotion;
  if (m.captured) {
    d.captured = m.captured;
    d.captureSquare = enPassant ? m.to[0] + m.from[1] : m.to;
  }
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const r = m.from[1];
    d.castle = m.isKingsideCastle() ? 'k' : 'q';
    d.rookMove = d.castle === 'k' ? { from: 'h' + r, to: 'f' + r } : { from: 'a' + r, to: 'd' + r };
  }
  return d;
}

// Legal-move generation is the hot path (rules, bot brain, UI renders and the sim all ask for the
// same position repeatedly). Results are plain data that no caller mutates, so a small cache is safe.
const movesCache = new Map<string, DetailedMove[]>();
const CACHE_SIZE = 64;

export function chessLegalMoves(fen: string): DetailedMove[] {
  let moves = movesCache.get(fen);
  if (!moves) {
    moves = load(fen).moves({ verbose: true }).map(toDetailed);
    if (movesCache.size >= CACHE_SIZE) movesCache.delete(movesCache.keys().next().value!);
    movesCache.set(fen, moves);
  }
  return moves;
}

export function sameMove(a: Move, b: Move): boolean {
  return a.from === b.from && a.to === b.to && (a.promotion ?? undefined) === (b.promotion ?? undefined);
}

export function uciToMove(uci: string): Move {
  const m: Move = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length > 4) m.promotion = uci[4] as PieceType;
  return m;
}

/** Plays a chess-legal move. Throws if it isn't legal. */
export function playMove(fen: string, move: Move): { fen: string; move: DetailedMove } {
  const m = chessLegalMoves(fen).find((x) => sameMove(x, move));
  if (!m) throw new Error(`Illegal move ${move.from}${move.to}${move.promotion ?? ''}`);
  return { fen: m.after, move: m };
}

/** Whether a move gives check, read from its SAN suffix (no board needed). */
export const givesCheck = (m: DetailedMove) => /[+#]$/.test(m.san);

export function turnOf(fen: string): Color {
  return fen.split(' ')[1] as Color;
}

export function inCheck(fen: string): boolean {
  return load(fen).inCheck();
}

export function isInsufficientMaterial(fen: string): boolean {
  return load(fen).isInsufficientMaterial();
}

/** Position identity for threefold repetition: placement, side, castling, en passant. */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function halfmoveClock(fen: string): number {
  return Number(fen.split(' ')[4] ?? 0);
}

export function fullmoveNumber(fen: string): number {
  return Number(fen.split(' ')[5] ?? 1);
}

export interface BoardPiece {
  square: Square;
  color: Color;
  type: BoardPieceType;
}

/** Every piece on the board. Lenient: also reads end positions (e.g. a Verity game after a king was eaten). */
export function boardPieces(fen: string): (BoardPiece & { type: PieceType })[] {
  const out: (BoardPiece & { type: PieceType })[] = [];
  for (const row of new Chess(fen, { skipValidation: true }).board()) for (const p of row) if (p) out.push({ square: p.square, color: p.color, type: p.type });
  return out;
}

/** Piece types `color` has on the board, read straight from the FEN placement field. */
export function pieceTypesOf(fen: string, color: Color): Set<PieceType> {
  const out = new Set<PieceType>();
  for (const ch of fen.split(' ')[0]) {
    if (!/[pnbrqk]/i.test(ch)) continue;
    const isWhite = ch === ch.toUpperCase();
    if (isWhite === (color === 'w')) out.add(ch.toLowerCase() as PieceType);
  }
  return out;
}

export function kingSquare(fen: string, color: Color): Square | null {
  return load(fen).findPiece({ type: 'k', color })[0] ?? null;
}

export function isSquareAttacked(fen: string, square: Square, by: Color): boolean {
  return load(fen).isAttacked(square as never, by);
}
