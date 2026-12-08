// Middle-right panel: Verity's portrait with his speech bubble, and the tear-off calendar.
import { useEffect, useRef, useState } from 'react';
import { MOVES_PER_DAY, type VerityMode } from './rules';
import { VerityArt } from './VerityArt';

interface Props {
  mode: VerityMode;
  /** What the player sees (switches at the mutation moment, a beat after the rules do). */
  mutated: boolean;
  day: number;
  moveInDay: number;
  moveNumber: number;
  bubble: { id: number; text: string } | null;
  compact: boolean;
}

function Moon() {
  return (
    <svg className="cal-moon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" fill="currentColor" />
    </svg>
  );
}

function Page({ title, sub, moveInDay, moveNumber, endless, night }: { title: string; sub: string; moveInDay: number; moveNumber: number; endless: boolean; night: boolean }) {
  return (
    <>
      <div className="cal-head">
        {night && <Moon />}
        <span>{title}</span>
      </div>
      <div className="cal-body">
        {endless ? (
          <>
            <div className="cal-big">{moveNumber}</div>
            <div className="cal-big-label">MOVE</div>
          </>
        ) : (
          <div className="cal-sub">{sub}</div>
        )}
        {!endless && (
          <div className="cal-grid" aria-hidden="true">
            {Array.from({ length: MOVES_PER_DAY }, (_, i) => (
              <span key={i} className={i + 1 < moveInDay ? 'done' : i + 1 === moveInDay ? 'now' : ''}>
                {i + 1}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function VerityPanel({ mode, mutated, day, moveInDay, moveNumber, bubble, compact }: Props) {
  const endless = mode === 'hungry';
  const pageFor = (d: number, inDay: number, night: boolean) => ({
    title: endless ? 'DAY ∞' : `DAY ${d}`,
    sub: endless ? `Move ${moveNumber}` : `Move ${Math.min(inDay, MOVES_PER_DAY)} of ${MOVES_PER_DAY}`,
    moveInDay: inDay,
    moveNumber,
    endless,
    night,
  });
  const page = pageFor(day, moveInDay, mutated);

  // When the day changes, the finished page (all five moves crossed off) tears off on top of the new one.
  const prev = useRef({ day, night: mutated });
  const [torn, setTorn] = useState<{ key: number; page: typeof page } | null>(null);
  useEffect(() => {
    if (!endless && day > prev.current.day) setTorn({ key: day, page: pageFor(prev.current.day, MOVES_PER_DAY + 1, prev.current.night) });
    prev.current = { day, night: mutated };
  }, [day]);

  const status = mutated ? 'Mutated' : 'Friendly';
  return (
    <section className={`verity-panel${compact ? ' compact' : ''}${mutated ? ' night' : ''}`} aria-label="Verity">
      <div className="vp-friend">
        <div className="vp-bubble-slot" aria-live="polite">
          {bubble && (
            <div key={bubble.id} className="vp-bubble">
              {bubble.text}
            </div>
          )}
        </div>
        <div className="vp-portrait">
          <VerityArt mutated={mutated} talks />
        </div>
        <div className="vp-name">
          Verity <span className={`vp-status ${mutated ? 'bad' : 'good'}`}>{status}</span>
        </div>
      </div>
      <div className="vp-calendar" aria-label={`${page.title}, ${page.sub}`}>
        <div className="cal-rings" aria-hidden="true">
          <i />
          <i />
        </div>
        <div className="cal-page">
          <Page {...page} />
        </div>
        {torn && (
          <div key={torn.key} className="cal-page torn" onAnimationEnd={() => setTorn(null)} aria-hidden="true">
            <Page {...torn.page} />
          </div>
        )}
      </div>
    </section>
  );
}
