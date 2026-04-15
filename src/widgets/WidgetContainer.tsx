import { Component, type ErrorInfo, type ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Error boundary (class component — React requirement)
// ---------------------------------------------------------------------------

type ErrorBoundaryProps = { children: ReactNode; title: string };
type ErrorBoundaryState = { error: string | null };

class WidgetErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(err: Error): ErrorBoundaryState {
    return { error: err.message };
  }

  override componentDidCatch(err: Error, info: ErrorInfo): void {
    console.error(`[WidgetError] ${this.props.title}:`, err, info);
  }

  override render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex items-center justify-center h-full p-4 text-sm"
          style={{ color: 'var(--color-danger)' }}>
          Error: {this.state.error}
        </div>
      );
    }
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Loading spinner
// ---------------------------------------------------------------------------

/** Simple CSS spinner — no external assets. */
function LoadingOverlay(): JSX.Element {
  return (
    <div className="absolute inset-0 flex items-center justify-center"
      style={{ background: 'color-mix(in srgb, var(--color-bg) 70%, transparent)' }}>
      <div className="spinner" aria-label="Loading" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// WidgetContainer
// ---------------------------------------------------------------------------

type WidgetContainerProps = {
  title: string;
  isLoading?: boolean;
  error?: string | null;
  children: ReactNode;
  className?: string;
  /** Show the drag handle in the title bar. Default: true. */
  draggable?: boolean;
  /** When provided, renders a × button in the title bar. */
  onRemove?: (() => void) | undefined;
};

/**
 * Generic wrapper for all dashboard widgets.
 * Provides: title bar, loading overlay, error boundary, consistent sizing.
 */
export function WidgetContainer({
  title,
  isLoading = false,
  error,
  children,
  className = '',
  draggable = true,
  onRemove,
}: WidgetContainerProps): JSX.Element {
  return (
    <section
      className={`relative flex flex-col rounded-lg border overflow-hidden ${className}`}
      style={{
        background: 'var(--color-bg)',
        borderColor: 'var(--color-border)',
      }}
    >
      {/* Title bar */}
      <header
        className="flex items-center gap-2 px-3 py-2 text-sm font-medium border-b shrink-0"
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-fg)',
        }}
      >
        {draggable && (
          <span
            className="widget-drag-handle flex items-center shrink-0"
            style={{ cursor: 'grab', color: 'var(--color-muted)' }}
            aria-label="Drag to reorder"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
              <circle cx="4" cy="3" r="1.2" />
              <circle cx="10" cy="3" r="1.2" />
              <circle cx="4" cy="7" r="1.2" />
              <circle cx="10" cy="7" r="1.2" />
              <circle cx="4" cy="11" r="1.2" />
              <circle cx="10" cy="11" r="1.2" />
            </svg>
          </span>
        )}
        <span className="truncate flex-1">{title}</span>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${title}`}
            className="shrink-0 flex items-center justify-center w-5 h-5 rounded hover:opacity-80"
            style={{ color: 'var(--color-muted)' }}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path
                d="M2 2 L10 10 M10 2 L2 10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </header>

      {/* Body */}
      <div className="relative flex-1 min-h-0">
        <WidgetErrorBoundary title={title}>
          {error ? (
            <div
              className="flex items-center justify-center h-full p-4 text-sm"
              style={{ color: 'var(--color-danger)' }}
              role="alert"
            >
              {error}
            </div>
          ) : (
            children
          )}
        </WidgetErrorBoundary>
        {isLoading && <LoadingOverlay />}
      </div>
    </section>
  );
}
