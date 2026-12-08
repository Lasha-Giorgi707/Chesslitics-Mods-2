import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { GameCard } from '../GameCard';
import { GameCover, GameTitle, SlotImg } from '../GameArt';
import { FEATURED_GAME_ID, GAMES, getGame } from '../games';
import { ExternalLink, useTitle } from '../ui';
import { VIDEOS } from '../videos';

export function HomePage() {
  useTitle(null);
  const featured = getGame(FEATURED_GAME_ID)!;
  const live = GAMES.filter((g) => g.status === 'live');
  const soon = GAMES.filter((g) => g.status === 'soon');

  return (
    <div className="page">
      <section className="featured" style={{ '--accent': featured.accent } as CSSProperties} aria-labelledby="featured-title">
        <div className="featured-text">
          <div className="eyebrow">Featured mode</div>
          <h1 id="featured-title" className="featured-title">
            <GameTitle game={featured} />
          </h1>
          <p className="featured-tagline">{featured.tagline}</p>
          <div className="btn-row">
            <Link to={`/play/${featured.id}`} className="btn-primary">
              Play now
            </Link>
            {featured.videoUrl && (
              <ExternalLink href={featured.videoUrl} className="btn-secondary">
                Watch the video
              </ExternalLink>
            )}
          </div>
        </div>
        <GameCover game={featured} override="site/featured" eager className="featured-art" />
      </section>

      <section className="section" aria-labelledby="play-now">
        <div className="section-head">
          <h2 id="play-now">Play now</h2>
          <Link to="/games" className="see-all">
            All games
          </Link>
        </div>
        <div className="grid grid-3">
          {live.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="coming-soon">
        <div className="section-head">
          <h2 id="coming-soon">Coming soon</h2>
        </div>
        <div className="grid grid-4 scroll-phone">
          {soon.map((g) => (
            <GameCard key={g.id} game={g} size="small" />
          ))}
        </div>
      </section>

      <div className="section two-col">
        <section aria-labelledby="from-channel">
          <div className="section-head">
            <h2 id="from-channel">From the channel</h2>
          </div>
          <ul className="video-list">
            {VIDEOS.map((v) => {
              const game = getGame(v.gameId)!;
              return (
                <li key={v.id} className="video-row">
                  <div className="video-thumb">
                    <SlotImg slot={`site/thumbs/${v.id}`} alt="" width={1280} height={720} fallback={<GameCover game={game} />} />
                  </div>
                  <div className="video-text">
                    <div className="video-title">{v.title}</div>
                    {v.url && (
                      <ExternalLink href={v.url} className="video-link">
                        Watch on YouTube
                      </ExternalLink>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <PremiumPanel />
      </div>
    </div>
  );
}

function PremiumPanel() {
  return (
    <aside className="premium-panel" aria-labelledby="premium-panel-title">
      <h2 id="premium-panel-title">Chesslitics Premium</h2>
      <p>Free games stay free. Premium unlocks the army games and every new mode the day its video drops.</p>
      <ul className="check-list">
        {['Zombie Apocalypse, Area 51 and Minecraft', 'New modes on video day', 'Support the channel'].map((t) => (
          <li key={t}>
            <Check size={16} strokeWidth={3} className="check" aria-hidden="true" />
            {t}
          </li>
        ))}
      </ul>
      <Link to="/premium" className="btn-primary">
        See Premium
      </Link>
    </aside>
  );
}
