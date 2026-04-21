import { create } from 'zustand';
import { applyTheme, type ThemeName } from '@/themes/theme-config';
import { configDb } from '@/persistence/config-db';

type UiState = {
  /** Active theme. */
  theme: ThemeName;
  /** Whether the privacy detail modal is open. */
  privacyModalOpen: boolean;
  /** Whether the management sidebar is open. */
  sidebarOpen: boolean;

  /** Switch theme — applies CSS + persists to IndexedDB. */
  setTheme: (name: ThemeName) => void;
  /** Toggle privacy detail modal. */
  setPrivacyModalOpen: (open: boolean) => void;
  /** Toggle sidebar. */
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  theme: 'light',
  privacyModalOpen: false,
  sidebarOpen: false,

  setTheme: (name) => {
    applyTheme(name);
    set({ theme: name });
    // Fire-and-forget persistence — non-blocking.
    void configDb.preferences.put({ key: 'theme', value: name });
  },

  setPrivacyModalOpen: (open) => set({ privacyModalOpen: open }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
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
