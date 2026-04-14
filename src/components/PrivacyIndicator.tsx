import { useUiStore } from '@/store/ui-store';

/**
 * Privacy indicator — green lock icon + "Offline Mode" label.
 * Clicking opens the privacy detail modal.
 */
export function PrivacyIndicator(): JSX.Element {
  const setOpen = useUiStore((s) => s.setPrivacyModalOpen);

  return (
    <button
      type="button"
      id="privacy-indicator"
      onClick={() => setOpen(true)}
      className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
      style={{
        color: 'var(--color-success)',
        background: 'transparent',
        border: '1px solid var(--color-success)',
      }}
      aria-label="Privacy mode: Offline. Click for details."
    >
      {/* Lock icon — inline SVG, no network */}
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <rect x="3" y="11" width="18" height="11" rx="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
      </svg>
      Offline Mode
    </button>
  );
}
