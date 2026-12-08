// Chess, but Verity helps me: mode menu → game. The player is always White (the screen machine that was in App.tsx).
import { useState } from 'react';
import type { VerityMode } from '../mods/verity/rules';
import { VerityGameScreen } from '../mods/verity/VerityGameScreen';
import { VerityMenu } from '../mods/verity/VerityMenu';
import type { PlayProps } from '../site/gameLoaders';
import { nextGameId, useEngines } from './engineStore';

type Screen = { kind: 'menu' } | { kind: 'game'; mode: VerityMode; id: number };

export default function VerityPlay({ onExit }: PlayProps) {
  const { engines, error } = useEngines('stockfish');
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const start = (mode: VerityMode) => setScreen({ kind: 'game', mode, id: nextGameId() });

  switch (screen.kind) {
    case 'menu':
      return (
        <VerityMenu
          engineError={error.stockfish ?? null}
          loading={!engines.stockfish && !error.stockfish}
          onBack={onExit}
          onPick={start}
        />
      );
    case 'game':
      return (
        <VerityGameScreen
          key={screen.id}
          playerColor="w"
          mode={screen.mode}
          engines={engines.stockfish ? engines : null}
          onRematch={() => start(screen.mode)}
          onMenu={() => setScreen({ kind: 'menu' })}
        />
      );
  }
}
