import type { Color } from '../../core/types';
import type { AppEngines } from '../../engine/engines';
import { Board } from '../../ui/Board';
import { EndStamp } from '../../ui/EndStamp';
import { GameShell } from '../../ui/GameShell';
import { useCanHover } from '../../ui/hooks';
import { Toast } from '../../ui/Toast';
import { STOCKFISH_BOT } from './bot';
import type { VerityMode } from './rules';
import { useVerityGame } from './useVerityGame';
import { VerityLayer } from './VerityLayer';
import { VerityPanel } from './VerityPanel';

interface Props {
  mode: VerityMode;
  playerColor: Color;
  engines: AppEngines | null;
  onRematch: () => void;
  onMenu: () => void;
}

/** "Chess, but Verity helps me" game screen. */
export function VerityGameScreen({ mode, playerColor, engines, onRematch, onMenu }: Props) {
  const g = useVerityGame(mode, playerColor, engines);
  const canHover = useCanHover();
  const over = !!g.outcome;

  return (
    <GameShell
      opponent={{ name: STOCKFISH_BOT.name, rating: STOCKFISH_BOT.rating, avatar: STOCKFISH_BOT.avatar }}
      inProgress={!over}
      onResign={g.resign}
      onMenu={onMenu}
      className={g.shake ? 'verity-shake' : ''}
      board={(clearSignal) => (
        <Board
          fen={g.game.fen}
          orientation={playerColor}
          playerColor={playerColor}
          interactive={g.playerTurn}
          moves={g.moves}
          lastMove={g.game.lastMove}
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
        >
          <VerityLayer
            orientation={playerColor}
            verity={g.game.verity}
            mutated={g.looksMutated}
            hint={over ? null : g.hint}
            target={g.target}
            ghosts={g.ghosts}
            blood={g.blood}
          />
          <Toast toast={g.toast} />
          {g.stamp && g.outcome && <EndStamp outcome={g.outcome} player={playerColor} onRematch={onRematch} onMenu={onMenu} />}
        </Board>
      )}
      panel={(compact) => (
        <VerityPanel
          mode={mode}
          mutated={g.looksMutated}
          day={g.calendar.day}
          moveInDay={g.calendar.moveInDay}
          moveNumber={g.calendar.moveNumber}
          bubble={g.bubble}
          compact={compact}
        />
      )}
    />
  );
}
