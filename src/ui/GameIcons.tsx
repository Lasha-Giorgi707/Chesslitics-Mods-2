// Solid (filled) icons for the game buttons: resign, new game, sound, settings. Drawn on a 24×24 grid and
// filled with currentColor, so the button's text colour sets them.
type P = { size?: number };

const svg = (size: number, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

export const FlagIcon = ({ size = 24 }: P) =>
  svg(
    size,
    <>
      <rect x="3.6" y="2" width="2.8" height="20" rx="1.4" />
      <path d="M7.4 3.6c2.3-1.1 4.5-1.1 6.6 0 2.1 1.1 4.2 1.1 6.4 0v9.6c-2.2 1.1-4.3 1.1-6.4 0-2.1-1.1-4.3-1.1-6.6 0Z" />
    </>,
  );

export const PlusIcon = ({ size = 24 }: P) =>
  svg(
    size,
    <>
      <rect x="9.9" y="3" width="4.2" height="18" rx="2.1" />
      <rect x="3" y="9.9" width="18" height="4.2" rx="2.1" />
    </>,
  );

const Speaker = () => <path d="M2.5 9.2c0-.8.6-1.4 1.4-1.4h3.3l4.6-3.9c.9-.8 2.3-.1 2.3 1.1v14c0 1.2-1.4 1.9-2.3 1.1l-4.6-3.9H3.9c-.8 0-1.4-.6-1.4-1.4Z" />;

export const SoundOnIcon = ({ size = 24 }: P) =>
  svg(
    size,
    <>
      <Speaker />
      <path d="M17 8.4a5 5 0 0 1 0 7.2M19.6 5.6a9 9 0 0 1 0 12.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>,
  );

export const SoundOffIcon = ({ size = 24 }: P) =>
  svg(
    size,
    <>
      <Speaker />
      <path d="M16.6 9.2l5.2 5.6M21.8 9.2l-5.2 5.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </>,
  );

/** A solid cog: eight square-ish teeth around a ring, with a round hole. */
const GEAR = (() => {
  const teeth = 8;
  const rOut = 10.6;
  const rIn = 8;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const tip = step * 0.18; // half-width of a tooth's top
    const base = step * 0.3; // half-width of a tooth's root
    const p = (ang: number, r: number) => `${(12 + r * Math.cos(ang)).toFixed(2)} ${(12 + r * Math.sin(ang)).toFixed(2)}`;
    pts.push(p(a - base, rIn), p(a - tip, rOut), p(a + tip, rOut), p(a + base, rIn));
  }
  const hole = 'M15.3 12a3.3 3.3 0 1 0-6.6 0 3.3 3.3 0 1 0 6.6 0Z';
  return `M${pts.join('L')}Z ${hole}`;
})();

export const GearIcon = ({ size = 24 }: P) => svg(size, <path d={GEAR} fillRule="evenodd" strokeLinejoin="round" />);
