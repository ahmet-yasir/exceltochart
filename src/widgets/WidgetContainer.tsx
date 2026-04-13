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
        className="flex items-center px-4 py-2 text-sm font-medium border-b shrink-0"
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          color: 'var(--color-fg)',
        }}
      >
        {title}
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
