// /play/:gameId: a live game runs its lazy-loaded game flow; a coming-soon or locked game shows its info page.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { isLocked, usePremium } from '../access';
import { GameCover, GameTitle } from '../GameArt';
import { GAME_LOADERS, type PlayProps } from '../gameLoaders';
import { getGame, type GameEntry, type GameId } from '../games';
import { ExternalLink, TierChips, useTitle } from '../ui';
import { NotFoundPage } from './NotFoundPage';

const LAZY_GAMES: Partial<Record<GameId, LazyExoticComponent<ComponentType<PlayProps>>>> = Object.fromEntries(
  Object.entries(GAME_LOADERS).map(([id, load]) => [id, lazy(load)]),
);

export function GamePage() {
  const { gameId } = useParams();
  const game = getGame(gameId);
  const { isPremium } = usePremium();
  const navigate = useNavigate();
  const location = useLocation();
  useTitle(game ? game.shortName : 'Not found');
  if (!game) return <NotFoundPage />;

  const locked = isLocked(game, isPremium);
  const Play = LAZY_GAMES[game.id];
  if (game.status === 'live' && !locked && Play) {
    // "Back" from a game menu: the previous page, or the library when the game was opened directly.
    const onExit = () => (location.key !== 'default' ? navigate(-1) : navigate('/games'));
    return <Play key={game.id} onExit={onExit} />;
  }
  return <GameInfo game={game} locked={locked} />;
}

function GameInfo({ game, locked }: { game: GameEntry; locked: boolean }) {
  return (
    <div className="page game-info">
      <GameCover game={game} eager className="game-info-cover" />
      <div className="game-info-text">
        <h1 className="game-info-title">
          <GameTitle game={game} />
        </h1>
        <p className="game-info-desc">{game.description}</p>
        <div className="chips">
          <TierChips game={game} />
        </div>
        {locked ? (
          <>
            <p className="game-info-note">This mode is part of Chesslitics Premium.</p>
            <div className="btn-row">
              <Link to="/premium" className="btn-primary">
                Go Premium
              </Link>
              {game.videoUrl && (
                <ExternalLink href={game.videoUrl} className="btn-secondary">
                  Watch the video
                </ExternalLink>
              )}
            </div>
          </>
        ) : (
          <>
            {game.videoUrl && (
              <div className="btn-row">
                <ExternalLink href={game.videoUrl} className="btn-primary">
                  Watch the video
                </ExternalLink>
              </div>
            )}
            <p className="game-info-note">Coming soon to Premium. Subscribe on YouTube to know when it drops.</p>
          </>
        )}
      </div>
    </div>
  );
}
