import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/nunito';
import './index.css';
import { App } from './App';

// Apply the saved/system theme before first paint to avoid a flash.
try {
  const theme = (JSON.parse(localStorage.getItem('dailyq.prefs') ?? '{}') as { theme?: string }).theme ?? 'system';
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
} catch {
  /* storage unavailable */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
