// Game artwork with fallbacks. A slot file is used when it exists (build-time manifest); otherwise the
// cover is a composition of the art we already have, on a flat panel tinted with the game's accent.
// Missing or broken files never show a broken-image icon: they are skipped or replaced.
import { useState, type CSSProperties } from 'react';
import { slotUrl } from './art';
import type { GameEntry, GameId } from './games';

type ImgProps = {
  slot: string;
  alt: string;
  className?: string;
  width: number;
  height: number;
  eager?: boolean;
  /** Rendered when the file is missing or fails to load. */
  fallback?: React.ReactNode;
};

/** An asset slot as an <img>, or `fallback` (default: nothing) when the file is missing or broken. */
export function SlotImg({ slot, alt, className, width, height, eager, fallback = null }: ImgProps) {
  const url = slotUrl(slot);
  const [broken, setBroken] = useState(false);
  if (!url || broken) return <>{fallback}</>;
  return (
    <img
      className={className}
      src={url}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
    />
  );
}

/** One piece of a fallback composition: [slot, class, natural width, natural height]. */
type Part = [slot: string, cls: string, w: number, h: number];

const COMPOSITIONS: Record<GameId, { label: string; parts: Part[] }> = {
  inflation: {
    label: 'King Inflatin between Debtin and Earntin',
    parts: [
      ['avatars/debtin', 'c-inf-side', 800, 800],
      ['avatars/king-inflatin', 'c-inf-king', 800, 800],
      ['avatars/earntin', 'c-inf-side', 800, 800],
    ],
  },
  verity: {
    label: 'Verity, friendly and mutated',
    parts: [
      ['verity/verity-friendly', 'c-ver', 1000, 1000],
      ['verity/verity-mutated-face', 'c-ver', 340, 340],
    ],
  },
  nnn: { label: 'Gigachad', parts: [['nnn/gigachad-white', 'c-nnn', 530, 639]] },
  zombie: {
    label: 'The Brute in front of the Frostbitten, the Scorched, the Parasite and the Stitcher',
    parts: [
      ['zombie/frostbitten', 'c-z c-z1', 604, 863],
      ['zombie/scorched', 'c-z c-z2', 639, 738],
      ['zombie/parasite', 'c-z c-z3', 714, 508],
      ['zombie/stitcher', 'c-z c-z4', 706, 760],
      ['zombie/brute', 'c-z-front', 712, 761],
    ],
  },
  area51: {
    label: 'The Overlord in front of a UFO and the Watcher',
    parts: [
      ['area51/ufo', 'c-a-ufo', 895, 522],
      ['area51/watcher', 'c-a-watcher', 451, 867],
      ['area51/overlord', 'c-a-front', 857, 946],
    ],
  },
  minecraft: { label: '', parts: [] },
};

const Mystery = ({ className = '' }: { className?: string }) => (
  <div className={`art-mystery ${className}`} aria-hidden="true">
    ?
  </div>
);

/** The composition used until site/covers/<id> exists. */
function CoverComposition({ game }: { game: GameEntry }) {
  const comp = COMPOSITIONS[game.id];
  const present = comp.parts.filter(([slot]) => slotUrl(slot));
  if (!present.length) return <Mystery />;
  return (
    <div className={`comp comp-${game.id}`} role="img" aria-label={comp.label}>
      {present.map(([slot, cls, w, h]) => (
        <SlotImg key={slot} slot={slot} alt="" className={cls} width={w} height={h} />
      ))}
    </div>
  );
}

/** 16:9 cover: site/covers/<id> (or `override`, e.g. site/featured), else the composition. */
export function GameCover({ game, override, eager, className = '' }: { game: GameEntry; override?: string; eager?: boolean; className?: string }) {
  const style = { '--accent': game.accent } as CSSProperties;
  const cover = <SlotImg slot={game.art.cover} alt={coverAlt(game)} width={1600} height={900} eager={eager} className="cover-img" fallback={<CoverComposition game={game} />} />;
  return (
    <div className={`cover ${className}`} style={style}>
      {override ? <SlotImg slot={override} alt={coverAlt(game)} width={2400} height={1200} eager={eager} className="cover-img" fallback={cover} /> : cover}
    </div>
  );
}

const coverAlt = (g: GameEntry) => `${g.shortName} cover art`;

/** Square game icon (sidebar): art.icon, else the gold "?". */
export function GameIcon({ game, size }: { game: GameEntry; size: number }) {
  return (
    <span className={`gicon gicon-${game.id}`} style={{ '--accent': game.accent } as CSSProperties}>
      <SlotImg slot={game.art.icon} alt="" width={size} height={size} eager fallback={<Mystery className="art-mystery-sm" />} />
    </span>
  );
}

/** "Chess, but there’s <accent>inflation</accent>". */
export function GameTitle({ game }: { game: GameEntry }) {
  return (
    <>
      {game.title.before}
      <span className="hl" style={{ '--accent': game.accent } as CSSProperties}>
        {game.title.highlight}
      </span>
      {game.title.after}
    </>
  );
}
