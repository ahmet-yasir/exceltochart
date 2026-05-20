import { type ReactNode } from 'react';

type SidebarProps = {
  children: ReactNode;
};

/**
 * Left management sidebar. Always rendered at 280px width — the
 * collapse/hamburger affordance was removed in Phase 11 batch 1.2 as
 * part of the migration toward the rail + sub-panel architecture
 * (replaces this shell in batch 2.1).
 */
export function Sidebar({ children }: SidebarProps): JSX.Element {
  return (
    <aside
      className="fixed top-0 left-0 z-[150] h-full flex flex-col overflow-y-auto overflow-x-hidden shadow-xl"
      style={{
        width: '280px',
        background: 'var(--color-bg)',
        borderRight: '1px solid var(--color-border)',
      }}
    >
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
      </header>

      <div className="flex-1 flex flex-col gap-1 p-3">{children}</div>
    </aside>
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
