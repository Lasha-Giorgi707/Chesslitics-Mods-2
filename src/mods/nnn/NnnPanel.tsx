// Middle-right panel (under the board on phones): Gigachad's status, the "Dec 1: zone grows" countdown,
// Goontin's loading bar on the first visit, and the tear-off November/December calendar.
import { useEffect, useRef, useState } from 'react';
import { PieceArt } from '../../ui/Art';
import type { CalendarPage } from './rules';

interface Props {
  page: CalendarPage;
  gigachadAlive: boolean;
  /** Maia download progress 0..1 while Goontin loads, null once ready. */
  loading: number | null;
  loadError: string | null;
  compact: boolean;
}

function Page({ page }: { page: CalendarPage }) {
  return (
    <>
      <div className="cal-head nnn-cal-head">
        <span>{page.month}</span>
      </div>
      <div className="cal-body nnn-cal-body">
        <div className="nnn-cal-day">{page.day}</div>
        <div className="cal-sub">Move {page.move}</div>
      </div>
    </>
  );
}

export function NnnPanel({ page, gigachadAlive, loading, loadError, compact }: Props) {
  // Each full move tears the old page off on top of the new one. Turning to December stamps the new page.
  const prev = useRef(page);
  const [torn, setTorn] = useState<CalendarPage | null>(null);
  const [stamped, setStamped] = useState(false);
  useEffect(() => {
    if (page.move > prev.current.move) {
      setTorn(prev.current);
      if (page.december && !prev.current.december) setStamped(true);
    }
    prev.current = page;
  }, [page.move]);

  const radius = page.december ? 2 : 1;
  const countdown = page.december
    ? 'December: the zone is 2 squares'
    : `${page.movesUntilDecember} ${page.movesUntilDecember === 1 ? 'move' : 'moves'} until December`;

  return (
    <section className={`verity-panel nnn-panel${compact ? ' compact' : ''}`} aria-label="No Nut November">
      <div className="nnn-info">
        <div className="nnn-giga">
          <div className="nnn-portrait">
            <PieceArt color="w" type="g" />
          </div>
          <div className="nnn-giga-text">
            <div className="vp-name nnn-name">
              Gigachad{' '}
              <span className={`vp-status ${gigachadAlive ? 'good' : 'bad'}`}>
                {gigachadAlive ? `Zone ${radius} ${radius === 1 ? 'square' : 'squares'}` : 'Captured'}
              </span>
            </div>
            {!compact && <p className="nnn-rule">Lands next to a queen → fumbles it into a pawn.</p>}
          </div>
        </div>
        <div className={`nnn-countdown${page.december ? ' dec' : ''}`}>
          {!page.december && <strong>Dec 1: zone grows · </strong>}
          {countdown}
        </div>
        {(loading !== null || loadError) && (
          <div className="nnn-loading" role="status">
            {loadError ? (
              <span>Goontin’s brain didn’t load, so he plays a simple backup. ({loadError})</span>
            ) : (
              <>
                <span>Goontin is waking up… {Math.round((loading ?? 0) * 100)}%</span>
                <div className="nnn-bar">
                  <i style={{ width: `${Math.round((loading ?? 0) * 100)}%` }} />
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <div className="vp-calendar" aria-label={`${page.month} ${page.day}, move ${page.move}`}>
        <div className="cal-rings" aria-hidden="true">
          <i />
          <i />
        </div>
        <div key={page.december ? 'dec' : 'nov'} className={`cal-page${page.december && stamped ? ' nnn-stamp' : ''}`}>
          <Page page={page} />
        </div>
        {torn && (
          <div key={torn.move} className="cal-page torn" onAnimationEnd={() => setTorn(null)} aria-hidden="true">
            <Page page={torn} />
          </div>
        )}
      </div>
    </section>
  );
}
