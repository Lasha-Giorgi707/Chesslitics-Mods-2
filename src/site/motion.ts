// Shared motion values for the site. site.css reads them as CSS variables (set once by applyMotionTokens),
// so richer motion later (Higgsfield art, cursor effects) has one place to start from.

export const MOTION = {
  fast: 150, // ms: hovers, colour changes
  base: 200, // ms: card lift
  panel: 240, // ms: sidebar open/close, phone drawer, scrim
  ease: 'cubic-bezier(0.2, 0.7, 0.3, 1)', // ease-out
  lift: 2, // px: card hover lift
  coverZoom: 1.03, // cover art scale on card hover
} as const;

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Writes MOTION to :root as --dur-fast, --dur, --dur-panel, --ease, --lift, --cover-zoom. */
export function applyMotionTokens(root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--dur-fast', `${MOTION.fast}ms`);
  root.style.setProperty('--dur', `${MOTION.base}ms`);
  root.style.setProperty('--dur-panel', `${MOTION.panel}ms`);
  root.style.setProperty('--ease', MOTION.ease);
  root.style.setProperty('--lift', `${MOTION.lift}px`);
  root.style.setProperty('--cover-zoom', String(MOTION.coverZoom));
}
