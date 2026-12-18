import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { setDefaultOptions } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import './index.css'
import App from './App.tsx'
import { registerPwaServiceWorker } from './pwa/pwaManager'

setDefaultOptions({ locale: zhCN, weekStartsOn: 1 });

registerPwaServiceWorker();

// Block browser zoom shortcuts and Ctrl/⌘ + wheel in web and PWA builds too.
const ZOOM_KEYS = new Set(['+', '-', '=', '0', '_']);
window.addEventListener(
  'keydown',
  (event) => {
    if ((event.ctrlKey || event.metaKey) && ZOOM_KEYS.has(event.key)) {
      event.preventDefault();
    }
  },
  { capture: true }
);
window.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
    }
  },
  { passive: false }
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
