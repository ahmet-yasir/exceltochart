import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResponsiveLayouts } from 'react-grid-layout';
import { configDb } from '@/persistence/config-db';
import { buildDefaultLayout, type GridBreakpoint } from '@/features/dashboard/default-layouts';

/**
 * Persist and restore react-grid-layout layouts from IndexedDB (Dexie).
 * Debounces writes to avoid hammering DB during drag operations.
 */
export function usePersistedLayout(datasetId: string | null): {
  layouts: ResponsiveLayouts<GridBreakpoint>;
  onLayoutChange: (
    _currentLayout: unknown,
    allLayouts: ResponsiveLayouts<GridBreakpoint>,
  ) => void;
  loaded: boolean;
} {
  const [layouts, setLayouts] = useState<ResponsiveLayouts<GridBreakpoint>>({
    lg: [...buildDefaultLayout()],
  });
  const [loaded, setLoaded] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Load persisted layout from IndexedDB
  useEffect(() => {
    if (!datasetId) {
      setLayouts({ lg: [...buildDefaultLayout()] });
      setLoaded(true);
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const stored = await configDb.layouts.get(datasetId);
        if (cancelled) return;
        if (stored) {
          const parsed = JSON.parse(stored.layouts) as ResponsiveLayouts<GridBreakpoint>;
          setLayouts(parsed);
        } else {
          setLayouts({ lg: [...buildDefaultLayout()] });
        }
      } catch {
        // IndexedDB issue — fall through to defaults.
        if (!cancelled) setLayouts({ lg: [...buildDefaultLayout()] });
      }
      if (!cancelled) setLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  // Debounced save on layout change
  const onLayoutChange = useCallback(
    (_currentLayout: unknown, allLayouts: ResponsiveLayouts<GridBreakpoint>) => {
      setLayouts(allLayouts);

      if (!datasetId) return;

      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void configDb.layouts.put({
          datasetId,
          layouts: JSON.stringify(allLayouts),
          updatedAt: Date.now(),
        });
      }, 300);
    },
    [datasetId],
  );

  // Cleanup debounce timer
  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  return { layouts, onLayoutChange, loaded };
}
