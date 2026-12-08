// Engines for the game routes (moved from App.tsx). Lives only in the lazy game chunks, so site pages never
// boot Stockfish or Maia-2. Each engine boots once, the first time a game that needs it opens, and then
// stays up for the rest of the visit (as before), so going back to a game doesn't boot it again.
import { useEffect, useSyncExternalStore } from 'react';
import { preloadPieces } from '../assets';
import { bootEngine, type AppEngines, type EngineKind } from '../engine/engines';

export interface EngineState {
  engines: AppEngines;
  error: Partial<Record<EngineKind, string>>;
  /** Maia model download progress (0..1) on the first visit; null when not downloading. */
  maiaProgress: number | null;
}

let state: EngineState = { engines: {}, error: {}, maiaProgress: null };
const listeners = new Set<() => void>();
const booting = new Set<EngineKind>();

const set = (patch: (s: EngineState) => Partial<EngineState>) => {
  state = { ...state, ...patch(state) };
  listeners.forEach((l) => l());
};

function ensureEngine(kind: EngineKind): void {
  if (booting.has(kind)) return;
  booting.add(kind);
  bootEngine(kind, kind === 'maia' ? (p) => set(() => ({ maiaProgress: p })) : undefined).then(
    (e) => set((s) => ({ engines: { ...s.engines, ...e } })),
    (e) => set((s) => ({ error: { ...s.error, [kind]: (e as Error).message } })),
  );
}

// Piece art sizes are measured once, the first time any game opens (was main.tsx).
let piecesPreloaded = false;

/** Boots `kind` (once) and returns the shared engine state. */
export function useEngines(kind: EngineKind): EngineState {
  useEffect(() => {
    if (!piecesPreloaded) {
      piecesPreloaded = true;
      void preloadPieces();
    }
    ensureEngine(kind);
  }, [kind]);
  return useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    () => state,
  );
}

let gameSeq = 1;
/** A fresh key per game, so a rematch remounts the game screen. */
export const nextGameId = () => gameSeq++;
