import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initUiStore } from '@/store/ui-store';
import { initModeStore } from '@/store/mode-store';
import i18n, { SUPPORTED_LOCALES, type Locale } from '@/i18n';
import { configDb } from '@/persistence/config-db';
import './index.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found in index.html');
}

async function loadStoredLocale(): Promise<void> {
  try {
    const pref = await configDb.preferences.get('locale');
    const value = pref?.value;
    if (
      value &&
      (SUPPORTED_LOCALES as readonly string[]).includes(value)
    ) {
      await i18n.changeLanguage(value as Locale);
    }
  } catch (err) {
    // Locale fall-through: i18n already initialised with browser default.
    console.warn('locale load failed', err);
  }
}

// Hydrate theme + locale + mode from IndexedDB before first paint, then render.
void Promise.all([
  initUiStore(),
  loadStoredLocale(),
  initModeStore(),
]).then(() => {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
