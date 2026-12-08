// The chess board: click-to-move + drag-and-drop (pointer events, mouse & touch), legal-move dots for
// affordable moves only, price tags, right-click arrows, promotion picker and move animations.
// Price tags and affordability are only used when `priceOf` is given (inflation); other mods omit them.
// Premoves: while the bot thinks, the player can queue moves (see premove.ts); the game plays them.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { boardPieces } from '../core/chess';
import type { BoardPiece } from '../core/chess';
import type { Color, Move, PieceType, Square } from '../core/types';
import { canAfford, formatCoins, type Coins } from '../mods/inflation/rules';
import { MOVE_ANIM_MS, useSettings } from '../settings';
import { PieceArt } from './Art';
import { Arrows, type Arrow } from './Arrows';
import { applyPremoves, premovePromotes, premoveRecaptures, premoveTargets, type Premove } from './premove';
import { PromotionPicker } from './PromotionPicker';

export interface Flash {
  id: number;
  square: Square;
  kind: 'gold' | 'red' | 'eat';
}
export interface MoveAnim {
  key: number;
  moves: { from: Square; to: Square }[];
}

interface Props {
  fen: string;
  orientation: Color;
  playerColor: Color;
  interactive: boolean;
  /** Chess-legal moves for the player when it's their turn (with affordability). */
  moves: BoardMoveOption[];
  /** Pieces to show instead of reading them from `fen` (mods whose positions chess.js can't hold). */
  pieces?: BoardPiece[];
  /** Inflation only: wallet + prices drive price tags and "can't afford". Omit both for other mods. */
  wallet?: Coins;
  priceOf?: (t: PieceType) => number;
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  flashes: Flash[];
  anim: MoveAnim | null;
  canHover: boolean;
  gameOver: boolean;
  clearSignal: number;
  onMove: (m: Move, dragged: boolean) => void;
  onCantAfford?: (sq: Square) => void;
  /** Queued premoves, shown as if played. Premoves are off unless `onPremove` is given. */
  premoves?: Premove[];
  onPremove?: (m: Premove) => void;
  onClearPremoves?: () => void;
  /** Pieces that just changed into something else: they grow in (e.g. a fumbled queen's new pawn). */
  popIn?: Square[];
  /** The square the player is looking at: the selected piece, or (mouse) the hovered square. `selected`: it's a selection. */
  onFocusChange?: (sq: Square | null, selected: boolean) => void;
  /** Inflation: the coins left after the queued premoves, and the price the next premove would cost. */
  premovePricing?: { wallet: number; priceOf: (t: PieceType) => number };
  children?: ReactNode;
}

/** What the board needs to know about a legal move (inflation's MoveOption fits this). */
export interface BoardMoveOption {
  move: Move & { captured?: string };
  affordable: boolean;
  cost: number;
}

const FILES = 'abcdefgh';

/** Square → [col, row] in display space for this orientation. */
export function toRC(sq: Square, o: Color): [number, number] {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]);
  return o === 'w' ? [f, 8 - r] : [7 - f, r - 1];
}
function toSq(col: number, row: number, o: Color): Square {
  return o === 'w' ? FILES[col] + (8 - row) : FILES[7 - col] + (row + 1);
}
const isLight = (sq: Square) => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 1;

interface DragState {
  from: Square;
  pointerId: number;
  x0: number;
  y0: number;
  active: boolean;
  deselectOnUp: boolean;
}

export function Board(p: Props) {
  const boardRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  const rightStart = useRef<Square | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [over, setOver] = useState<Square | null>(null);
  const [hover, setHover] = useState<Square | null>(null);
  const [arrows, setArrows] = useState<{ from: Square; to: Square }[]>([]);
  const [marks, setMarks] = useState<Square[]>([]);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);

  const settings = useSettings();
  /** Premoves need the game's support (`onPremove`) and the player's setting. */
  const onPremove = settings.premoves ? p.onPremove : undefined;

  const realPieces = useMemo(() => p.pieces ?? boardPieces(p.fen), [p.fen, p.pieces]);
  const premoves = p.premoves ?? [];
  /** What the board shows: the real position with the queued premoves applied. */
  const pieces = useMemo(() => applyPremoves(realPieces, premoves), [realPieces, p.premoves]);
  /** Not our turn, game on: clicks and drags queue premoves. */
  const premoving = !!onPremove && !p.interactive && !p.gameOver;
  const pieceAt = useMemo(() => new Map(pieces.map((x) => [x.square, x])), [pieces]);
  /** Absolute position of a one-square overlay (piece, hint, flash, tag) in display space. */
  const at = (sq: Square) => {
    const [c, r] = toRC(sq, p.orientation);
    return { left: `${c * 12.5}%`, top: `${r * 12.5}%` };
  };

  // When the position or turn changes (e.g. the opponent moves), a piece the player is holding or has
  // selected stays in hand, chess.com style: its hints just switch to the new position's moves. It is
  // only let go if it is no longer there (captured, cancelled premove), can't move now, or the game ended.
  useEffect(() => {
    setPromo(null);
    const keep = (sq: Square | null) => {
      const pc = sq ? pieceAt.get(sq) : undefined;
      return !!pc && pc.color === p.playerColor && !p.gameOver && (p.interactive || premoving) && pieceAffordable(pc.type);
    };
    if (!keep(selected)) setSelected(null);
    if (dragFrom && !keep(dragFrom)) endDrag();
  }, [p.fen, p.interactive]);

  useEffect(() => {
    setSelected(null);
    setArrows([]);
    setMarks([]);
    setPromo(null);
    if (p.clearSignal) p.onClearPremoves?.(); // Escape also cancels premoves
  }, [p.clearSignal]);

  // Turning premoves off in the settings cancels any that are queued.
  useEffect(() => {
    if (!settings.premoves && premoves.length) p.onClearPremoves?.();
  }, [settings.premoves]);

  const focus = selected ?? (p.canHover && !dragFrom ? hover : null);
  useEffect(() => p.onFocusChange?.(focus, !!selected), [focus, selected]);

  /**
   * Where the selected piece can go: 'move' (dot), 'capture' (ring), or 'recapture', a premove onto one of
   * the player's own pieces in case the opponent takes it. Recaptures are drag-only (clicking your own piece
   * selects it instead) and their rings show only while dragging.
   */
  const targets = useMemo(() => {
    const m = new Map<Square, 'move' | 'capture' | 'recapture'>();
    if (!selected) return m;
    if (p.interactive) {
      for (const bm of p.moves) if (bm.move.from === selected && bm.affordable) m.set(bm.move.to, bm.move.captured ? 'capture' : 'move');
    } else if (premoving) {
      for (const to of premoveTargets(pieces, selected, p.playerColor)) m.set(to, pieceAt.get(to) ? 'capture' : 'move');
      for (const to of premoveRecaptures(pieces, selected, p.playerColor)) m.set(to, 'recapture');
    }
    return m;
  }, [selected, p.moves, p.interactive, premoving, pieces]);

  const boardRect = () => boardRef.current!.getBoundingClientRect();

  const squareFromPoint = useCallback(
    (x: number, y: number, r: DOMRect = boardRect()): Square | null => {
      const col = Math.floor(((x - r.left) / r.width) * 8);
      const row = Math.floor(((y - r.top) / r.height) * 8);
      if (col < 0 || col > 7 || row < 0 || row > 7) return null;
      return toSq(col, row, p.orientation);
    },
    [p.orientation],
  );

  const moveGhost = (x: number, y: number, r: DOMRect = boardRect()) => {
    const b = boardRef.current!;
    const k = b.offsetWidth / r.width; // undo the stage scale
    const sq = b.offsetWidth / 8;
    const lx = (x - r.left) * k - sq / 2;
    const ly = (y - r.top) * k - sq / 2;
    if (ghostRef.current) ghostRef.current.style.transform = `translate3d(${lx}px, ${ly}px, 0)`;
  };

  const tryMove = (from: Square, to: Square, dragged: boolean) => {
    if (premoving) {
      const piece = pieceAt.get(from);
      if (!piece || !targets.has(to)) return false;
      setSelected(null);
      if (!premovePromotes(piece.type, to, p.playerColor)) onPremove!({ from, to, piece: piece.type });
      else if (settings.autoQueen) onPremove!({ from, to, promotion: 'q', piece: 'p' });
      else setPromo({ from, to });
      return true;
    }
    const options = p.moves.filter((bm) => bm.move.from === from && bm.move.to === to && bm.affordable);
    if (!options.length) return false;
    setSelected(null);
    if (options.some((o) => o.move.promotion)) {
      if (settings.autoQueen && options.some((o) => o.move.promotion === 'q')) p.onMove({ from, to, promotion: 'q' }, dragged);
      else setPromo({ from, to });
      return true;
    }
    p.onMove({ from, to }, dragged);
    return true;
  };

  // Prices that apply to what the player is doing now: a move now, or the next premove.
  const pricing = p.interactive ? (p.priceOf ? { wallet: p.wallet ?? 0, priceOf: p.priceOf } : null) : (p.premovePricing ?? null);
  // Only inflation prices pieces, and it has no Gigachad, so every priced piece is a normal PieceType.
  const pieceAffordable = (type: BoardPiece['type']) => !pricing || canAfford(pricing.wallet, pricing.priceOf(type as PieceType));

  const onPointerDown = (e: React.PointerEvent) => {
    const sq = squareFromPoint(e.clientX, e.clientY);
    if (e.button === 2) {
      // Right-click cancels premoves (chess.com style); otherwise it starts an arrow / mark.
      if (premoves.length) {
        p.onClearPremoves?.();
        setSelected(null);
        return;
      }
      if (e.pointerType === 'mouse') rightStart.current = sq;
      return;
    }
    if (e.button !== 0) return;
    setArrows([]);
    setMarks([]);
    if (!sq || promo) return;

    if (selected && targets.has(sq) && targets.get(sq) !== 'recapture') {
      tryMove(selected, sq, false);
      return;
    }
    const piece = pieceAt.get(sq);
    if (piece && piece.color === p.playerColor) {
      if (!p.interactive && !premoving) {
        setSelected(p.canHover ? null : sq); // touch: show the price tag only
        return;
      }
      if (!pieceAffordable(piece.type)) {
        setSelected(null);
        p.onCantAfford?.(sq);
        return;
      }
      const deselectOnUp = selected === sq;
      setSelected(sq);
      drag.current = { from: sq, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, deselectOnUp };
      boardRef.current!.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    setSelected(null);
    if (premoves.length) p.onClearPremoves?.(); // clicking elsewhere cancels premoves
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && p.canHover) {
      const sq = squareFromPoint(e.clientX, e.clientY);
      if (sq !== hover) setHover(sq);
    }
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return;
      d.active = true;
      setDragFrom(d.from);
    }
    const r = boardRect(); // measure once per pointer event
    moveGhost(e.clientX, e.clientY, r);
    const sq = squareFromPoint(e.clientX, e.clientY, r);
    if (sq !== over) setOver(sq);
  };

  // Position the ghost as soon as it mounts so it never flashes at 0,0.
  const lastPointer = useRef<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    if (dragFrom) moveGhost(...lastPointer.current);
  }, [dragFrom]);

  const endDrag = () => {
    drag.current = null;
    setDragFrom(null);
    setOver(null);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const sq = squareFromPoint(e.clientX, e.clientY);
    if (e.button === 2) {
      const from = rightStart.current;
      rightStart.current = null;
      if (!from || !sq) return;
      if (from === sq) setMarks((m) => (m.includes(sq) ? m.filter((x) => x !== sq) : [...m, sq]));
      else
        setArrows((a) =>
          a.some((x) => x.from === from && x.to === sq) ? a.filter((x) => !(x.from === from && x.to === sq)) : [...a, { from, to: sq }],
        );
      return;
    }
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.active) {
      if (sq && sq !== d.from) tryMove(d.from, sq, true);
    } else if (d.deselectOnUp) setSelected(null);
    endDrag();
  };

  const trackPointer = (e: React.PointerEvent) => (lastPointer.current = [e.clientX, e.clientY]);

  // Move animations (bot moves, click moves, castling rook).
  useLayoutEffect(() => {
    const duration = MOVE_ANIM_MS[settings.animation];
    if (!p.anim || !boardRef.current || !duration) return;
    for (const m of p.anim.moves) {
      const el = boardRef.current.querySelector<HTMLElement>(`.piece[data-sq="${m.to}"]`);
      if (!el) continue;
      const [c1, r1] = toRC(m.from, p.orientation);
      const [c2, r2] = toRC(m.to, p.orientation);
      el.animate([{ transform: `translate(${(c1 - c2) * 100}%, ${(r1 - r2) * 100}%)` }, { transform: 'translate(0, 0)' }], {
        duration,
        easing: 'cubic-bezier(.3,.7,.4,1)',
      });
    }
  }, [p.anim?.key]);

  const tagSquare = p.canHover ? hover : selected;
  const tagPiece = tagSquare ? pieceAt.get(tagSquare) : undefined;
  const showTag = !!pricing && !!tagPiece && tagPiece.color === p.playerColor && !dragFrom && !promo && !p.gameOver;
  const shaking = new Set(p.flashes.filter((f) => f.kind === 'red').map((f) => f.square));
  const dragPiece = dragFrom ? pieceAt.get(dragFrom) : undefined;

  const squares = [];
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const sq = toSq(col, row, p.orientation);
      const light = isLight(sq);
      const hl = sq === selected || sq === p.lastMove?.from || sq === p.lastMove?.to;
      const pre = premoves.some((m) => m.from === sq || m.to === sq);
      const cls = ['sq', light ? 'light' : 'dark', hl && 'hl', pre && 'premove', sq === p.checkSquare && 'check', sq === over && 'drag-over', marks.includes(sq) && 'marked']
        .filter(Boolean)
        .join(' ');
      squares.push(
        <div key={sq} className={cls} data-sq={sq}>
          {col === 0 && <span className="coord rank">{sq[1]}</span>}
          {row === 7 && <span className="coord file">{sq[0]}</span>}
        </div>,
      );
    }

  return (
    <div
      ref={boardRef}
      className={`board${dragFrom ? ' dragging' : ''}`}
      onPointerDown={(e) => (trackPointer(e), onPointerDown(e))}
      onPointerMove={(e) => (trackPointer(e), onPointerMove(e))}
      onPointerUp={onPointerUp}
      onPointerCancel={endDrag}
      onPointerLeave={() => setHover(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="squares">{squares}</div>

      {pieces.map((pc) => {
        const cls = ['piece', pc.square === dragFrom && 'lifted', shaking.has(pc.square) && 'shake', p.popIn?.includes(pc.square) && 'pop-in']
          .filter(Boolean)
          .join(' ');
        return (
          <div key={pc.square + pc.color + pc.type} className={cls} data-sq={pc.square} style={at(pc.square)}>
            <PieceArt color={pc.color} type={pc.type} />
          </div>
        );
      })}

      {[...targets].map(([sq, kind]) =>
        kind === 'recapture' && !dragFrom ? null : (
          <div key={sq} className={kind === 'move' ? 'hint dot' : kind === 'capture' ? 'hint ring' : 'hint ring recapture'} style={at(sq)} />
        ),
      )}

      {p.flashes.map((f) => (
        <div key={f.id} className={`flash flash-${f.kind}`} style={at(f.square)} />
      ))}

      <Arrows
        arrows={arrows.map((a): Arrow => ({ from: toRC(a.from, p.orientation), to: toRC(a.to, p.orientation) }))}
      />

      {showTag && (
        <div className={`price-tag ${pieceAffordable(tagPiece!.type) ? 'ok' : 'no'}`} style={at(tagSquare!)}>
          <span>{formatCoins(pricing!.priceOf(tagPiece!.type as PieceType))}</span>
        </div>
      )}

      {dragPiece && (
        <div ref={ghostRef} className="ghost">
          <PieceArt color={dragPiece.color} type={dragPiece.type} />
        </div>
      )}

      {promo && (
        <PromotionPicker
          col={toRC(promo.to, p.orientation)[0]}
          color={p.playerColor}
          cost={
            premoving
              ? p.premovePricing && formatCoins(p.premovePricing.priceOf('p'))
              : p.priceOf
                ? formatCoins(p.moves.find((o) => o.move.from === promo.from && o.move.to === promo.to)?.cost ?? 0)
                : undefined
          }
          onPick={(t) => {
            const m = promo;
            setPromo(null);
            if (premoving) onPremove!({ from: m.from, to: m.to, promotion: t, piece: 'p' });
            else p.onMove({ from: m.from, to: m.to, promotion: t }, false);
          }}
          onCancel={() => setPromo(null)}
        />
      )}
      {p.children}
    </div>
  );
}
