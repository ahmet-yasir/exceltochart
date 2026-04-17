import type { ThemeName } from '@/themes/theme-config';

/**
 * High-contrast axis text colors per theme. Ensures readability in dark mode.
 */
const AXIS_TEXT_COLOR: Record<ThemeName, string> = {
  light: '#334155',
  dark: '#e2e8f0',
  minimal: '#3f3f46',
  colorful: '#312e81',
};

/** Return axis label color for the active theme. */
export function axisLabelColor(theme: ThemeName): string {
  return AXIS_TEXT_COLOR[theme];
}

/**
 * Format a category value for display on chart axes.
 * Detects ISO date strings and converts to DD.MM.YYYY.
 */
export function formatAxisLabel(value: string): string {
  // Match ISO date: YYYY-MM-DD (with optional time portion)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return value;
}

/**
 * Shared xAxis config for category charts (bar, line).
 * Provides theme-aware text color, auto-rotation, and date formatting.
 */
export function categoryXAxis(
  theme: ThemeName,
  categories: string[],
): Record<string, unknown> {
  const color = axisLabelColor(theme);
  const needsRotation = categories.length > 8;
  return {
    type: 'category',
    data: categories.map(formatAxisLabel),
    axisLabel: {
      color,
      rotate: needsRotation ? 45 : 0,
      interval: 0,
      fontSize: 11,
      overflow: 'truncate',
      width: 80,
    },
    axisLine: { lineStyle: { color } },
    axisTick: { lineStyle: { color } },
  };
}

/** Shared yAxis config with theme-aware text color. */
export function valueYAxis(theme: ThemeName): Record<string, unknown> {
  const color = axisLabelColor(theme);
  return {
    type: 'value',
    axisLabel: { color, fontSize: 11 },
    axisLine: { lineStyle: { color } },
    splitLine: { lineStyle: { color, opacity: 0.15 } },
  };
}
