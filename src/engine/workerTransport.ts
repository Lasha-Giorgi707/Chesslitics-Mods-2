// Browser transport: Stockfish runs in a Web Worker served from our own origin.
import type { EngineTransport } from './EngineService';

export const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
/** Written by scripts/copy-engine.mjs next to the engine. */
export const ENGINE_LICENSE_URL = `${import.meta.env.BASE_URL}engine/COPYING-stockfish.txt`;

export function workerTransport(): EngineTransport {
  const worker = new Worker(ENGINE_URL);
  let cb: (line: string) => void = () => {};
  worker.onmessage = (e: MessageEvent) => {
    if (typeof e.data !== 'string') return;
    for (const line of e.data.split('\n')) if (line) cb(line);
  };
  worker.onerror = (e) => console.error('[engine] worker error', e.message);
  return {
    send: (cmd) => worker.postMessage(cmd),
    onLine: (f) => (cb = f),
    terminate: () => worker.terminate(),
  };
}
