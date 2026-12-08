import type { ModModule } from '../../core/types';
import { chooseGoontinMove, type NnnMaia } from './bot';
import { toFen, type NMove } from './engine';
import { applyMove, initialState, legalMoves, outcome, resign, sideToMove, type NnnEvent, type NnnState } from './rules';

export const nnnMod: ModModule<NnnState, string | undefined, NnnEvent, NMove> = {
  id: 'nnn',
  title: 'Chess, but it’s No Nut November',
  initialState: (fen) => initialState(fen),
  sideToMove,
  legalMoves,
  applyMove,
  outcome,
  resign,
  toEngineFen: (s) => toFen(s.pos),
  // Goontin needs Maia's policyFor (scores for this mod's own legal moves); without it he falls back.
  chooseBotMove: (s, engines, _bot, opts) => {
    const maia = engines.maia as Partial<NnnMaia> | undefined;
    return chooseGoontinMove(s, maia?.policyFor ? (maia as NnnMaia) : null, opts);
  },
};
