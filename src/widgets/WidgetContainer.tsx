import { Component, type ErrorInfo, type ReactNode, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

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
// Fullscreen modal
// ---------------------------------------------------------------------------

type FullscreenModalProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  isLoading?: boolean;
};

function FullscreenModal({
  title,
  onClose,
  children,
  isLoading,
}: FullscreenModalProps): JSX.Element {
  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-6"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex flex-col rounded-xl border overflow-hidden"
        style={{
          background: 'var(--color-bg)',
          borderColor: 'var(--color-border)',
          width: '90vw',
          height: '85vh',
        }}
      >
        {/* Modal header */}
        <header
          className="flex items-center gap-2 px-4 py-3 text-base font-medium border-b shrink-0"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            color: 'var(--color-fg)',
          }}
        >
          <span className="flex-1 truncate">{title}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tam ekrandan çık"
            className="shrink-0 flex items-center justify-center w-8 h-8 rounded hover:opacity-80"
            style={{ color: 'var(--color-muted)' }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path
                d="M3 3 L13 13 M13 3 L3 13"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        {/* Modal body */}
        <div className="relative flex-1 min-h-0">
          {children}
          {isLoading && <LoadingOverlay />}
        </div>
      </div>
    </div>,
    document.body,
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
  /** Show an expand-to-fullscreen button. Default: false. */
  expandable?: boolean;
};

/**
 * Generic wrapper for all dashboard widgets.
 * Provides: title bar, loading overlay, error boundary, consistent sizing,
 * and optional fullscreen expand modal.
 */
export function WidgetContainer({
  title,
  isLoading = false,
  error,
  children,
  className = '',
  draggable = true,
  onRemove,
  expandable = false,
}: WidgetContainerProps): JSX.Element {
  const [expanded, setExpanded] = useState(false);

  const body = (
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
  );

  return (
    <>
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
          {expandable && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Tam ekran"
              className="shrink-0 flex items-center justify-center w-5 h-5 rounded hover:opacity-80"
              style={{ color: 'var(--color-muted)' }}
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                <path
                  d="M1 4V1h3M8 1h3v3M11 8v3H8M4 11H1V8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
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
          {body}
          {isLoading && <LoadingOverlay />}
        </div>
      </section>

      {/* Fullscreen modal */}
      {expanded && (
        <FullscreenModal
          title={title}
          onClose={() => setExpanded(false)}
          isLoading={isLoading}
        >
          {body}
        </FullscreenModal>
      )}
    </>
  );
}
