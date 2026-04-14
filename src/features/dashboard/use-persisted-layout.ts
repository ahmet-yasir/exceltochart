import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResponsiveLayouts } from 'react-grid-layout';
import { layoutTable, type LayoutZone } from '@/persistence/config-db';
import {
  buildDefaultChartLayout,
  buildDefaultKpiLayout,
  type GridBreakpoint,
} from '@/features/dashboard/default-layouts';

function defaultLayoutFor(zone: LayoutZone): ResponsiveLayouts<GridBreakpoint> {
  const items = zone === 'kpi' ? buildDefaultKpiLayout() : buildDefaultChartLayout();
  return { lg: [...items] };
}

/**
 * Persist and restore react-grid-layout layouts for one dashboard zone.
 * Debounces writes to avoid hammering DB during drag operations.
 */
export function usePersistedLayout(
  datasetId: string | null,
  zone: LayoutZone,
): {
  layouts: ResponsiveLayouts<GridBreakpoint>;
  onLayoutChange: (
    _currentLayout: unknown,
    allLayouts: ResponsiveLayouts<GridBreakpoint>,
  ) => void;
  loaded: boolean;
} {
  const [layouts, setLayouts] = useState<ResponsiveLayouts<GridBreakpoint>>(() =>
    defaultLayoutFor(zone),
  );
  const [loaded, setLoaded] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Load persisted layout from IndexedDB
  useEffect(() => {
    if (!datasetId) {
      setLayouts(defaultLayoutFor(zone));
      setLoaded(true);
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const stored = await layoutTable(zone).get(datasetId);
        if (cancelled) return;
        if (stored) {
          const parsed = JSON.parse(stored.layouts) as ResponsiveLayouts<GridBreakpoint>;
          setLayouts(parsed);
        } else {
          setLayouts(defaultLayoutFor(zone));
        }
      } catch {
        if (!cancelled) setLayouts(defaultLayoutFor(zone));
      }
      if (!cancelled) setLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [datasetId, zone]);

  // Debounced save on layout change
  const onLayoutChange = useCallback(
    (_currentLayout: unknown, allLayouts: ResponsiveLayouts<GridBreakpoint>) => {
      setLayouts(allLayouts);

      if (!datasetId) return;

      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void layoutTable(zone).put({
          datasetId,
          layouts: JSON.stringify(allLayouts),
          updatedAt: Date.now(),
        });
      }, 300);
    },
    [datasetId, zone],
  );

  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  return { layouts, onLayoutChange, loaded };
}
