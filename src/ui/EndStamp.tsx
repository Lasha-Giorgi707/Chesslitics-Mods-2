import type { Color, EndReason, Outcome } from '../core/types';

const REASON: Record<EndReason, string> = {
  checkmate: 'Checkmate',
  bankrupt: 'Bankrupt',
  debtmate: 'Debt mate',
  stalemate: 'Stalemate',
  repetition: 'Repetition',
  fifty: '50-move rule',
  insufficient: 'Insufficient material',
  resigned: 'Resigned',
  eaten: 'Eaten by Verity',
  'king-captured': 'King captured',
};

export function EndStamp({ outcome, player, onRematch, onMenu }: { outcome: Outcome; player: Color; onRematch: () => void; onMenu: () => void }) {
  const result = outcome.winner === null ? 'draw' : outcome.winner === player ? 'win' : 'lose';
  const title = result === 'draw' ? 'DRAW' : result === 'win' ? 'YOU WIN' : 'YOU LOSE';
  const stamp = outcome.reason === 'debtmate' ? 'DEBT MATE' : outcome.reason === 'bankrupt' ? 'BANKRUPT' : null;
  return (
    <div className="end-backdrop" onPointerDown={(e) => e.stopPropagation()}>
      <div className={`end-stamp ${result}`} role="dialog" aria-label={title}>
        {stamp && <div className="end-big-stamp">{stamp}</div>}
        <div className="end-title">{title}</div>
        <div className="end-reason">{stamp ? (outcome.winner === player ? 'They can’t afford a move' : 'You can’t afford a move') : REASON[outcome.reason]}</div>
        <div className="end-actions">
          <button className="btn btn-gold" onClick={onRematch} autoFocus>
            Rematch
          </button>
          <button className="btn" onClick={onMenu}>
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}
