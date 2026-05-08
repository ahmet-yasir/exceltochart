import { useTranslation } from 'react-i18next';
import { useModeStore } from '@/store/mode-store';
import type { DashboardMode } from '@/persistence/config-db';

/**
 * Sidebar segmented toggle for dashboard mode (D-020). Two values —
 * Normal and Karşılaştırma (compare) — fully isolate the dashboard:
 * each mode owns its own widgets, layout, and pinned filters.
 *
 * `disabled=true` greys the control out (used when no dataset is
 * loaded — the toggle has nothing to apply to until then).
 */
export function ModeToggle({
  disabled = false,
}: {
  disabled?: boolean;
}): JSX.Element {
  const { t } = useTranslation();
  const mode = useModeStore((s) => s.mode);
  const setMode = useModeStore((s) => s.setMode);

  const Btn = ({
    value,
    label,
  }: {
    value: DashboardMode;
    label: string;
  }): JSX.Element => {
    const active = mode === value;
    return (
      <button
        type="button"
        disabled={disabled}
        aria-pressed={active}
        onClick={() => {
          if (!active) void setMode(value);
        }}
        className="flex-1 text-xs px-2 py-1.5 rounded transition-colors disabled:opacity-50"
        style={{
          background: active ? 'var(--color-accent)' : 'var(--color-surface)',
          color: active ? '#fff' : 'var(--color-fg)',
          border: '1px solid var(--color-border)',
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="flex gap-1 px-1" role="radiogroup" aria-label={t('mode.label')}>
      <Btn value="normal" label={t('mode.normal')} />
      <Btn value="compare" label={t('mode.compare')} />
    </div>
  );
}
