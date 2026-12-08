// Runs Maia-2 off the main thread so phones never freeze while the bot "thinks".
import * as ort from 'onnxruntime-web/wasm';

export type WorkerIn =
  | { type: 'init'; modelUrl: string }
  | { type: 'run'; id: number; board: Float32Array; selfElo: number; oppoElo: number };
export type WorkerOut =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'error'; id?: number; message: string }
  | { type: 'result'; id: number; logits: Float32Array };

let session: Promise<ort.InferenceSession> | null = null;
const post = (m: WorkerOut, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

/** Downloads the model, reporting progress so the UI can show a loading bar on the first visit. */
async function fetchModel(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`model download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    post({ type: 'progress', loaded, total });
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

self.onmessage = async (e: MessageEvent<WorkerIn>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    ort.env.wasm.numThreads = 1; // no SharedArrayBuffer needed (no cross-origin isolation)
    ort.env.wasm.proxy = false;
    // The ORT .wasm is referenced from the bundle itself, so Vite emits it as a hashed /static/ file.
    session = fetchModel(msg.modelUrl).then((bytes) =>
      ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }),
    );
    try {
      await session;
      post({ type: 'ready' });
    } catch (err) {
      post({ type: 'error', message: (err as Error).message });
    }
    return;
  }
  try {
    const s = await session!;
    const out = await s.run({
      boards: new ort.Tensor('float32', msg.board, [1, 18, 8, 8]),
      elo_self: new ort.Tensor('int64', BigInt64Array.from([BigInt(msg.selfElo)]), [1]),
      elo_oppo: new ort.Tensor('int64', BigInt64Array.from([BigInt(msg.oppoElo)]), [1]),
    });
    const logits = new Float32Array(out.logits_move.data as Float32Array);
    post({ type: 'result', id: msg.id, logits }, [logits.buffer]);
  } catch (err) {
    post({ type: 'error', id: msg.id, message: (err as Error).message });
  }
};
