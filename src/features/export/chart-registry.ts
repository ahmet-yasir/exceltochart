/**
 * Cross-cutting registry of live ECharts instances on the dashboard.
 *
 * Each chart widget registers `(id, getInstance)` on mount and unregisters
 * on unmount. The whole-dashboard PDF export reads the registry to snapshot
 * every chart at once without prop-drilling instances up to App.tsx.
 *
 * Pure module-level state — no React-state churn from registration churn.
 */
import { useEffect } from 'react';
import type * as echarts from 'echarts/core';

export type ChartGetInstance = () => echarts.ECharts | null;

export type ChartRegistryEntry = {
  id: string;
  title: string;
  getInstance: ChartGetInstance;
};

const registry = new Map<string, ChartRegistryEntry>();

/** Register a chart. Returns an unregister function for symmetry with hooks. */
export function registerChart(entry: ChartRegistryEntry): () => void {
  registry.set(entry.id, entry);
  return () => {
    // Only delete the entry if it still belongs to this caller — protects
    // against stale unsubscribe calls clobbering a re-mounted chart.
    if (registry.get(entry.id) === entry) {
      registry.delete(entry.id);
    }
  };
}

/** Snapshot the current registry as a stable list (insertion order). */
export function listCharts(): ChartRegistryEntry[] {
  return Array.from(registry.values());
}

/** Visible for testing. */
export function _resetRegistryForTests(): void {
  registry.clear();
}

/**
 * React hook that keeps a chart registered with the dashboard registry
 * for as long as the component is mounted. Re-registers when `id` or
 * `title` change so the PDF cover page reflects the current widget title.
 * `getInstance` is expected to be a stable callback (the one returned by
 * `useEChartsInstance`); if not, the effect dep array will churn it.
 */
export function useChartRegistration(
  id: string,
  title: string,
  getInstance: ChartGetInstance,
): void {
  useEffect(() => {
    return registerChart({ id, title, getInstance });
  }, [id, title, getInstance]);
}
