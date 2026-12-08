// Maia-2 (human-like move prediction) behind a small, transport-agnostic service.
// The runner does the actual inference: a Web Worker in the browser, onnxruntime directly in Node.
import { boardPieces, chessLegalMoves } from '../../core/chess';
import type { MaiaLike } from '../../core/types';
import { validateFen } from '../fenValidate';
import { MOVE_VOCAB, encodeBoard, eloCategory, moveIndex, type MaiaPosition } from './encode';

export interface MaiaRunner {
  /** board: Float32Array(18 × 64); elos are Maia-2 rating categories. Resolves with the move logits. */
  run(board: Float32Array, selfElo: number, oppoElo: number): Promise<Float32Array>;
  dispose(): void;
}

/** A standard-chess FEN as Maia-2 sees it (en passant only when a capture is actually possible). */
export function positionFromFen(fen: string): MaiaPosition {
  const [, turn, castling] = fen.split(' ');
  const ep = chessLegalMoves(fen).find((m) => m.enPassant)?.to ?? null;
  return { pieces: boardPieces(fen), turn: turn as MaiaPosition['turn'], castling, ep };
}

export class MaiaService implements MaiaLike {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly timeoutMs: number;
  private readonly log: (m: string) => void;

  constructor(
    private readonly runner: MaiaRunner,
    opts: { timeoutMs?: number; log?: (m: string) => void } = {},
  ) {
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.log = opts.log ?? ((m) => console.warn(`[maia] ${m}`));
  }

  /** Logits for every legal move of a normal chess position (validated first). Null on any failure. */
  policy(fen: string, selfElo: number, oppoElo: number): Promise<Map<string, number> | null> {
    const check = validateFen(fen);
    if (!check.ok) {
      this.log(`refusing invalid FEN (${check.error}): ${fen}`);
      return Promise.resolve(null);
    }
    const moves = chessLegalMoves(fen).map((m) => m.uci);
    return this.policyFor(positionFromFen(fen), moves, selfElo, oppoElo);
  }

  /**
   * Logits for the given moves (UCI) in any position Maia can encode — for mods with their own rules,
   * which pass their own legal moves. Null on any failure, or if a move isn't in Maia's vocabulary.
   */
  policyFor(pos: MaiaPosition, moves: string[], selfElo: number, oppoElo: number): Promise<Map<string, number> | null> {
    const job = () => this.run(pos, moves, selfElo, oppoElo);
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }

  dispose(): void {
    this.runner.dispose();
  }

  private async run(pos: MaiaPosition, moves: string[], selfElo: number, oppoElo: number): Promise<Map<string, number> | null> {
    let timer = 0 as unknown as ReturnType<typeof setTimeout>;
    try {
      if (!moves.length) throw new Error('no moves to score');
      const black = pos.turn === 'b';
      const index = moves.map((uci) => moveIndex(uci, black));
      const missing = moves.find((_, i) => index[i] < 0);
      if (missing) throw new Error(`move ${missing} is not in Maia's vocabulary`);
      const logits = await Promise.race([
        this.runner.run(encodeBoard(pos), eloCategory(selfElo), eloCategory(oppoElo)),
        new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), this.timeoutMs))),
      ]);
      if (logits.length !== MOVE_VOCAB) throw new Error(`unexpected output size ${logits.length}`);
      return new Map(moves.map((uci, i) => [uci, logits[index[i]]]));
    } catch (e) {
      this.log(`inference failed: ${(e as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
