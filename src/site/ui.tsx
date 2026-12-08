// Small shared site pieces: chips, external links, document title.
import { useEffect } from 'react';
import type { GameEntry } from './games';

export function Chip({ kind, children }: { kind: 'free' | 'premium' | 'soon' | 'plain'; children: React.ReactNode }) {
  return <span className={`chip chip-${kind}`}>{children}</span>;
}

/** The FREE / PREMIUM chip, plus SOON for coming-soon games. */
export function TierChips({ game }: { game: GameEntry }) {
  return (
    <>
      {game.status === 'soon' && <Chip kind="soon">Soon</Chip>}
      {game.tier === 'free' ? <Chip kind="free">Free</Chip> : <Chip kind="premium">Premium</Chip>}
    </>
  );
}

export function ExternalLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** "Chesslitics" on Home, "<page> · Chesslitics" elsewhere. */
export function useTitle(page: string | null) {
  useEffect(() => {
    document.title = page ? `${page} · Chesslitics` : 'Chesslitics';
  }, [page]);
}
