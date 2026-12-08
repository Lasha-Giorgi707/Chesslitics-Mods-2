// Node runner (tests + simulation only — never imported by the web app). Same model, same runtime.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-web/wasm';
import type { MaiaRunner } from './MaiaService';

export const MAIA_MODEL_PATH = fileURLToPath(new URL('../../../public/engine/maia2/maia2-blitz.onnx', import.meta.url));

export async function createNodeRunner(modelPath = MAIA_MODEL_PATH): Promise<MaiaRunner> {
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(new Uint8Array(readFileSync(modelPath)), { graphOptimizationLevel: 'all' });
  return {
    async run(board, selfElo, oppoElo) {
      const out = await session.run({
        boards: new ort.Tensor('float32', board, [1, 18, 8, 8]),
        elo_self: new ort.Tensor('int64', BigInt64Array.from([BigInt(selfElo)]), [1]),
        elo_oppo: new ort.Tensor('int64', BigInt64Array.from([BigInt(oppoElo)]), [1]),
      });
      return out.logits_move.data as Float32Array;
    },
    dispose: () => void session.release(),
  };
}
