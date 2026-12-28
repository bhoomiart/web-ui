'use client';

/**
 * DeleteEnquiryButton
 *
 * Reusable trash-icon button for deleting an enquiry.
 * - Opens a confirm modal before acting
 * - Calls DELETE /api/admin/enquiries/[id]
 * - On success: calls onDeleted() so the parent can redirect or refresh
 * - Shows a brief toast feedback
 *
 * Used in:
 *  - Enquiry list page (icon only, inline in each row)
 *  - Enquiry detail page (full button in the actions panel)
 */

import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

interface Props {
  enquiryId: string;
  enquiryRef: string;
  /** Called after a successful delete — parent handles redirect/refresh */
  onDeleted: () => void;
  /** 'icon' renders a small trash icon button; 'button' renders a full destructive button */
  variant?: 'icon' | 'button';
}

type Feedback = { ok: true } | { ok: false; message: string };

export function DeleteEnquiryButton({ enquiryId, enquiryRef, onDeleted, variant = 'icon' }: Props) {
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
      const res = await fetch(`/api/admin/enquiries/${enquiryId}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      setModalOpen(false);
      if (!res.ok) {
        setFeedback({ ok: false, message: data.error ?? 'Failed to delete enquiry.' });
        return;
      }
      setFeedback({ ok: true });
      onDeleted();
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
              Enquiry {enquiryRef} deleted.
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
              {(feedback as { ok: false; message: string }).message}
            </>
          )}
        </span>
      )}

      {/* Trigger */}
      {variant === 'icon' ? (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          aria-label={`Delete enquiry ${enquiryRef}`}
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--color-earth-400)] hover:text-[var(--color-error)] hover:bg-[var(--color-error-light)] transition-colors"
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
      ) : (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full flex items-center justify-center gap-[var(--spacing-2)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] border border-[var(--color-error)] text-[var(--color-error)] text-xs font-semibold hover:bg-[var(--color-error-light)] transition-colors"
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
          Delete Enquiry
        </button>
      )}

      {/* Confirm modal */}
      <Modal
        open={modalOpen}
        onClose={() => !loading && setModalOpen(false)}
        persistent={loading}
        title="Delete Enquiry"
        size="sm"
      >
        <p className="text-sm text-[var(--color-earth-700)] mb-[var(--spacing-2)]">
          Are you sure you want to delete enquiry{' '}
          <span className="font-semibold text-[var(--color-earth-900)]">{enquiryRef}</span>?
        </p>
        <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-6)]">
          This will permanently remove the enquiry and all its items. Any reserved stock will be
          released first. This action cannot be undone.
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
            Delete Enquiry
          </Button>
        </div>
      </Modal>
    </>
  );
}
