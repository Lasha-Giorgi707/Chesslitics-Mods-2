import type { BotConfig, Color } from '../core/types';
import type { AppEngines } from '../engine/engines';
import { InflationPanel, Wallet, type WalletView } from '../mods/inflation/InflationPanel';
import { priceTenths } from '../mods/inflation/rules';
import { useInflationGame } from '../mods/inflation/useInflationGame';
import { Board } from './Board';
import { EndStamp } from './EndStamp';
import { FxLayer } from './FxLayer';
import { GameShell } from './GameShell';
import { useCanHover } from './hooks';
import { Toast } from './Toast';

interface Props {
  bot: BotConfig;
  playerColor: Color;
  engines: AppEngines | null;
  onRematch: () => void;
  onMenu: () => void;
}

/** "Chess, but there's inflation" game screen. */
export function GameScreen({ bot, playerColor, engines, onRematch, onMenu }: Props) {
  const g = useInflationGame(bot, playerColor, engines);
  const canHover = useCanHover();
  const { botColor } = g;

  const wallet = (color: Color, avatar: string, label: string): WalletView => ({
    color,
    avatar,
    label,
    value: g.display[color],
    start: g.game.startWallets[color],
    deltas: g.deltas.filter((d) => d.color === color),
    draining: g.drained === color,
  });

  return (
    <GameShell
      opponent={{ name: bot.name, rating: bot.rating, avatar: bot.avatar }}
      inProgress={!g.outcome}
      onResign={g.resign}
      onMenu={onMenu}
      board={(clearSignal) => (
        <Board
          fen={g.game.fen}
          orientation={playerColor}
          playerColor={playerColor}
          interactive={g.playerTurn}
          moves={g.moves}
          wallet={g.game.wallets[playerColor]}
          priceOf={(t) => priceTenths(t, g.game.n)}
          lastMove={g.game.lastMove}
          checkSquare={g.check}
          flashes={g.flashes}
          anim={g.anim}
          canHover={canHover}
          gameOver={!!g.outcome}
          clearSignal={clearSignal}
          onMove={g.playerMove}
          onCantAfford={g.cantAfford}
          premoves={g.premoves}
          onPremove={g.addPremove}
          onClearPremoves={g.clearPremoves}
          premovePricing={g.premovePricing}
        >
          {g.drained && <div className="board-tint" />}
          <Toast toast={g.toast} />
          {g.stamp && g.outcome && <EndStamp outcome={g.outcome} player={playerColor} onRematch={onRematch} onMenu={onMenu} />}
        </Board>
      )}
      panel={(compact) => (
        <InflationPanel
          n={g.game.n}
          moveNumber={g.moveNumber}
          compact={compact}
          wallets={[wallet(botColor, bot.avatar, bot.name), wallet(playerColor, 'player', 'You')]}
        />
      )}
      cardExtra={(who) => <Wallet w={who === 'opp' ? wallet(botColor, bot.avatar, bot.name) : wallet(playerColor, 'player', 'You')} inline />}
      fx={(host) => <FxLayer coins={g.coins} host={host} />}
    />
  );
}
