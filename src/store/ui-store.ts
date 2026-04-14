import { create } from 'zustand';
import { applyTheme, type ThemeName } from '@/themes/theme-config';
import { configDb } from '@/persistence/config-db';

type UiState = {
  /** Active theme. */
  theme: ThemeName;
  /** Whether the privacy detail modal is open. */
  privacyModalOpen: boolean;

  /** Switch theme — applies CSS + persists to IndexedDB. */
  setTheme: (name: ThemeName) => void;
  /** Toggle privacy detail modal. */
  setPrivacyModalOpen: (open: boolean) => void;
};

export const useUiStore = create<UiState>((set) => ({
  theme: 'light',
  privacyModalOpen: false,

  setTheme: (name) => {
    applyTheme(name);
    set({ theme: name });
    // Fire-and-forget persistence — non-blocking.
    void configDb.preferences.put({ key: 'theme', value: name });
  },

  setPrivacyModalOpen: (open) => set({ privacyModalOpen: open }),
}));

/**
 * Bootstrap the UI store from persisted preferences.
 * Call once at app startup, before first render if possible.
 */
export async function initUiStore(): Promise<void> {
  try {
    const pref = await configDb.preferences.get('theme');
    if (pref) {
      const name = pref.value as ThemeName;
      applyTheme(name);
      useUiStore.setState({ theme: name });
    }
  } catch {
    // IndexedDB unavailable — fall through to light theme default.
  }
}
