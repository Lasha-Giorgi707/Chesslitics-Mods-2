import { sound } from '../../audio/sound';
import { Avatar } from '../../ui/Art';
import { useMuted } from '../../ui/hooks';
import { WakingLock } from '../../ui/WakingOverlay';
import { STOCKFISH_BOT } from './bot';
import type { VerityMode } from './rules';
import { VerityArt } from './VerityArt';

const MODES: { mode: VerityMode; title: string; lore: string }[] = [
  { mode: 'helps', title: 'Verity helps me', lore: 'Friendly for 3 days: hints and snacks. Then he mutates.' },
  { mode: 'hungry', title: 'Verity is hungry', lore: 'A monster from move 1. He eats the closest piece, yours or Stockfish’s.' },
];

export function VerityMenu(p: { onPick: (m: VerityMode) => void; onBack: () => void; engineError: string | null; loading: boolean }) {
  const muted = useMuted();
  return (
    <main className="menu">
      <button className="ctl menu-back" onClick={p.onBack}>
        ← All games
      </button>
      <button className="ctl menu-sound" onClick={() => sound.toggle()} aria-pressed={!muted}>
        {muted ? 'Sound off' : 'Sound on'}
      </button>
      <header className="menu-head">
        <VerityArt mutated={false} className="menu-logo" />
        <h1>
          Chess, but <span className="verity-yellow">Verity</span> helps me
        </h1>
        <p className="menu-sub">Stockfish can’t see Verity. He lives only on your board.</p>
        <div className="vm-opponent">
          <Avatar name={STOCKFISH_BOT.avatar} className="vm-opp-avatar" />
          <span>
            vs {STOCKFISH_BOT.name} <span className="bot-rating">({STOCKFISH_BOT.rating})</span>, full strength
          </span>
        </div>
      </header>
      {p.engineError && (
        <div className="engine-error" role="alert">
          Engine problem: {p.engineError}
        </div>
      )}
      <WakingLock locked={p.loading} who="Stockfish">
        <div className="bot-cards">
        {MODES.map((m) => (
          <button key={m.mode} className={`bot-card mode-${m.mode}`} onClick={() => p.onPick(m.mode)}>
            <VerityArt mutated={m.mode === 'hungry'} className="bot-avatar" />
            <div className="bot-name">{m.title}</div>
            <p className="bot-lore">{m.lore}</p>
          </button>
        ))}
        </div>
      </WakingLock>
      <footer className="menu-foot">
        <a href="#licenses">Opponent: Stockfish 19</a>
        <span aria-hidden="true">·</span>
        <a href="#licenses">Licenses</a>
      </footer>
    </main>
  );
}
