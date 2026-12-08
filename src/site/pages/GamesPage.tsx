import { useState } from 'react';
import { GameCard } from '../GameCard';
import { GAMES, type GameEntry } from '../games';
import { useTitle } from '../ui';

const FILTERS: { id: string; label: string; test: (g: GameEntry) => boolean }[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'free', label: 'Free', test: (g) => g.tier === 'free' },
  { id: 'premium', label: 'Premium', test: (g) => g.tier === 'premium' },
  { id: 'soon', label: 'Coming soon', test: (g) => g.status === 'soon' },
];

export function GamesPage() {
  useTitle('Games');
  const [filter, setFilter] = useState('all');
  const test = FILTERS.find((f) => f.id === filter)!.test;
  // Live games first, then coming soon (stable within each group).
  const list = [...GAMES.filter((g) => g.status === 'live'), ...GAMES.filter((g) => g.status === 'soon')].filter(test);
  return (
    <div className="page">
      <h1 className="page-title">Games</h1>
      <div className="filters" role="group" aria-label="Filter games">
        {FILTERS.map((f) => (
          <button key={f.id} className={`filter${filter === f.id ? ' is-active' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="grid grid-3">
        {list.map((g) => (
          <GameCard key={g.id} game={g} />
        ))}
      </div>
    </div>
  );
}
