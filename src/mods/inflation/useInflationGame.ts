// Game controller / state machine for one inflation game against a bot. Replays referee events
// as UI effects + sounds; it never re-derives money rules itself.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../../audio/sound';
import type { SoundName } from '../../assets';
import { fullmoveNumber, givesCheck, kingSquare, other, sameMove, turnOf } from '../../core/chess';
import type { BotConfig, Color, Move, PieceType, Square } from '../../core/types';
import type { AppEngines } from '../../engine/engines';
import type { Flash, MoveAnim } from '../../ui/Board';
import type { Premove } from '../../ui/premove';
import { inflationMod } from '.';
import { INF, PLAYER_START_COINS, chessMovesWithCost, formatCoins, priceTenths, type Coins, type InflationState } from './rules';

export interface FlyingCoin {
  id: number;
  square: Square;
  color: Color;
  text: string;
}
export interface Delta {
  id: number;
  color: Color;
  text: string;
  kind: 'pay' | 'gain';
}

const COIN_FLIGHT_MS = 600;
let uid = 1;

export function useInflationGame(bot: BotConfig, playerColor: Color, engines: AppEngines | null) {
  const botColor = other(playerColor);
  const [game, setGameState] = useState<InflationState>(() =>
    inflationMod.initialState({
      white: playerColor === 'w' ? PLAYER_START_COINS : bot.startingCoins,
      black: playerColor === 'b' ? PLAYER_START_COINS : bot.startingCoins,
    }),
  );
  const gameRef = useRef(game);
  const setGame = (s: InflationState) => ((gameRef.current = s), setGameState(s));

  // Everything rules-related is derived from `game` once per position, not per render.
  const outcome = useMemo(() => inflationMod.outcome(game), [game]);
  const derived = useMemo(() => {
    const toMove = turnOf(game.fen);
    const playerTurn = !outcome && toMove === playerColor;
    return {
      playerTurn,
      moves: playerTurn ? chessMovesWithCost(game) : [],
      check: game.lastMove && givesCheck(game.lastMove) ? kingSquare(game.fen, toMove) : null,
      moveNumber: fullmoveNumber(game.fen),
    };
  }, [game, outcome]);

  const [display, setDisplay] = useState<Record<Color, Coins>>(() => ({ ...game.wallets }));
  const [stamp, setStamp] = useState(false);
  const [drained, setDrained] = useState<Color | null>(null);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [coins, setCoins] = useState<FlyingCoin[]>([]);
  const [deltas, setDeltas] = useState<Delta[]>([]);
  const [anim, setAnim] = useState<MoveAnim | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [premoves, setPremoves] = useState<Premove[]>([]);

  // Every timer is tied to this mount; unmounting (rematch/menu) cancels everything.
  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => void sound.play('game-start'), []);
  useEffect(() => void engines?.stockfish?.newGame(), [engines]);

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

  const addDelta = (d: Omit<Delta, 'id'>) => {
    const full = { ...d, id: uid++ };
    setDeltas((x) => [...x, full]);
    later(1100, () => setDeltas((x) => x.filter((y) => y.id !== full.id)));
  };

  // Game over: end sound, bankruptcy drain, then the stamp.
  useEffect(() => {
    if (!outcome) return;
    if (outcome.reason !== 'checkmate') later(outcome.reason === 'resigned' ? 0 : 260, () => void sound.play('game-end'));
    if ((outcome.reason === 'bankrupt' || outcome.reason === 'debtmate') && outcome.winner) {
      const loser = other(outcome.winner);
      later(250, () => {
        setDrained(loser);
        setDisplay((d) => ({ ...d, [loser]: 0 }));
      });
      later(1150, () => setStamp(true));
    } else later(400, () => setStamp(true));
  }, [outcome]);

  /** `premove`: the piece is already drawn on its new square, so nothing slides. */
  const play = (req: Move, dragged: boolean, premove = false) => {
    const { state, events } = inflationMod.applyMove(gameRef.current, req);
    setGame(state);
    const m = state.lastMove!;
    const mover = m.color;

    const animMoves = dragged || premove ? [] : [{ from: m.from, to: m.to }];
    if (m.rookMove && !premove) animMoves.push(m.rookMove);
    if (animMoves.length) setAnim({ key: uid++, moves: animMoves });

    for (const e of events) {
      if (e.type === 'pay') {
        setDisplay((d) => ({ ...d, [mover]: e.balance }));
        addDelta({ color: mover, text: `−${formatCoins(e.amount)}`, kind: 'pay' });
      } else if (e.type === 'payout') {
        flash(e.square, 'gold', 700);
        const coin = { id: uid++, square: e.square, color: mover, text: `+${formatCoins(e.amount)}` };
        setCoins((c) => [...c, coin]);
        later(COIN_FLIGHT_MS, () => {
          setCoins((c) => c.filter((x) => x.id !== coin.id));
          setDisplay((d) => ({ ...d, [mover]: e.balance }));
          if (e.balance !== INF) addDelta({ color: mover, text: coin.text, kind: 'gain' });
        });
      }
    }

    const self = mover === playerColor;
    let s: SoundName;
    if (m.san.endsWith('#')) s = 'mate';
    else if (events.some((e) => e.type === 'check')) s = self ? 'check-self' : 'check-opponent';
    else if (m.castle) s = self ? 'castle-self' : 'castle-opponent';
    else if (m.captured) s = self ? 'capture-self' : 'capture-opponent';
    else s = self ? 'move-self' : 'move-opponent';
    void sound.play(s);
  };

  // Bot turn.
  useEffect(() => {
    if (outcome || !engines || turnOf(game.fen) !== botColor) return;
    let cancelled = false;
    inflationMod
      .chooseBotMove(game, engines, bot, { minThinkMs: 600, maxThinkMs: 1400 })
      .then((m) => !cancelled && play(m, false))
      .catch((err) => console.error('[bot] failed to move', err));
    return () => {
      cancelled = true;
    };
  }, [game.fen, outcome, engines]);

  const playerMove = (m: Move, dragged: boolean) => {
    if (derived.playerTurn) play(m, dragged);
  };

  // ---- premoves
  // The k-th queued premove is played k player-turns from now. Prices step up after Black's move, so
  // its price is known now: n + k, plus 1 if the bot (Black) still has to move first.
  const premoveN = (k: number) => game.n + k + (playerColor === 'w' ? 1 : 0);
  // Inflation boards only hold normal pieces (no Gigachad), so a premove's piece is always a PieceType.
  const premoveCost = (list: Premove[]) => list.reduce((sum, m, k) => sum + priceTenths(m.piece as PieceType, premoveN(k)), 0);
  const walletAfterPremoves = (game.wallets[playerColor] as number) - premoveCost(premoves);
  const premovePricing = { wallet: walletAfterPremoves, priceOf: (t: PieceType) => priceTenths(t, premoveN(premoves.length)) };

  const addPremove = (m: Premove) => {
    if (outcome || derived.playerTurn) return;
    // Captures might pay out later, but only coins you already have are counted.
    if (walletAfterPremoves < premovePricing.priceOf(m.piece as PieceType)) return cantAfford(m.from);
    setPremoves((q) => [...q, m]);
  };
  const clearPremoves = () => setPremoves([]);

  // When the player's turn starts, play the first premove if it's legal and affordable now; otherwise
  // drop the whole chain. The piece is already drawn on its new square, so there's no slide animation.
  useEffect(() => {
    if (outcome) return setPremoves([]);
    if (!derived.playerTurn || !premoves.length) return;
    const [next, ...rest] = premoves;
    const ok = derived.moves.some((o) => o.affordable && sameMove(o.move, next));
    if (!ok) return setPremoves([]);
    const t = window.setTimeout(() => {
      setPremoves(rest);
      play(next, true, true);
    }, 100);
    return () => clearTimeout(t);
  }, [game, outcome]);

  const cantAfford = (sq: Square) => {
    flash(sq, 'red', 450);
    showToast('Can’t afford it');
  };

  const resign = () => {
    if (!outcome) setGame(inflationMod.resign(gameRef.current, playerColor));
  };

  return {
    game,
    botColor,
    display,
    outcome,
    stamp,
    drained,
    flashes,
    coins,
    deltas,
    anim,
    toast,
    ...derived,
    playerMove,
    cantAfford,
    premoves,
    premovePricing,
    addPremove,
    clearPremoves,
    resign,
  };
}
