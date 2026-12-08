// One layout for every page: sidebar (or phone top bar + drawer), the main column and the footer.
//   ≥1280px      sidebar expanded by default, pushes the content; the choice is saved (localStorage cl.sidebar)
//   768–1279px   72px icon rail; expanding it overlays the content
//   <768px       56px top bar; the menu button opens the same sidebar as a full-height drawer
//   /play/*      always the rail on ≥768px (expanding overlays), so the board gets the space
import { Menu } from 'lucide-react';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useMatch, useNavigate } from 'react-router';
import { useMediaQuery } from '../ui/hooks';
import { isLocked, usePremium } from './access';
import { patreonUrl, youtubeUrl } from './config';
import { getGame } from './games';
import { LEGAL_LINKS, Logo, SidebarContent } from './Sidebar';
import { ExternalLink } from './ui';
import { useFocusTrap } from './useFocusTrap';

const STORAGE_KEY = 'cl.sidebar';

function readPref(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'collapsed';
  } catch {
    return true;
  }
}
function writePref(expanded: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, expanded ? 'expanded' : 'collapsed');
  } catch {
    /* private mode etc.: the choice just isn't remembered */
  }
}

export function SiteLayout() {
  const wide = useMediaQuery('(min-width: 1280px)');
  const phone = !useMediaQuery('(min-width: 768px)');
  const location = useLocation();
  const navigate = useNavigate();
  const { isPremium } = usePremium();

  const playMatch = useMatch('/play/:gameId');
  const game = getGame(playMatch?.params.gameId);
  // A live, playable game fills the content area with the game stage; info pages stay normal pages.
  const playing = !!game && game.status === 'live' && !isLocked(game, isPremium);

  const [pref, setPref] = useState(readPref);
  const [overlay, setOverlay] = useState(false);
  const [drawer, setDrawer] = useState(false);

  // Rail + overlay on tablets and game routes; push mode only on wide screens.
  const overlayMode = !wide || !!playMatch;
  const expanded = overlayMode ? overlay : pref;

  const toggle = () => {
    if (overlayMode) setOverlay((o) => !o);
    else {
      writePref(!pref);
      setPref(!pref);
    }
  };
  const closeOverlay = useCallback(() => setOverlay(false), []);
  const closeDrawer = useCallback(() => setDrawer(false), []);

  // Any navigation closes the overlay and the drawer.
  useEffect(() => {
    setOverlay(false);
    setDrawer(false);
  }, [location.pathname]);

  // Old in-game links (`#licenses` in the game menus) → /licenses.
  useEffect(() => {
    if (location.hash === '#licenses') navigate('/licenses', { replace: true });
  }, [location.hash, navigate]);

  const overlayRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(overlayRef, overlayMode && overlay && !phone, closeOverlay);
  useFocusTrap(drawerRef, phone && drawer, closeDrawer);

  const skip = (
    <a className="skip-link" href="#main">
      Skip to content
    </a>
  );
  const main = (
    <main id="main" tabIndex={-1} className={playing ? 'play-area' : 'page-area site-ui'}>
      <Suspense fallback={<div className="page-loading" role="status">Loading…</div>}>
        <Outlet />
      </Suspense>
    </main>
  );

  if (phone)
    return (
      <div className="site site-phone">
        {skip}
        <header className="topbar site-ui">
          <Link to="/" className="sb-logo" aria-label="Chesslitics home">
            <Logo />
          </Link>
          <div className="topbar-actions">
            {!isPremium && (
              <Link to="/premium" className="btn-primary btn-sm">
                Premium
              </Link>
            )}
            <button className="sb-icon-btn" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer} aria-controls="site-drawer">
              <Menu size={22} strokeWidth={2} />
            </button>
          </div>
        </header>
        {/* Always mounted so it can slide in and out; `inert` keeps it out of reach while closed. */}
        <div className={`scrim${drawer ? ' is-open' : ''}`} onClick={closeDrawer} aria-hidden="true" />
        <aside
          id="site-drawer"
          className={`drawer site-ui${drawer ? ' is-open' : ''}`}
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          inert={!drawer}
        >
          <SidebarContent expanded drawer onClose={closeDrawer} />
        </aside>
        <div className="main-col">
          {main}
          {!playing && <Footer />}
        </div>
      </div>
    );

  const floating = overlayMode && overlay;
  return (
    <div className={`site ${expanded && !overlayMode ? 'sb-pushed' : 'sb-railed'}`}>
      {skip}
      <div className="sb-slot">
        {overlayMode && <div className={`scrim${floating ? ' is-open' : ''}`} onClick={closeOverlay} aria-hidden="true" />}
        <aside
          ref={overlayRef}
          className={`sidebar site-ui${expanded ? ' is-expanded' : ''}${floating ? ' is-floating' : ''}`}
          {...(floating ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Menu' } : {})}
        >
          <SidebarContent expanded={expanded} onToggle={toggle} />
        </aside>
      </div>
      <div className="main-col">
        {main}
        {!playing && <Footer />}
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="site-footer site-ui">
      <div className="footer-row">
        <span>© {new Date().getFullYear()} Chesslitics</span>
        {LEGAL_LINKS.map((l) => (
          <Link key={l.to} to={l.to}>
            {l.label}
          </Link>
        ))}
        {youtubeUrl && <ExternalLink href={youtubeUrl}>YouTube</ExternalLink>}
        {patreonUrl && <ExternalLink href={patreonUrl}>Patreon</ExternalLink>}
      </div>
      <p className="footer-note">Not affiliated with chess.com, Stockfish or Lichess.</p>
    </footer>
  );
}
