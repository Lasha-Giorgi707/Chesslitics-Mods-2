import { useMemo, useState } from 'react';
import type { Square } from '../../core/types';
import type { AppEngines } from '../../engine/engines';
import { Board } from '../../ui/Board';
import { EndStamp } from '../../ui/EndStamp';
import { GameShell } from '../../ui/GameShell';
import { useCanHover } from '../../ui/hooks';
import { applyPremoves, premoveTargets } from '../../ui/premove';
import { Toast } from '../../ui/Toast';
import { GOONTIN } from './bot';
import { placementOf, zoneRadius } from './engine';
import { NnnLayer } from './NnnLayer';
import { NnnPanel } from './NnnPanel';
import { PLAYER, zoneSquares } from './rules';
import { useNnnGame } from './useNnnGame';

interface Props {
  engines: AppEngines | null;
  /** Maia download progress (0..1) while it loads, null when not loading. */
  loading: number | null;
  loadError: string | null;
  onRematch: () => void;
  onMenu: () => void;
}

/** Dev server only: `?fen=<FEN with G for Gigachad>` starts from a test position. */
const DEV_FEN = import.meta.env.DEV ? (new URLSearchParams(window.location.search).get('fen') ?? undefined) : undefined;

/** "Chess, but it's No Nut November" game screen. The player is always White. */

export function NnnGameScreen({ engines, loading, loadError, onRematch, onMenu }: Props) {
  const g = useNnnGame(engines, DEV_FEN);
  const canHover = useCanHover();
  const over = !!g.outcome;
  const [focus, setFocus] = useState<Square | null>(null);
  const [selectedFocus, setSelectedFocus] = useState(false);

  // Zone hint: while Gigachad is selected (or hovered with a mouse), tint the zone around every square he
  // could go to. On the player's turn that's his legal moves; while premoving, his rook lines.
  const hintZone = useMemo(() => {
    // Hover only counts on your turn (after a move the pointer still rests on him); a selection always does.
    if (!focus || over || (!g.playerTurn && !selectedFocus)) return [];
    const shown = applyPremoves(g.pieces, g.premoves);
    if (shown.find((p) => p.square === focus)?.type !== 'g') return [];
    const dests = g.playerTurn ? g.destinations(focus) : premoveTargets(shown, focus, PLAYER);
    const move = g.playerTurn ? g.game.pos.fullmove : g.game.pos.fullmove + 1 + g.premoves.length;
    return [...new Set(dests.flatMap((d) => zoneSquares(d, move)))];
  }, [focus, selectedFocus, g.game, g.premoves, over]);

  return (
    <GameShell
      opponent={{ name: GOONTIN.name, rating: GOONTIN.rating, avatar: GOONTIN.avatar }}
      inProgress={!over}
      onResign={g.resign}
      onMenu={onMenu}
      board={(clearSignal) => (
        <Board
          fen={`${placementOf(g.game.pos.board)} ${g.game.pos.turn} ${g.game.pos.fullmove}`}
          pieces={g.pieces}
          orientation={PLAYER}
          playerColor={PLAYER}
          interactive={g.playerTurn}
          moves={g.moves}
          lastMove={g.lastMove}
          checkSquare={g.check}
          flashes={g.flashes}
          anim={g.anim}
          canHover={canHover}
          gameOver={over}
          clearSignal={clearSignal}
          onMove={g.playerMove}
          premoves={g.premoves}
          onPremove={g.addPremove}
          onClearPremoves={g.clearPremoves}
          onFocusChange={(sq, selected) => (setFocus(sq), setSelectedFocus(selected))}
          popIn={g.fumbles.map((f) => f.square)}
        >
          <NnnLayer
            orientation={PLAYER}
            gigachad={over ? null : g.gigachad}
            radius={zoneRadius(g.game.pos.fullmove)}
            hintZone={hintZone}
            fumbles={g.fumbles}
            fumbledText={g.fumbledText}
            pulse={g.decemberPulse}
          />
          <Toast toast={g.toast} />
          {g.stamp && g.outcome && <EndStamp outcome={g.outcome} player={PLAYER} onRematch={onRematch} onMenu={onMenu} />}
        </Board>
      )}
      panel={(compact) => (
        <NnnPanel page={g.page} gigachadAlive={!!g.gigachad} loading={g.maiaReady ? null : loading} loadError={g.maiaReady ? null : loadError} compact={compact} />
      )}
    />
  );
}
