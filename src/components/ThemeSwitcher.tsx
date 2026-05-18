import { useUiStore } from '@/store/ui-store';
import { THEME_LIST, type ThemeName } from '@/themes/theme-config';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Theme switcher dropdown — shows 4 theme options with color swatches.
 * Pure CSS variable switching, no React re-render of the dashboard.
 */
export function ThemeSwitcher(): JSX.Element {
  const { t } = useTranslation();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null!);

  const toggle = useCallback(() => setOpen((v) => !v), []);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  const current = THEME_LIST.find((opt) => opt.id === theme);
  const currentLabel = current
    ? t(`theme.options.${current.id}`)
    : t('theme.fallbackLabel');

  return (
    <div ref={panelRef} className="relative" id="theme-switcher">
      <button
        type="button"
        onClick={toggle}
        className="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
        style={{
          background: 'var(--color-surface)',
          color: 'var(--color-fg)',
          border: '1px solid var(--color-border)',
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('theme.ariaPattern', { label: currentLabel })}
      >
        <span
          className="inline-block w-3 h-3 rounded-full shrink-0"
          style={{ background: current?.swatch ?? '#2563eb' }}
        />
        {currentLabel}
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
          <path d="M3 5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute right-0 mt-1 rounded-lg border overflow-hidden z-50"
          style={{
            background: 'var(--color-card)',
            borderColor: 'var(--color-border)',
            boxShadow: '0 4px 12px var(--color-shadow)',
            minWidth: '140px',
          }}
        >
          {THEME_LIST.map((opt) => (
            <li key={opt.id} role="option" aria-selected={opt.id === theme}>
              <button
                type="button"
                onClick={() => {
                  setTheme(opt.id as ThemeName);
                  setOpen(false);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm transition-colors"
                style={{
                  color: 'var(--color-fg)',
                  background: opt.id === theme ? 'var(--color-hover)' : 'transparent',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget.style.background = 'var(--color-hover)');
                }}
                onMouseLeave={(e) => {
                  if (opt.id !== theme) {
                    e.currentTarget.style.background = 'transparent';
                  }
                }}
              >
                <span
                  className="inline-block w-3 h-3 rounded-full shrink-0"
                  style={{ background: opt.swatch }}
                />
                {t(`theme.options.${opt.id}`)}
                {opt.id === theme && (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="ml-auto" aria-hidden>
                    <path d="M3 7.5l3 3 5-6" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
