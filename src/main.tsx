import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { sound } from './audio/sound';
import { initSettings } from './settings';
import { applyMotionTokens } from './site/motion';
import './ui/styles.css';
import './site/site.css';
import './ui/themes.css';

sound.init();
initSettings((v) => sound.setVolume(v));
applyMotionTokens();
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
