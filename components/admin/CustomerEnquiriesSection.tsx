'use client';

/**
 * CustomerEnquiriesSection
 *
 * Displays a customer's enquiries in a table with:
 * - View link → /admin/enquiries/[id]
 * - Delete with confirm modal (releases stock automatically)
 *
 * Rendered inside the customer detail page (Server Component passes
 * the initial list; this component refreshes on delete).
 */

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import type { Enquiry } from '@/lib/db/enquiries';

interface Props {
  enquiries: Enquiry[];
}

const STATUS_STYLES: Record<string, { label: string; color: string; bg: string }> = {
  new: { label: 'New', color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  contacted: {
    label: 'Contacted',
    color: 'var(--color-brand-primary)',
    bg: 'var(--color-earth-100)',
  },
  converted: {
    label: 'Converted',
    color: 'var(--color-success)',
    bg: 'var(--color-success-light)',
  },
  closed: { label: 'Closed', color: 'var(--color-earth-500)', bg: 'var(--color-earth-100)' },
};

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

type Feedback = { ok: true; ref: string } | { ok: false; message: string };

export function CustomerEnquiriesSection({ enquiries }: Props) {
  const router = useRouter();
  const [toDelete, setToDelete] = React.useState<Enquiry | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<Feedback | null>(null);

  React.useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  async function handleDelete() {
    if (!toDelete) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/enquiries/${toDelete.id}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      setToDelete(null);
      if (!res.ok) {
        setFeedback({ ok: false, message: data.error ?? 'Failed to delete enquiry.' });
        return;
      }
      setFeedback({ ok: true, ref: toDelete.enquiry_ref });
      router.refresh();
    } catch {
      setToDelete(null);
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
              Enquiry {feedback.ref} deleted.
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

      {/* Table */}
      {enquiries.length === 0 ? (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] flex items-center justify-center py-[var(--spacing-10)]">
          <p className="text-sm text-[var(--color-earth-500)]">No enquiries yet.</p>
        </div>
      ) : (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-earth-50)] border-b border-[var(--color-earth-100)]">
                <tr>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Ref
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Items
                  </th>
                  <th className="text-right px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Est. Total
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Status
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Date
                  </th>
                  <th className="px-[var(--spacing-4)] py-[var(--spacing-3)]" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-earth-100)]">
                {enquiries.map((enq) => {
                  const cfg = STATUS_STYLES[enq.status] ?? STATUS_STYLES.closed;
                  const itemCount = enq.enquiry_items?.length ?? 0;
                  return (
                    <tr key={enq.id} className="hover:bg-[var(--color-earth-50)] transition-colors">
                      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] font-medium text-[var(--color-earth-800)]">
                        {enq.enquiry_ref}
                      </td>
                      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-[var(--color-earth-600)]">
                        {itemCount} {itemCount === 1 ? 'item' : 'items'}
                      </td>
                      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right font-semibold text-[var(--color-earth-800)]">
                        {fmt(enq.estimated_total)}
                      </td>
                      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                        <span
                          className="inline-flex items-center px-[var(--spacing-2)] py-0.5 rounded-[var(--radius-full)] text-xs font-semibold"
                          style={{ color: cfg.color, background: cfg.bg }}
                        >
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-[var(--color-earth-500)]">
                        {formatDate(enq.created_at)}
                      </td>
                      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                        <div className="flex items-center justify-end gap-[var(--spacing-3)]">
                          <Link
                            href={`/admin/enquiries/${enq.id}`}
                            className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
                          >
                            View →
                          </Link>
                          <button
                            type="button"
                            onClick={() => setToDelete(enq)}
                            aria-label={`Delete enquiry ${enq.enquiry_ref}`}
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
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirm delete modal */}
      <Modal
        open={!!toDelete}
        onClose={() => !loading && setToDelete(null)}
        persistent={loading}
        title="Delete Enquiry"
        size="sm"
      >
        <p className="text-sm text-[var(--color-earth-700)] mb-[var(--spacing-2)]">
          Are you sure you want to delete enquiry{' '}
          <span className="font-semibold text-[var(--color-earth-900)]">
            {toDelete?.enquiry_ref}
          </span>
          ?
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
            onClick={() => setToDelete(null)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            loading={loading}
            onClick={handleDelete}
          >
            Delete Enquiry
          </Button>
        </div>
      </Modal>
    </>
  );
}
