// The game card used on the home page and in the library. The whole card is one link.
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { GameCover, GameTitle } from './GameArt';
import type { GameEntry } from './games';
import { TierChips } from './ui';

export function GameCard({ game, size = 'normal' }: { game: GameEntry; size?: 'normal' | 'small' }) {
  return (
    <Link to={`/play/${game.id}`} className={`gcard gcard-${size} gcard-${game.status}`} style={{ '--accent': game.accent } as CSSProperties}>
      <GameCover game={game} className="gcard-cover" />
      <div className="gcard-body">
        <h3 className="gcard-title">
          <GameTitle game={game} />
        </h3>
        {size === 'normal' && <p className="gcard-tagline">{game.tagline}</p>}
        <div className="chips">
          <TierChips game={game} />
        </div>
      </div>
    </Link>
  );
}
