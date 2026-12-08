// Lazy game modules, one per live game. Each import() is its own chunk, so the site pages never load
// game code, Stockfish, Maia-2 or ONNX; they load only when /play/<id> opens.
import type { ComponentType } from 'react';
import type { GameId } from './games';

/** What the site passes to a game: where "Back" / "All games" should go. */
export type PlayProps = { onExit: () => void };
export type GameLoader = () => Promise<{ default: ComponentType<PlayProps> }>;

export const GAME_LOADERS: Partial<Record<GameId, GameLoader>> = {
  inflation: () => import('../play/InflationPlay'),
  verity: () => import('../play/VerityPlay'),
  nnn: () => import('../play/NnnPlay'),
};
