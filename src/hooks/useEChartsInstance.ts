import { useEffect, useRef, type RefObject } from 'react';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
} from 'echarts/components';

// Register only the parts we use — tree-shakes the rest.
echarts.use([
  CanvasRenderer,
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
]);

type UseEChartsReturn = {
  /** Attach this ref to the chart container div. */
  chartRef: RefObject<HTMLDivElement>;
};

/**
 * Manages a single ECharts instance lifecycle.
 *
 * - Creates on mount, disposes on unmount (strict-mode safe).
 * - Calls `setOption` whenever `option` changes.
 * - Auto-resizes via ResizeObserver.
 */
export function useEChartsInstance(
  option: echarts.EChartsCoreOption | null,
): UseEChartsReturn {
  const chartRef = useRef<HTMLDivElement>(null!);
  const instanceRef = useRef<echarts.ECharts | null>(null);

  // Init / dispose lifecycle
  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;

    const instance = echarts.init(el);
    instanceRef.current = instance;

    // Resize observer for responsive charts
    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      instance.dispose();
      instanceRef.current = null;
    };
  }, []);

  // Update option
  useEffect(() => {
    const instance = instanceRef.current;
    if (!instance || !option) return;
    instance.setOption(option, { notMerge: true });
  }, [option]);

  return { chartRef };
}
