import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useUiStore } from '@/store/ui-store';

type SidebarProps = {
  children: ReactNode;
};

/**
 * Collapsible left sidebar for all management tools.
 * Slides in/out; when closed the dashboard occupies the full width.
 */
export function Sidebar({ children }: SidebarProps): JSX.Element {
  const open = useUiStore((s) => s.sidebarOpen);
  const toggle = useUiStore((s) => s.toggleSidebar);
  const { t } = useTranslation();

  return (
    <>
      {/* Hamburger open button — only when the sidebar is closed */}
      {!open && (
        <button
          type="button"
          onClick={toggle}
          className="fixed top-3 left-3 z-[200] flex items-center justify-center w-9 h-9 rounded-lg shadow-md hover:opacity-90"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-fg)',
          }}
          aria-label={t('sidebar.open')}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path d="M3 5h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M3 9h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M3 13h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}

      {/* Backdrop (mobile) */}
      {open && (
        <div
          className="fixed inset-0 z-[149] bg-black/30 sm:hidden"
          onClick={toggle}
        />
      )}

      {/* Sidebar panel */}
      <aside
        className="fixed top-0 left-0 z-[150] h-full flex flex-col overflow-y-auto overflow-x-hidden shadow-xl"
        style={{
          width: '280px',
          background: 'var(--color-bg)',
          borderRight: '1px solid var(--color-border)',
          transform: open ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.25s ease',
        }}
      >
        {/* Sidebar header */}
        <header
          className="flex items-center gap-2 px-4 py-3 border-b shrink-0"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
          }}
        >
          <span
            className="text-base font-semibold flex-1"
            style={{ color: 'var(--color-fg)' }}
          >
            exceltocharts
          </span>
          <button
            type="button"
            onClick={toggle}
            className="shrink-0 flex items-center justify-center w-7 h-7 rounded hover:opacity-80"
            style={{ color: 'var(--color-muted)' }}
            aria-label={t('sidebar.close')}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path
                d="M2 2L12 12M12 2L2 12"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        {/* Sidebar body — management tools rendered as children */}
        <div className="flex-1 flex flex-col gap-1 p-3">
          {children}
        </div>
      </aside>
    </>
  );
}

/**
 * Sidebar section with an optional title.
 */
export function SidebarSection({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      {title && (
        <h3
          className="text-[11px] font-semibold uppercase tracking-wide px-1"
          style={{ color: 'var(--color-muted)' }}
        >
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}
