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

/**
 * Recover from a poisoned IndexedDB schema. The v7 → v11 PK migration
 * (D-020 follow-up) targets users who upgraded from v6; users who landed
 * on the original-buggy v7 (PK = `key`) before the rollback have a disk
 * schema that no declared version matches. Wiping is a safe last resort:
 * config data regenerates and dashboards can be re-imported from JSON.
 */
async function ensureConfigDbOpens(): Promise<void> {
  try {
    await configDb.open();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isPkChange = msg.includes('changing primary key');
    const isVersionMismatch = msg.includes('VersionError');
    if (!isPkChange && !isVersionMismatch) {
      console.error('configDb open failed (non-recoverable)', err);
      return;
    }
    console.warn('[config-db] schema poisoned; wiping for recovery:', msg);
    try {
      await configDb.delete();
      await configDb.open();
    } catch (recoverErr) {
      console.error('[config-db] recovery wipe failed', recoverErr);
    }
  }
}

// Hydrate theme + locale + mode from IndexedDB before first paint, then render.
void ensureConfigDbOpens().then(() =>
  Promise.all([
    initUiStore(),
    loadStoredLocale(),
    initModeStore(),
  ]),
).then(() => {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
