import { create } from 'zustand';
import { applyTheme, type ThemeName } from '@/themes/theme-config';
import { configDb } from '@/persistence/config-db';

/**
 * Identifies a sidebar modal that participates in the single-modal
 * rule (Phase 10 step 8.3). At most one of these can be open at a
 * time; opening a new one auto-closes any other.
 *
 * Per-widget modals (e.g. WidgetSettingsModal) and inline picker
 * popovers stay outside this set — they're scoped to a specific
 * widget instance and don't conflict with sidebar flows.
 */
export type SidebarModalKey =
  | 'pinned-filters'
  | 'column-settings'
  | 'value-groupings'
  | 'column-match'
  | 'import-review'
  | 'query-builder';

type UiState = {
  /** Active theme. */
  theme: ThemeName;
  /** Whether the privacy detail modal is open. */
  privacyModalOpen: boolean;
  /** Whether the management sidebar is open. */
  sidebarOpen: boolean;
  /**
   * Which sidebar modal is currently open, or `null` for none.
   * Setting this implicitly closes any other modal — that's the
   * whole point of routing sidebar modals through a single slot.
   */
  activeModal: SidebarModalKey | null;

  /** Switch theme — applies CSS + persists to IndexedDB. */
  setTheme: (name: ThemeName) => void;
  /** Toggle privacy detail modal. */
  setPrivacyModalOpen: (open: boolean) => void;
  /** Toggle sidebar. */
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  /** Open the given modal, replacing whichever was open. Pass `null` to close. */
  setActiveModal: (next: SidebarModalKey | null) => void;
};

export const useUiStore = create<UiState>((set) => ({
  theme: 'light',
  privacyModalOpen: false,
  sidebarOpen: false,
  activeModal: null,

  setTheme: (name) => {
    applyTheme(name);
    set({ theme: name });
    // Fire-and-forget persistence — non-blocking.
    void configDb.preferences.put({ key: 'theme', value: name });
  },

  setPrivacyModalOpen: (open) => set({ privacyModalOpen: open }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setActiveModal: (next) => set({ activeModal: next }),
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
