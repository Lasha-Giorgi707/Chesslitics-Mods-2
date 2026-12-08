// Boots the engines the bots need. Each kind is booted once, when a mod that needs it is opened.
import type { BotConfig } from '../core/types';
import { EngineService, EngineVersionError } from './EngineService';
import { MaiaService } from './maia/MaiaService';
import { startWorkerRunner } from './maia/workerRunner';
import { workerTransport } from './workerTransport';

export interface AppEngines {
  maia?: MaiaService;
  stockfish?: EngineService;
}

export type EngineKind = keyof AppEngines;

/** `onProgress` reports the Maia model download (0..1); Stockfish is small and loads at once. */
export async function bootEngine(kind: EngineKind, onProgress?: (fraction: number) => void): Promise<AppEngines> {
  if (kind === 'maia') {
    try {
      return { maia: new MaiaService(await startWorkerRunner(onProgress)) };
    } catch (e) {
      throw new Error(`Maia-2 failed to load (${(e as Error).message}).`);
    }
  }
  const sf = new EngineService(workerTransport);
  try {
    await sf.start();
    return { stockfish: sf };
  } catch (e) {
    throw e instanceof EngineVersionError ? e : new Error(`Stockfish failed to start (${(e as Error).message}).`);
  }
}

export async function bootEngines(bots: BotConfig[]): Promise<AppEngines> {
  const kinds = [...new Set(bots.map((b) => b.brain.kind))];
  return Object.assign({}, ...(await Promise.all(kinds.map((k) => bootEngine(k)))));
}

export function disposeEngines(e: AppEngines): void {
  e.maia?.dispose();
  e.stockfish?.terminate();
}
