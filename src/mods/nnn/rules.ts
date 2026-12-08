// "Chess, but it's No Nut November" referee: pure functions over plain data. Rules live in engine.ts;
// this file adds the game around them (setup, events for the UI, calendar, game end).
//
// User rulings beyond the spec (2026-12-02): legality is judged after the fumble; a frozen rank-1 Black
// pawn counts as no material; a fumble resets the 50-move counter; the same position before and after
// December 1st counts as different for threefold repetition; square index a1 = 0 … h8 = 63.
import type { Color, Move, Outcome, Square } from '../../core/types';
import type { MaiaPosition } from '../../engine/maia/encode';
import {
  DECEMBER_MOVE,
  inCheck,
  insufficientMaterial,
  kingSq,
  legalEp,
  legalMoves as engineMoves,
  makeMove,
  other,
  parseFen,
  placementOf,
  sqIndex,
  sqName,
  zoneRadius,
  type NMove,
  type NPos,
  type NType,
} from './engine';

/** White: normal, except Gigachad on d1. Black: king e8, pawns, and seven queens. */
export const START_FEN = 'qqqqkqqq/pppppppp/8/8/8/8/PPPPPPPP/RNBGKBNR w KQ - 0 1';
export const PLAYER: Color = 'w';
export const BOT: Color = 'b';

export interface NnnState {
  pos: NPos;
  positionCounts: Record<string, number>;
  lastMove: NMove | null;
  /** Square of the queen fumbled by the last move, if any. */
  lastFumble: number | null;
  resigned: Color | null;
}

export type NnnEvent =
  | { type: 'move'; move: NMove }
  | { type: 'fumble'; square: Square; gigachad: Square }
  | { type: 'check'; color: Color }
  /** The calendar just turned to December 1st: the fumble zone grows from now on. */
  | { type: 'december' };

/** Threefold-repetition key: position, side, castling, capturable en passant, and November/December. */
export function positionKey(pos: NPos): string {
  const ep = legalEp(pos);
  return [placementOf(pos.board), pos.turn, pos.castling || '-', ep === null ? '-' : sqName(ep), pos.fullmove >= DECEMBER_MOVE ? 'D' : 'N'].join(' ');
}

export function initialState(fen = START_FEN): NnnState {
  const pos = parseFen(fen);
  return { pos, positionCounts: { [positionKey(pos)]: 1 }, lastMove: null, lastFumble: null, resigned: null };
}

export const sideToMove = (s: NnnState) => s.pos.turn;

export function legalMoves(s: NnnState): NMove[] {
  if (s.resigned) return [];
  return engineMoves(s.pos);
}

const sameReq = (m: NMove, req: Move) =>
  sqName(m.from) === req.from && sqName(m.to) === req.to && (m.promotion ?? undefined) === (req.promotion ?? undefined);

export function findMove(s: NnnState, req: Move): NMove | undefined {
  return legalMoves(s).find((m) => sameReq(m, req));
}

export function applyMove(s: NnnState, req: Move): { state: NnnState; events: NnnEvent[] } {
  if (outcome(s)) throw new Error('Game is over');
  const m = findMove(s, req);
  if (!m) throw new Error(`Illegal move ${req.from}${req.to}${req.promotion ?? ''}`);
  const { pos, fumbled } = makeMove(s.pos, m);
  const events: NnnEvent[] = [{ type: 'move', move: m }];
  if (fumbled !== null) events.push({ type: 'fumble', square: sqName(fumbled), gigachad: sqName(m.to) });
  if (inCheck(pos)) events.push({ type: 'check', color: pos.turn });
  if (pos.fullmove === DECEMBER_MOVE && s.pos.fullmove === DECEMBER_MOVE - 1) events.push({ type: 'december' });
  const key = positionKey(pos);
  return {
    state: {
      pos,
      positionCounts: { ...s.positionCounts, [key]: (s.positionCounts[key] ?? 0) + 1 },
      lastMove: m,
      lastFumble: fumbled,
      resigned: null,
    },
    events,
  };
}

/**
 * Premoves are checked against the real rules when they would play, not when queued: play the first
 * one if it is legal now, otherwise cancel the whole queue.
 */
export function nextPremove<P extends Move>(s: NnnState, queue: P[]): { play: P | null; cancelled: boolean } {
  if (!queue.length) return { play: null, cancelled: false };
  return findMove(s, queue[0]) ? { play: queue[0], cancelled: false } : { play: null, cancelled: true };
}

export function outcome(s: NnnState): Outcome | null {
  if (s.resigned) return { winner: other(s.resigned), reason: 'resigned' };
  if (engineMoves(s.pos).length === 0) return inCheck(s.pos) ? { winner: other(s.pos.turn), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
  if ((s.positionCounts[positionKey(s.pos)] ?? 0) >= 3) return { winner: null, reason: 'repetition' };
  if (s.pos.halfmove >= 100) return { winner: null, reason: 'fifty' };
  if (insufficientMaterial(s.pos.board)) return { winner: null, reason: 'insufficient' };
  return null;
}

export function resign(s: NnnState, color: Color): NnnState {
  return outcome(s) ? s : { ...s, resigned: color };
}

/** Square of the king of the side to move if it is in check. */
export function checkSquare(s: NnnState): Square | null {
  return inCheck(s.pos) ? sqName(kingSq(s.pos.board, s.pos.turn)) : null;
}

/** Board pieces for the UI (type 'g' = Gigachad). */
export function piecesOf(pos: NPos): { square: Square; color: Color; type: NType }[] {
  const out: { square: Square; color: Color; type: NType }[] = [];
  pos.board.forEach((p, i) => p && out.push({ square: sqName(i), color: p.c, type: p.t }));
  return out;
}

/** The position as Maia sees it: Gigachad is a White rook (same movement); back-rank Black pawns stay pawns. */
export function toMaiaPosition(pos: NPos): MaiaPosition {
  return {
    pieces: piecesOf(pos).map((p) => ({ ...p, type: p.type === 'g' ? 'r' : p.type })),
    turn: pos.turn,
    castling: pos.castling || '-',
    ep: (() => {
      const ep = legalEp(pos);
      return ep === null ? null : sqName(ep);
    })(),
  };
}

// ------------------------------------------------------------------------------------- calendar

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];

export interface CalendarPage {
  /** Full-move number this page belongs to. */
  move: number;
  month: string;
  day: number;
  december: boolean;
  /** Full moves left until December 1st (0 from then on). */
  movesUntilDecember: number;
}

/** 1 full move = 2 days: move 1 = Nov 1, move 15 = Nov 29, move 16 = Dec 1, and it keeps counting. */
export function calendarPage(move: number): CalendarPage {
  const d = new Date(Date.UTC(2026, 10, 1 + 2 * (move - 1)));
  return {
    move,
    month: MONTHS[d.getUTCMonth()],
    day: d.getUTCDate(),
    december: move >= DECEMBER_MOVE,
    movesUntilDecember: Math.max(0, DECEMBER_MOVE - move),
  };
}

/** Squares of Gigachad's fumble zone around `at` for a move played on full move `move`. */
export function zoneSquares(at: Square, move: number): Square[] {
  const r = zoneRadius(move);
  const s = sqIndex(at);
  const out: Square[] = [];
  for (let df = -r; df <= r; df++)
    for (let dr = -r; dr <= r; dr++) {
      if (!df && !dr) continue;
      const f = (s & 7) + df;
      const k = (s >> 3) + dr;
      if (f >= 0 && f < 8 && k >= 0 && k < 8) out.push(sqName(k * 8 + f));
    }
  return out;
}

/** Legal destination squares of the piece on `from` (side to move). */
export function playerMoveSquares(s: NnnState, from: Square): Square[] {
  const i = sqIndex(from);
  return [...new Set(legalMoves(s).filter((m) => m.from === i).map((m) => sqName(m.to)))];
}

/** Where Gigachad is now (null if he was captured). */
export const gigachadSquare = (pos: NPos): Square | null => {
  const i = pos.board.findIndex((p) => p?.t === 'g');
  return i < 0 ? null : sqName(i);
};
