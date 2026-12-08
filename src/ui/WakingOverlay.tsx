// Locks a menu's game choices while the bot's engine is still loading ("waking up"): the choices are dimmed
// and inert (no clicks, no keyboard focus), and a panel on top says who is waking up and how far along it is.
// Once `locked` turns false the choices work again and the panel fades away.
import type { ReactNode } from 'react';

export function WakingLock({
  locked,
  who,
  progress = null,
  children,
  className = '',
}: {
  locked: boolean;
  /** Who is waking up, e.g. "the bots", "Stockfish". */
  who: string;
  /** Download progress 0..1 when known; null shows an indeterminate bar. */
  progress?: number | null;
  children: ReactNode;
  className?: string;
}) {
  const pct = progress !== null ? Math.max(0, Math.min(100, Math.round(progress * 100))) : null;
  return (
    <div className={`waking-lock ${locked ? 'is-locked' : ''} ${className}`}>
      <div className="waking-content" inert={locked} aria-disabled={locked || undefined}>
        {children}
      </div>
      {locked && (
        <div className="waking-overlay">
          <div className="waking-panel" role="status" aria-live="polite">
            <span className="spinner waking-spinner" aria-hidden="true" />
            <div className="waking-text">
              <div className="waking-title">
                Waking up {who}…{pct !== null && pct < 100 ? ` ${pct}%` : ''}
              </div>
              <div className="waking-sub">You can start a game once {who === 'the bots' ? 'they’re' : 'he’s'} ready.</div>
              <div className={`waking-bar ${pct === null ? 'indeterminate' : ''}`} aria-hidden="true">
                <span style={pct !== null ? { width: `${Math.max(4, pct)}%` } : undefined} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
