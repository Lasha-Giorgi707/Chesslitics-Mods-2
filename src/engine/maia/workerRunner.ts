// Browser runner: talks to maia.worker.ts. Model + runtime files are served from our own origin.
import type { MaiaRunner } from './MaiaService';
import type { WorkerIn, WorkerOut } from './maia.worker';

export const MAIA_MODEL_URL = `${import.meta.env.BASE_URL}engine/maia2/maia2-blitz.onnx`;
export const MAIA_LICENSE_URL = `${import.meta.env.BASE_URL}engine/maia2/LICENSE-maia2-MIT.txt`;

/**
 * Starts the worker and loads the model. Resolves once Maia is ready to answer.
 * `onProgress` gets 0..1 while the model downloads (the browser caches it after the first visit).
 */
export function startWorkerRunner(onProgress?: (fraction: number) => void): Promise<MaiaRunner> {
  const worker = new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' });
  const pending = new Map<number, { resolve: (l: Float32Array) => void; reject: (e: Error) => void }>();
  let nextId = 1;

  return new Promise((resolveReady, rejectReady) => {
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === 'progress') {
        if (m.total) onProgress?.(Math.min(1, m.loaded / m.total));
      } else if (m.type === 'ready') {
        onProgress?.(1);
        resolveReady({
          run(board, selfElo, oppoElo) {
            const id = nextId++;
            return new Promise((resolve, reject) => {
              pending.set(id, { resolve, reject });
              const msg: WorkerIn = { type: 'run', id, board, selfElo, oppoElo };
              worker.postMessage(msg, [board.buffer]);
            });
          },
          dispose: () => worker.terminate(),
        });
      } else if (m.type === 'result') {
        pending.get(m.id)?.resolve(m.logits);
        pending.delete(m.id);
      } else if (m.id !== undefined) {
        pending.get(m.id)?.reject(new Error(m.message));
        pending.delete(m.id);
      } else rejectReady(new Error(m.message));
    };
    worker.onerror = (e) => rejectReady(new Error(e.message || 'Maia worker failed to start'));
    const init: WorkerIn = { type: 'init', modelUrl: MAIA_MODEL_URL };
    worker.postMessage(init);
  });
}
