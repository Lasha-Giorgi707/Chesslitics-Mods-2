// Game controller for one Verity game against Stockfish. Each turn is shown in two beats: the chess
// move, then (a moment later) Verity's reaction. It replays the referee's events as effects and
// sounds; it never re-derives rules itself.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../../audio/sound';
import type { SoundName } from '../../assets';
import { inCheck, kingSquare, other, sameMove, turnOf } from '../../core/chess';
import type { Color, Move, Square } from '../../core/types';
import type { AppEngines } from '../../engine/engines';
import type { Flash, MoveAnim } from '../../ui/Board';
import type { Premove } from '../../ui/premove';
import type { MoveOption } from '../../mods/inflation/rules';
import { verityMod } from '.';
import { STOCKFISH_BOT, findHint } from './bot';
import { LINES, lineId, makePicker, voiceName, type Pool } from './lines';
import { calendarDay, legalMoves, monsterTarget, playMove, resolveVerity, type VerityEvent, type VerityMode, type VerityState } from './rules';
import type { EatenGhost } from './VerityLayer';

/** How likely Verity is to comment on everyday moments (big moments always get a line). */
const CHATTY = { capture: 0.55, check: 0.7, castle: 0.6, loss: 0.65, checked: 0.8, ignored: 0.75, eatYours: 0.8, eatTheirs: 0.6, stalk: 0.15 };
/** Pause between a move and Verity's reaction, so the move is seen first. */
const REACT_MS = 380;
const STEP_MS = 260;
const MUTATE_DELAY_MS = 550;

let uid = 1;

export function useVerityGame(mode: VerityMode, playerColor: Color, engines: AppEngines | null) {
  const botColor = other(playerColor);
  const [game, setGameState] = useState<VerityState>(() => verityMod.initialState({ mode, playerColor }));
  const gameRef = useRef(game);
  const setGame = (s: VerityState) => ((gameRef.current = s), setGameState(s));

  const outcome = useMemo(() => verityMod.outcome(game), [game]);
  const derived = useMemo(() => {
    const toMove = turnOf(game.fen);
    const playerTurn = !outcome && !game.pending && toMove === playerColor;
    const moves = playerTurn ? legalMoves(game) : [];
    let check: Square | null = null;
    if (!game.ended && !game.pending) {
      if (inCheck(game.fen)) check = kingSquare(game.fen, toMove);
      // Verity left Stockfish's king hanging: mark it so the player sees they can take it.
      else if (moves.some((m) => m.captured === 'k')) check = kingSquare(game.fen, other(toMove));
    }
    return {
      playerTurn,
      moves: moves.map((move): MoveOption => ({ move, cost: 0, affordable: true })),
      check,
      calendar: calendarDay(game.fen),
    };
  }, [game, outcome]);

  // What the player sees of Verity's phase switches at the mutation moment, a beat after the rules.
  const [looksMutated, setLooksMutated] = useState(game.mutated);
  const target = looksMutated && !outcome && !game.pending ? monsterTarget(game.fen, game.verity) : null;

  const [stamp, setStamp] = useState(false);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [ghosts, setGhosts] = useState<EatenGhost[]>([]);
  const [anim, setAnim] = useState<MoveAnim | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [bubble, setBubble] = useState<{ id: number; text: string } | null>(null);
  const [hint, setHint] = useState<Move | null>(null);
  const [shake, setShake] = useState(false);
  const [blood, setBlood] = useState(false);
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

  // ---- Verity talking. A line comes from a pool (src/mods/verity/lines.ts). Everyday chatter only happens
  // sometimes (`chance`) and never cuts off a line he is still saying; `important` lines always play.
  const pick = useRef(makePicker()).current;
  const bubbleUntil = useRef(0);
  const lastSaid = useRef(0);
  const hideTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    // His voice clips load in the background now, so they play on time later.
    sound.preloadVoices((Object.keys(LINES) as Pool[]).flatMap((p) => LINES[p].map((_, i) => voiceName(lineId(p, i)))));
    return () => (clearTimeout(hideTimer.current), sound.stopVoice());
  }, []);
  const hideBubbleIn = (id: number, ms: number) => {
    clearTimeout(hideTimer.current);
    bubbleUntil.current = Date.now() + ms;
    hideTimer.current = window.setTimeout(() => setBubble((cur) => (cur?.id === id ? null : cur)), ms);
  };
  const say = useCallback((pool: Pool, opts: { important?: boolean; chance?: number } = {}) => {
    if (!opts.important && Date.now() < bubbleUntil.current) return;
    if (Math.random() > (opts.chance ?? 1)) return;
    const line = pick(pool);
    const b = { id: uid++, text: line.text };
    const shown = Date.now();
    const readMs = Math.max(2500, line.text.length * 45);
    setBubble(b);
    hideBubbleIn(b.id, readMs);
    lastSaid.current = b.id;
    sound.stopVoice();
    void sound.playVoice(voiceName(line.id)).then((ms) => {
      if (ms > 0) hideBubbleIn(b.id, Math.max(readMs - (Date.now() - shown), ms + 400));
      // No voice (muted, or not recorded yet): his mouth still moves while the line is new.
      else if (lastSaid.current === b.id) sound.talkFor(Math.min(2600, 400 + line.text.length * 55));
    });
  }, []);
  /** An important line that waits for the current one to finish instead of cutting it off. `still` re-checks
   *  that it is still worth saying when its turn comes. */
  const sayNext = (pool: Pool, still: () => boolean = () => true) => {
    const wait = bubbleUntil.current - Date.now();
    if (wait > 0) later(wait + 150, () => sayNext(pool, still));
    else if (still()) say(pool, { important: true });
  };
  /** The line he has for a hint arrow, by what the hinted move does. */
  const hintPool = (m: Move): Pool => {
    const d = legalMoves(gameRef.current).find((x) => sameMove(x, m));
    if (d?.san.endsWith('#')) return 'hintMate';
    if (d?.captured === 'q') return 'hintQueen';
    if (d?.captured) return 'hintTake';
    if (d?.san.endsWith('+')) return 'hintCheck';
    return 'hintQuiet';
  };
  /** The hint arrow the player was shown this turn, to tell whether they followed it. */
  const hintRef = useRef<Move | null>(null);

  const flash = (square: Square, kind: Flash['kind'], ms: number) => {
    const f = { id: uid++, square, kind };
    setFlashes((x) => [...x, f]);
    later(ms, () => setFlashes((x) => x.filter((y) => y.id !== f.id)));
  };

  useEffect(() => {
    void sound.play('game-start');
    later(500, () => say(mode === 'helps' ? 'greeting' : 'monsterStart', { important: true }));
  }, []);
  useEffect(() => void engines?.stockfish?.newGame(), [engines]);

  // Game over: end sound, then the stamp (after any eating animation has played).
  useEffect(() => {
    if (!outcome) return;
    if (outcome.reason !== 'checkmate') later(outcome.reason === 'resigned' ? 0 : 260, () => void sound.play('game-end'));
    later(outcome.reason === 'eaten' ? 1000 : 400, () => setStamp(true));
    const monster = gameRef.current.mutated;
    const won = outcome.winner === playerColor;
    let pool: Pool;
    if (outcome.reason === 'resigned') pool = monster ? 'resignMonster' : 'resignFriendly';
    else if (outcome.reason === 'eaten') pool = won ? 'ateStockfishKing' : 'ateYourKing';
    else if (outcome.winner === null) pool = 'draw';
    else if (won) pool = monster ? 'playerWinsMonster' : 'playerWins';
    else pool = monster ? 'playerLosesMonster' : 'playerLoses';
    later(outcome.reason === 'eaten' ? 1100 : 500, () => say(pool, { important: true }));
  }, [outcome]);

  const replayVerity = (events: VerityEvent[]) => {
    let t = 0;
    for (const e of events) {
      if (e.type === 'verity-step') {
        later(t, () => {
          void sound.play('verity-rumble');
          say('stalk', { chance: CHATTY.stalk });
        });
        t += STEP_MS; // the sprite glides over via CSS
      }
      else if (e.type === 'verity-eat') {
        const late = e.cause === 'step';
        const ghost: EatenGhost = { id: uid++, square: e.square, color: e.color, type: e.piece, late };
        setGhosts((g) => [...g, ghost]);
        later(late ? 900 : 700, () => setGhosts((g) => g.filter((x) => x.id !== ghost.id)));
        later(late ? t - 80 : t, () => {
          flash(e.square, 'eat', 650);
          void sound.play(e.color === playerColor ? 'capture-opponent' : 'capture-self');
          if (e.cause === 'meal') {
            say('meal', { important: true });
            // The day-2 meal: he's starting to turn (the mutation comes after the day-3 meal).
            if (calendarDay(gameRef.current.fen).day === 3) later(300, () => sayNext('warning'));
          } else if (e.piece === 'k') {
            /* game over: the ending line covers it */
          } else if (e.piece === 'q') say('eatsQueen', { important: true });
          else if (e.color === playerColor) say('eatsYours', { chance: CHATTY.eatYours });
          else say('eatsStockfish', { chance: CHATTY.eatTheirs });
        });
        t += 250;
      } else if (e.type === 'verity-hungry') later(t, () => showToast('Verity is still hungry…'));
      else if (e.type === 'verity-mutate') {
        later(t + MUTATE_DELAY_MS, () => {
          setShake(true);
          setBlood(true);
          setLooksMutated(true);
          showToast('Verity has mutated');
          say('mutate', { important: true });
          later(450, () => setShake(false));
          later(750, () => setBlood(false));
        });
      }
    }
  };

  const resolve = () => {
    const cur = gameRef.current;
    if (!cur.pending || cur.resigned) return;
    const { state, events } = resolveVerity(cur);
    setGame(state);
    replayVerity(events);
  };

  /** `premove`: the piece is already drawn on its new square, so nothing slides. */
  const play = (req: Move, dragged: boolean, premove = false) => {
    const { state, events } = playMove(gameRef.current, req);
    setHint(null);
    const m = state.lastMove!;
    const mover = m.color;
    const animMoves = dragged || premove ? [] : [{ from: m.from, to: m.to }];
    if (m.rookMove && !premove) animMoves.push(m.rookMove);
    if (animMoves.length) setAnim({ key: uid++, moves: animMoves });

    // Verity only reacts sometimes; when he doesn't, don't make anyone wait for him.
    const quiet = state.pending ? resolveVerity(state) : null;
    if (quiet && quiet.events.length === 0) setGame(quiet.state);
    else {
      setGame(state);
      if (state.pending) later(REACT_MS, resolve);
    }

    const self = mover === playerColor;
    const checks = events.some((e) => e.type === 'check');
    // Friendly Verity comments on the chess; the monster only cares about eating (replayVerity).
    const over = m.captured === 'k' || m.san.endsWith('#');
    if (!over && !state.mutated) {
      if (self) {
        const hinted = hintRef.current;
        if (hinted && sameMove(hinted, m)) say('followedHint', { important: true });
        else if (m.captured === 'q') say('playerTakesQueen', { important: true });
        else if (hinted) say('ignoredHint', { important: true, chance: CHATTY.ignored });
        else if (checks) say('playerChecks', { chance: CHATTY.check });
        else if (m.captured) say('playerCaptures', { chance: CHATTY.capture });
        else if (m.castle) say('playerCastles', { chance: CHATTY.castle });
      } else if (m.captured === 'q') say('playerLosesQueen', { important: true });
      else if (checks) say('playerChecked', { chance: CHATTY.checked });
      else if (m.captured) say('playerLosesPiece', { chance: CHATTY.loss });
    }
    hintRef.current = null;

    let s: SoundName;
    if (m.captured === 'k') s = 'mate';
    else if (m.san.endsWith('#')) s = 'mate';
    else if (checks) s = self ? 'check-self' : 'check-opponent';
    else if (m.castle) s = self ? 'castle-self' : 'castle-opponent';
    else if (m.captured) s = self ? 'capture-self' : 'capture-opponent';
    else s = self ? 'move-self' : 'move-opponent';
    void sound.play(s);
  };

  // Bot turn.
  useEffect(() => {
    if (outcome || game.pending || !engines?.stockfish || turnOf(game.fen) !== botColor) return;
    let cancelled = false;
    // ~1 s of Stockfish thinking plus the usual human-feel delay.
    verityMod
      .chooseBotMove(game, engines, STOCKFISH_BOT, { minThinkMs: 1600, maxThinkMs: 2400 })
      .then((m) => !cancelled && play(m, false))
      .catch((err) => console.error('[bot] failed to move', err));
    return () => {
      cancelled = true;
    };
  }, [game, outcome, engines]);

  // Mode A hint arrows on the player's 2nd, 5th, 8th, 11th and 14th moves (not when a premove is about to play).
  useEffect(() => {
    if (!derived.playerTurn || !engines?.stockfish || premoves.length) return;
    let cancelled = false;
    findHint(game, engines.stockfish)
      .then((m) => {
        if (cancelled || !m) return;
        setHint(m);
        hintRef.current = m;
        sayNext(hintPool(m), () => hintRef.current === m);
      })
      .catch((err) => console.error('[hint] failed', err));
    return () => {
      cancelled = true;
    };
  }, [game, derived.playerTurn, engines, premoves.length]);

  const playerMove = (m: Move, dragged: boolean) => {
    if (derived.playerTurn) play(m, dragged);
  };

  // ---- premoves. Your turn starts once Verity has finished reacting; then the first premove plays if
  // it is legal (he may have eaten the piece or be standing on the target). If not, the chain is dropped.
  const addPremove = (m: Premove) => {
    if (!outcome && !derived.playerTurn) setPremoves((q) => [...q, m]);
  };
  const clearPremoves = () => setPremoves([]);
  useEffect(() => {
    if (outcome) return setPremoves([]);
    if (!derived.playerTurn || !premoves.length) return;
    const [next, ...rest] = premoves;
    if (!derived.moves.some((o) => sameMove(o.move, next))) return setPremoves([]);
    const t = window.setTimeout(() => {
      setPremoves(rest);
      play(next, true, true);
    }, 100);
    return () => clearTimeout(t);
  }, [game, outcome]);

  const resign = () => {
    if (!outcome) setGame(verityMod.resign(gameRef.current, playerColor));
  };

  return {
    game,
    botColor,
    outcome,
    stamp,
    flashes,
    ghosts,
    anim,
    toast,
    bubble,
    hint,
    target,
    looksMutated,
    shake,
    blood,
    ...derived,
    playerMove,
    resign,
    premoves,
    addPremove,
    clearPremoves,
  };
}
