// Routes. Every page renders inside SiteLayout. Game code is lazy-loaded per game on /play/:gameId
// (src/site/gameLoaders.ts); legal and license pages are lazy too, so the home page stays light.
import { lazy } from 'react';
import { Route, Routes } from 'react-router';
import { GamePage } from './site/pages/GamePage';
import { GamesPage } from './site/pages/GamesPage';
import { HomePage } from './site/pages/HomePage';
import { NotFoundPage } from './site/pages/NotFoundPage';
import { PremiumPage } from './site/pages/PremiumPage';
import { SettingsPage } from './site/pages/SettingsPage';
import { SiteLayout } from './site/SiteLayout';

const LegalPage = lazy(() => import('./site/pages/LegalPage'));
const LicensesPage = lazy(() => import('./site/pages/LicensesPage'));

export function App() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<HomePage />} />
        <Route path="games" element={<GamesPage />} />
        <Route path="play/:gameId" element={<GamePage />} />
        <Route path="premium" element={<PremiumPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="privacy" element={<LegalPage doc="privacy" />} />
        <Route path="terms" element={<LegalPage doc="terms" />} />
        <Route path="refunds" element={<LegalPage doc="refunds" />} />
        <Route path="licenses" element={<LicensesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
