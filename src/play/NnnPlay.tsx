// Chess, but it's No Nut November: start screen → game. One opponent and the player is always White.
import { useState } from 'react';
import { NnnGameScreen } from '../mods/nnn/NnnGameScreen';
import { NnnMenu } from '../mods/nnn/NnnMenu';
import type { PlayProps } from '../site/gameLoaders';
import { nextGameId, useEngines } from './engineStore';

export default function NnnPlay({ onExit }: PlayProps) {
  const { engines, error, maiaProgress } = useEngines('maia');
  /** null: the start screen; otherwise the running game's id. */
  const [id, setId] = useState<number | null>(null);
  const loading = engines.maia ? null : (maiaProgress ?? 0);

  if (id === null) return <NnnMenu onStart={() => setId(nextGameId())} onBack={onExit} loading={loading} loadError={error.maia ?? null} />;

  // If Maia failed to load, Goontin still plays (simple fallback search), so he gets empty engines.
  return (
    <NnnGameScreen
      key={id}
      onRematch={() => setId(nextGameId())}
      onMenu={() => setId(null)}
      engines={engines.maia ? engines : error.maia ? {} : null}
      loading={loading}
      loadError={error.maia ?? null}
    />
  );
}
