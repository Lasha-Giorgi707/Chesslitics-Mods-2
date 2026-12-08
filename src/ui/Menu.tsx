import type { BotConfig } from '../core/types';
import { BOTS } from '../mods/inflation/bots';
import { INF, formatCoins } from '../mods/inflation/rules';
import { sound } from '../audio/sound';
import { Avatar } from './Art';
import { useMuted } from './hooks';
import { WakingLock } from './WakingOverlay';

export function Menu({
  onPick,
  onBack,
  engineError,
  loading,
  progress = null,
}: {
  onPick: (b: BotConfig) => void;
  onBack: () => void;
  engineError: string | null;
  loading: boolean;
  /** Model download progress 0..1 (first visit), if known. */
  progress?: number | null;
}) {
  const muted = useMuted();
  return (
    <main className="menu">
      <button className="ctl menu-back" onClick={onBack}>
        ← All games
      </button>
      <button className="ctl menu-sound" onClick={() => sound.toggle()} aria-pressed={!muted}>
        {muted ? 'Sound off' : 'Sound on'}
      </button>
      <header className="menu-head">
        <Avatar name="player" className="menu-logo" stock />
        <h1>
          Chess, but there’s <span className="gold">inflation</span>
        </h1>
        <p className="menu-sub">Every move costs coins. Prices rise 10% every move. Run out of money and you lose.</p>
      </header>
      {engineError && (
        <div className="engine-error" role="alert">
          Engine problem: {engineError}
        </div>
      )}
      <WakingLock locked={loading} who="the bots" progress={progress}>
        <div className="bot-cards">
        {BOTS.map((b) => (
          <button key={b.id} className="bot-card" onClick={() => onPick(b)}>
            <Avatar name={b.avatar} className="bot-avatar" />
            <div className="bot-name">
              {b.name} <span className="bot-rating">({b.rating})</span>
            </div>
            <div className="bot-coins">
              <span className="coin" aria-hidden="true" />
              {formatCoins(b.startingCoins)}
              <span className="bot-coins-label">{b.startingCoins === INF ? 'infinite treasury' : 'starting coins'}</span>
            </div>
            <p className="bot-lore">{b.lore}</p>
          </button>
        ))}
        </div>
      </WakingLock>
      <footer className="menu-foot">
        <a href="#licenses">Licenses</a>
      </footer>
    </main>
  );
}
