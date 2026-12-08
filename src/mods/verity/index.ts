import { turnOf } from '../../core/chess';
import type { ModModule } from '../../core/types';
import { chooseVerityMove } from './bot';
import { applyMove, initialState, legalMoves, outcome, resign, toEngineFen, type VerityEvent, type VerityInit, type VerityState } from './rules';

export const verityMod: ModModule<VerityState, VerityInit, VerityEvent> = {
  id: 'verity',
  title: 'Chess, but Verity helps me',
  initialState,
  sideToMove: (s) => turnOf(s.fen),
  legalMoves,
  applyMove,
  outcome,
  resign,
  toEngineFen,
  chooseBotMove: chooseVerityMove,
};
