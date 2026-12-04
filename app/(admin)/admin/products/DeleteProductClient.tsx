'use client';

/**
 * DeleteProductClient
 *
 * Trash-icon remove button for the products list.
 * - Disabled (with tooltip) when the product is already archived.
 * - Opens a confirmation Modal before acting.
 * - Calls DELETE /api/admin/products/[id] (archives the product).
 * - Shows a success or error toast that auto-dismisses after 4 s.
 */

import React from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface DeleteProductClientProps {
  productId: string;
  productName: string;
  disabled?: boolean;
}

type Feedback = { ok: true } | { ok: false; message: string };

export function DeleteProductClient({
  productId,
  productName,
  disabled,
}: DeleteProductClientProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<Feedback | null>(null);

  React.useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  async function handleConfirm() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/products/${productId}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      setModalOpen(false);
      if (!res.ok) {
        setFeedback({ ok: false, message: data.error ?? 'Failed to remove product.' });
        return;
      }
      setFeedback({ ok: true });
      router.refresh();
    } catch {
      setModalOpen(false);
      setFeedback({ ok: false, message: 'Network error — please try again.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Feedback toast */}
      {feedback && (
        <span
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 px-4 py-2.5 rounded-[var(--radius-lg)] text-sm font-semibold shadow-[var(--shadow-modal)] animate-fade-in"
          style={
            feedback.ok
              ? { background: 'var(--color-success)', color: '#fff' }
              : { background: 'var(--color-error)', color: '#fff' }
          }
          role="status"
          aria-live="polite"
        >
          {feedback.ok ? (
            <>
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2.5 8.5l3.5 3.5 7-7" />
              </svg>
              &ldquo;{productName}&rdquo; has been archived.
            </>
          ) : (
            <>
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 2l12 12M14 2L2 14" />
              </svg>
              {feedback.message}
            </>
          )}
        </span>
      )}

      {/* Trash icon trigger */}
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        disabled={disabled}
        title={disabled ? 'Already archived' : 'Remove product'}
        aria-label={disabled ? `${productName} is already archived` : `Remove ${productName}`}
        className={
          'p-1.5 rounded-[var(--radius-sm)] transition-colors ' +
          (disabled
            ? 'text-[var(--color-earth-200)] cursor-not-allowed'
            : 'text-[var(--color-earth-400)] hover:text-[var(--color-error)] hover:bg-[var(--color-error-light)]')
        }
      >
        <svg
          className="w-4 h-4"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 4h12M5 4V2h6v2M6 7v5M10 7v5M3 4l1 9h8l1-9" />
        </svg>
      </button>

      {/* Confirmation modal */}
      <Modal
        open={modalOpen}
        onClose={() => !loading && setModalOpen(false)}
        persistent={loading}
        title="Remove Product"
        size="sm"
      >
        <p className="text-sm text-[var(--color-earth-700)] mb-[var(--spacing-2)]">
          Are you sure you want to remove{' '}
          <span className="font-semibold text-[var(--color-earth-900)]">
            &ldquo;{productName}&rdquo;
          </span>
          ?
        </p>
        <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-6)]">
          The product will be archived and hidden from the storefront. You can restore it by
          changing its status back to Active.
        </p>

        <div className="flex justify-end gap-[var(--spacing-3)]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setModalOpen(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            loading={loading}
            onClick={handleConfirm}
          >
            Archive Product
          </Button>
        </div>
      </Modal>
    </>
  );
}
