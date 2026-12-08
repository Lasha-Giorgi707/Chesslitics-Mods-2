import { turnOf } from '../../core/chess';
import type { ModModule } from '../../core/types';
import { chooseInflationMove } from './botBrain';
import { applyMove, initialState, legalMoves, outcome, resign, toEngineFen, type InflationInit, type InflationState } from './rules';

export const inflationMod: ModModule<InflationState, InflationInit> = {
  id: 'inflation',
  title: 'Chess, but there’s inflation',
  initialState,
  sideToMove: (s) => turnOf(s.fen),
  legalMoves,
  applyMove,
  outcome,
  resign,
  toEngineFen,
  chooseBotMove: chooseInflationMove,
};
