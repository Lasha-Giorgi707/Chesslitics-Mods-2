// No Nut November's start screen: what the mode is, who you play, and a Start game button. Same layout as
// the other games' menus (src/ui/Menu.tsx, VerityMenu.tsx).
import { sound } from '../../audio/sound';
import { Avatar, PieceArt } from '../../ui/Art';
import { useMuted } from '../../ui/hooks';
import { WakingLock } from '../../ui/WakingOverlay';
import { GOONTIN } from './bot';
import { DECEMBER_MOVE } from './engine';

const RULES: { title: string; text: string }[] = [
  { title: 'Gigachad', text: 'You’re White, with Gigachad instead of a queen. He moves and captures like a rook.' },
  { title: 'The fumble zone', text: 'After each Gigachad move, the closest enemy queen next to him is fumbled into a pawn.' },
  { title: 'December 1st', text: `From move ${DECEMBER_MOVE} the zone grows to 2 squares around him.` },
];

export function NnnMenu(p: {
  onStart: () => void;
  onBack: () => void;
  /** Goontin's brain download progress 0..1, null when ready. */
  loading: number | null;
  loadError: string | null;
}) {
  const muted = useMuted();
  return (
    <main className="menu nnn-menu">
      <button className="ctl menu-back" onClick={p.onBack}>
        ← All games
      </button>
      <button className="ctl menu-sound" onClick={() => sound.toggle()} aria-pressed={!muted}>
        {muted ? 'Sound off' : 'Sound on'}
      </button>
      <header className="menu-head">
        <div className="nnn-menu-logo" aria-hidden="true">
          <PieceArt color="w" type="g" />
        </div>
        <h1>
          Chess, but it’s <span className="nnn-red">No Nut November</span>
        </h1>
        <p className="menu-sub">Goontin has seven queens. Gigachad turns them into pawns, one landing at a time.</p>
        <div className="vm-opponent">
          <Avatar name={GOONTIN.avatar} className="vm-opp-avatar" />
          <span>
            vs {GOONTIN.name} <span className="bot-rating">({GOONTIN.rating})</span>
          </span>
        </div>
      </header>

      <ol className="nnn-rules">
        {RULES.map((r, i) => (
          <li key={r.title} className="nnn-rule-card">
            <span className="nnn-rule-num" aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <div className="nnn-rule-title">{r.title}</div>
              <p className="nnn-rule-text">{r.text}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* Locked until Goontin's brain loads; if it fails he plays a simple backup, so the game opens anyway. */}
      <WakingLock locked={p.loading !== null && !p.loadError} who="Goontin" progress={p.loading} className="nnn-lock">
        <div className="nnn-start">
          <button className="btn btn-red nnn-start-btn" onClick={p.onStart}>
            Start game
          </button>
          {p.loadError && <div className="engine-loading">Goontin’s brain didn’t load, so he’ll play a simple backup.</div>}
        </div>
      </WakingLock>

      <footer className="menu-foot">
        <a href="#licenses">Licenses</a>
      </footer>
    </main>
  );
}
