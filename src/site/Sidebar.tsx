// The left sidebar (chess.com layout): logo, main links, the games list, the Premium card and a bottom row
// with sound, settings, collapse and the legal links. Rendered as the 232px panel, the 72px icon rail, or inside the
// phone drawer; the layout decides which (SiteLayout.tsx).
import { ChevronsLeft, ChevronsRight, Crown, Gamepad2, House, Lock, Settings, Volume2, VolumeX, X } from 'lucide-react';
import { useState, type FocusEvent, type MouseEvent } from 'react';
import { Link, NavLink } from 'react-router';
import { sound } from '../audio/sound';
import { useMuted } from '../ui/hooks';
import { isLocked, usePremium } from './access';
import { slotUrl } from './art';
import { GameIcon, SlotImg } from './GameArt';
import { GAMES } from './games';
import { Chip } from './ui';

const ICON = { size: 22, strokeWidth: 2 } as const;

export const LEGAL_LINKS = [
  { to: '/privacy', label: 'Privacy' },
  { to: '/terms', label: 'Terms' },
  { to: '/refunds', label: 'Refunds' },
  { to: '/licenses', label: 'Licenses' },
] as const;

export function Logo({ compact }: { compact?: boolean }) {
  const icon = (px: number) => (
    <SlotImg slot="brand/logo-icon" alt={compact ? 'Chesslitics' : ''} width={px} height={px} eager className="logo-icon" fallback={<span className="logo-icon logo-icon-ph">C</span>} />
  );
  if (compact) return icon(40);
  if (slotUrl('brand/logo-full'))
    return <SlotImg slot="brand/logo-full" alt="Chesslitics" width={180} height={36} eager className="logo-full" />;
  return (
    <>
      {icon(36)}
      <span className="logo-text">
        Chess<span className="gold">litics</span>
      </span>
    </>
  );
}

interface Props {
  /** Full 232px content (also in the drawer) vs the 72px icon rail. */
  expanded: boolean;
  /** Phone drawer: shows a close button instead of the collapse chevron. */
  drawer?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
}

export function SidebarContent({ expanded, drawer, onToggle, onClose }: Props) {
  const { isPremium } = usePremium();
  const muted = useMuted();
  const [tip, setTip] = useState<{ text: string; y: number } | null>(null);
  const rail = !expanded;

  // Icon-rail tooltips: one floating label, positioned next to the hovered / focused row.
  const showTip = (e: MouseEvent | FocusEvent) => {
    if (!rail) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
    if (!el) return setTip(null);
    const r = el.getBoundingClientRect();
    setTip({ text: el.dataset.tip!, y: r.top + r.height / 2 });
  };
  const hideTip = () => setTip(null);
  /** Rail rows have no visible text: a tooltip and an accessible name. */
  const label = (text: string) => (rail ? { 'data-tip': text, 'aria-label': text } : {});
  const tipOnly = (text: string) => (rail ? { 'data-tip': text } : {});

  const main = [
    { to: '/', label: 'Home', icon: <House {...ICON} />, end: true },
    { to: '/games', label: 'Play', icon: <Gamepad2 {...ICON} /> },
    { to: '/premium', label: 'Premium', icon: <Crown {...ICON} />, gold: true },
  ];

  return (
    <div className={`sb-inner ${rail ? 'is-rail' : 'is-open'}`} onMouseOver={showTip} onMouseLeave={hideTip} onFocus={showTip} onBlur={hideTip}>
      <div className="sb-head">
        <Link to="/" className="sb-logo" aria-label="Chesslitics home" {...tipOnly('Home')}>
          <Logo compact={rail} />
        </Link>
        {drawer && (
          <button className="sb-icon-btn" onClick={onClose} aria-label="Close menu">
            <X {...ICON} />
          </button>
        )}
      </div>

      <nav className="sb-nav" aria-label="Main">
        {main.map((m) => (
          <NavLink key={m.to} to={m.to} end={m.end} className={`sb-link${m.gold ? ' sb-link-gold' : ''}`} {...label(m.label)}>
            <span className="sb-ico">{m.icon}</span>
            {!rail && <span className="sb-label">{m.label}</span>}
          </NavLink>
        ))}
      </nav>

      <nav className="sb-games" aria-label="Games">
        {rail ? <div className="sb-sep" aria-hidden="true" /> : <div className="sb-section">Games</div>}
        {GAMES.map((g) => {
          const locked = isLocked(g, isPremium);
          const state = g.status === 'soon' ? ', coming soon' : locked ? ', Premium' : '';
          return (
            <NavLink key={g.id} to={`/play/${g.id}`} className="sb-link sb-game" title={rail ? undefined : g.shortName} {...label(g.shortName + state)}>
              <GameIcon game={g} size={28} />
              {!rail && (
                <>
                  <span className="sb-label">{g.shortName}</span>
                  {g.status === 'soon' ? (
                    <Chip kind="soon">Soon</Chip>
                  ) : locked ? (
                    <Lock size={16} strokeWidth={2} className="sb-lock" aria-label="Premium" />
                  ) : null}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="sb-foot">
        {!isPremium &&
          (rail ? (
            <Link to="/premium" className="sb-crown" {...label('Go Premium')}>
              <Crown {...ICON} />
            </Link>
          ) : (
            <div className="sb-premium">
              <SlotImg slot="brand/logo-icon" alt="" width={48} height={48} className="sb-premium-logo" />
              <div className="sb-premium-title">Chesslitics Premium</div>
              <p className="sb-premium-text">Unlock the army games as they drop.</p>
              <Link to="/premium" className="btn-primary btn-block">
                Go Premium
              </Link>
            </div>
          ))}

        <div className="sb-controls">
          <button className="sb-icon-btn" onClick={() => sound.toggle()} aria-pressed={!muted} aria-label={muted ? 'Sound off' : 'Sound on'} {...tipOnly(muted ? 'Sound off' : 'Sound on')}>
            {muted ? <VolumeX {...ICON} /> : <Volume2 {...ICON} />}
          </button>
          <NavLink to="/settings" className="sb-icon-btn" aria-label="Settings" {...tipOnly('Settings')}>
            <Settings {...ICON} />
          </NavLink>
          {!drawer && onToggle && (
            <button className="sb-icon-btn" onClick={onToggle} aria-expanded={expanded} aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'} {...tipOnly('Expand sidebar')}>
              {expanded ? <ChevronsLeft {...ICON} /> : <ChevronsRight {...ICON} />}
            </button>
          )}
        </div>
        {!rail && (
          <nav className="sb-legal" aria-label="Legal">
            {LEGAL_LINKS.map((l, i) => (
              <span key={l.to}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                <Link to={l.to}>{l.label}</Link>
              </span>
            ))}
          </nav>
        )}
      </div>

      {rail && tip && (
        <div className="sb-tip" role="tooltip" style={{ top: tip.y }}>
          {tip.text}
        </div>
      )}
    </div>
  );
}
