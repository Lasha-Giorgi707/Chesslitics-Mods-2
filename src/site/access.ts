// Premium access. Always false for now: the site has no accounts.
//
// A client-side lock is NOT security: anyone can flip this flag in devtools. When the first premium game
// goes live, its code and assets must be served only to signed-in premium users (a later task), not just
// hidden behind this check.
import type { GameEntry } from './games';

export function usePremium(): { isPremium: boolean } {
  return { isPremium: false };
}

/** A live premium game the viewer can't open yet. Coming-soon games show "SOON" instead of a lock. */
export const isLocked = (g: GameEntry, isPremium: boolean) => g.status === 'live' && g.tier === 'premium' && !isPremium;
