// Game controller for one No Nut November game: the player (always White, with Gigachad) vs Goontin.
// It replays the referee's events as animations and sounds; it never re-derives rules itself.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../../audio/sound';
import type { SoundName } from '../../assets';
import type { Move, Square } from '../../core/types';
import type { AppEngines } from '../../engine/engines';
import type { BoardMoveOption, Flash, MoveAnim } from '../../ui/Board';
import type { Premove } from '../../ui/premove';
import { nnnMod } from '.';
import { GOONTIN } from './bot';
import { sqName } from './engine';
import { calendarPage, checkSquare, gigachadSquare, legalMoves, nextPremove, piecesOf, PLAYER, playerMoveSquares, type NnnEvent, type NnnState } from './rules';

/** How long the big gold "FUMBLED" stays up. */
const FUMBLED_MS = 800;
/** The fumble lands right after Gigachad does (his slide takes ~170 ms). */
const LAND_MS = 180;

export interface FumbleFx {
  id: number;
  square: Square;
}

let uid = 1;

/** `startFen`: dev-only test positions (see NnnGameScreen). */
export function useNnnGame(engines: AppEngines | null, startFen?: string) {
  const [game, setGameState] = useState<NnnState>(() => nnnMod.initialState(startFen));
  const gameRef = useRef(game);
  const setGame = (s: NnnState) => ((gameRef.current = s), setGameState(s));

  const outcome = useMemo(() => nnnMod.outcome(game), [game]);
  const derived = useMemo(() => {
    const playerTurn = !outcome && game.pos.turn === PLAYER;
    const moves = playerTurn ? legalMoves(game) : [];
    return {
      playerTurn,
      /** Legal moves as the board wants them (squares as names). */
      moves: moves.map(
        (m): BoardMoveOption => ({ move: { from: sqName(m.from), to: sqName(m.to), promotion: m.promotion, captured: m.captured }, affordable: true, cost: 0 }),
      ),
      pieces: piecesOf(game.pos),
      check: outcome?.reason === 'checkmate' || !outcome ? checkSquare(game) : null,
      lastMove: game.lastMove ? { from: sqName(game.lastMove.from), to: sqName(game.lastMove.to) } : null,
      gigachad: gigachadSquare(game.pos),
      page: calendarPage(game.pos.fullmove),
    };
  }, [game, outcome]);

  const [stamp, setStamp] = useState(false);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [anim, setAnim] = useState<MoveAnim | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [fumbles, setFumbles] = useState<FumbleFx[]>([]);
  const [fumbledText, setFumbledText] = useState<number | null>(null);
  /** Bumps when December starts, to replay the zone-growth pulse. */
  const [decemberPulse, setDecemberPulse] = useState(0);
  const [premoves, setPremoves] = useState<Premove[]>([]);

  // Every timer is tied to this mount; unmounting (rematch/menu) cancels everything.
  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const showToast = useCallback((text: string) => {
    const t = { id: uid++, text };
    setToast(t);
    later(1600, () => setToast((cur) => (cur?.id === t.id ? null : cur)));
  }, []);

  const flash = (square: Square, kind: Flash['kind'], ms: number) => {
    const f = { id: uid++, square, kind };
    setFlashes((x) => [...x, f]);
    later(ms, () => setFlashes((x) => x.filter((y) => y.id !== f.id)));
  };

  useEffect(() => void sound.play('game-start'), []);

  // Game over: end sound, then the stamp.
  useEffect(() => {
    if (!outcome) return;
    if (outcome.reason !== 'checkmate') later(outcome.reason === 'resigned' ? 0 : 260, () => void sound.play('game-end'));
    later(400, () => setStamp(true));
  }, [outcome]);

  const replay = (events: NnnEvent[]) => {
    for (const e of events) {
      if (e.type === 'fumble') {
        const fx = { id: uid++, square: e.square };
        setFumbles((f) => [...f, fx]);
        later(900, () => setFumbles((f) => f.filter((x) => x.id !== fx.id)));
        later(LAND_MS, () => {
          flash(e.square, 'gold', 650);
          void sound.play('fumble');
          const id = uid++;
          setFumbledText(id);
          later(FUMBLED_MS, () => setFumbledText((cur) => (cur === id ? null : cur)));
        });
      } else if (e.type === 'december') {
        later(350, () => {
          setDecemberPulse((n) => n + 1);
          showToast('December! Fumble zone grows');
        });
      }
    }
  };

  /** `premove`: the piece is already drawn on its new square, so nothing slides. */
  const play = (req: Move, dragged: boolean, premove = false) => {
    const { state, events } = nnnMod.applyMove(gameRef.current, req);
    const m = state.lastMove!;
    const animMoves = dragged || premove ? [] : [{ from: sqName(m.from), to: sqName(m.to) }];
    if (m.rook && !premove) animMoves.push({ from: sqName(m.rook.from), to: sqName(m.rook.to) });
    if (animMoves.length) setAnim({ key: uid++, moves: animMoves });
    setGame(state);
    replay(events);

    const self = m.color === PLAYER;
    const o = nnnMod.outcome(state);
    let s: SoundName;
    if (o?.reason === 'checkmate') s = 'mate';
    else if (events.some((e) => e.type === 'check')) s = self ? 'check-self' : 'check-opponent';
    else if (m.castle) s = self ? 'castle-self' : 'castle-opponent';
    else if (m.captured) s = self ? 'capture-self' : 'capture-opponent';
    else s = self ? 'move-self' : 'move-opponent';
    void sound.play(s);
  };

  // Bot turn. Goontin waits until Maia has loaded; if it failed to load he plays the fallback search.
  const maiaReady = !!engines?.maia;
  useEffect(() => {
    if (outcome || game.pos.turn === PLAYER || !engines) return;
    let cancelled = false;
    nnnMod
      .chooseBotMove(game, engines, null as never, { minThinkMs: GOONTIN.minThinkMs, maxThinkMs: GOONTIN.maxThinkMs })
      .then((m) => !cancelled && play(m, false))
      .catch((err) => console.error('[bot] failed to move', err));
    return () => {
      cancelled = true;
    };
  }, [game, outcome, engines]);

  const playerMove = (m: Move, dragged: boolean) => {
    if (derived.playerTurn) play(m, dragged);
  };

  // ---- premoves: checked against the real rules when they would play. If the first one is no longer
  // legal (Gigachad was captured, a square changed…), the whole queue is cancelled with a toast.
  const addPremove = (m: Premove) => {
    if (!outcome && !derived.playerTurn) setPremoves((q) => [...q, m]);
  };
  const clearPremoves = () => setPremoves([]);
  useEffect(() => {
    if (outcome) return setPremoves([]);
    if (!derived.playerTurn || !premoves.length) return;
    const step = nextPremove(game, premoves);
    if (step.cancelled) {
      setPremoves([]);
      showToast('Premove cancelled');
      return;
    }
    const t = window.setTimeout(() => {
      setPremoves(premoves.slice(1));
      play(step.play!, true, true);
    }, 100);
    return () => clearTimeout(t);
  }, [game, outcome]);

  const resign = () => {
    if (!outcome) setGame(nnnMod.resign(gameRef.current, PLAYER));
  };

  return {
    game,
    outcome,
    stamp,
    flashes,
    anim,
    toast,
    fumbles,
    fumbledText,
    decemberPulse,
    maiaReady,
    ...derived,
    /** Legal destinations of the piece on `from` right now (for the zone hint). */
    destinations: (from: Square) => playerMoveSquares(game, from),
    playerMove,
    resign,
    premoves,
    addPremove,
    clearPremoves,
  };
}
