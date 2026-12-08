// Chess, but there's inflation: bot menu → game. The player is always White (the screen machine that was in App.tsx).
import { useState } from 'react';
import type { BotConfig } from '../core/types';
import type { PlayProps } from '../site/gameLoaders';
import { GameScreen } from '../ui/GameScreen';
import { Menu } from '../ui/Menu';
import { nextGameId, useEngines } from './engineStore';

type Screen = { kind: 'menu' } | { kind: 'game'; bot: BotConfig; id: number };

export default function InflationPlay({ onExit }: PlayProps) {
  const { engines, error, maiaProgress } = useEngines('maia');
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const start = (bot: BotConfig) => setScreen({ kind: 'game', bot, id: nextGameId() });

  switch (screen.kind) {
    case 'menu':
      return (
        <Menu
          engineError={error.maia ?? null}
          loading={!engines.maia && !error.maia}
          progress={maiaProgress}
          onBack={onExit}
          onPick={start}
        />
      );
    case 'game':
      // A game only gets its engines once its own engine is ready; until then the bot waits.
      return (
        <GameScreen
          key={screen.id}
          playerColor="w"
          bot={screen.bot}
          engines={engines.maia ? engines : null}
          onRematch={() => start(screen.bot)}
          onMenu={() => setScreen({ kind: 'menu' })}
        />
      );
  }
}
