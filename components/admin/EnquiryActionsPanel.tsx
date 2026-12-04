'use client';

/**
 * EnquiryActionsPanel
 *
 * Client component in the enquiry detail sidebar.
 * - Status update (new → contacted → converted → closed)
 * - Closing an enquiry releases reserved stock
 * - WhatsApp quick-contact button
 */

import React from 'react';
import { useRouter } from 'next/navigation';
import { customerWhatsAppUrl } from '@/lib/whatsapp';

interface Props {
  enquiryId: string;
  currentStatus: string;
  customerName: string;
  phone: string;
  whatsappNumber: string;
  enquiryRef: string;
}

const STATUS_TRANSITIONS: Record<string, string[]> = {
  new: ['contacted', 'converted', 'closed'],
  contacted: ['converted', 'closed'],
  converted: ['closed'],
  closed: [],
};

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  contacted: 'Mark as Contacted',
  converted: 'Mark as Converted',
  closed: 'Close (Release Stock)',
};

const inputClass =
  'w-full px-[var(--spacing-3)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm text-[var(--color-earth-800)] focus:outline-none focus:border-[var(--color-brand-primary)] focus:ring-1 focus:ring-[var(--color-brand-primary)]/20';

const btnPrimary =
  'flex items-center justify-center gap-[var(--spacing-1)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-xs font-semibold hover:bg-[var(--color-earth-700)] transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]';

export function EnquiryActionsPanel({
  enquiryId,
  currentStatus,
  customerName,
  phone,
  whatsappNumber,
  enquiryRef,
}: Props) {
  const router = useRouter();
  const [selected, setSelected] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const transitions = STATUS_TRANSITIONS[currentStatus] ?? [];

  async function handleStatusUpdate() {
    if (!selected) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/enquiries/${enquiryId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: selected }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Failed to update status.');
        return;
      }
      setSuccess(
        `Status updated to "${selected}".${selected === 'closed' ? ' Reserved stock has been released.' : ''}`
      );
      setSelected('');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function openWhatsApp() {
    const target = whatsappNumber || phone;
    if (!target) return;
    const msg = `Hi ${customerName || 'there'}! 🏺 Regarding your Bhoomi Art enquiry *${enquiryRef}* — we'd love to confirm your order. Could you let us know if you're still interested?`;
    window.open(customerWhatsAppUrl(target, msg), '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)] flex flex-col gap-[var(--spacing-5)]">
      {/* Status update */}
      <div>
        <h3 className="heading-6 mb-[var(--spacing-1)]">Update Status</h3>
        {transitions.length === 0 ? (
          <p className="text-xs text-[var(--color-earth-500)] mt-[var(--spacing-2)]">
            No further actions available for this enquiry.
          </p>
        ) : (
          <div className="flex flex-col gap-[var(--spacing-3)] mt-[var(--spacing-3)]">
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className={inputClass}
              aria-label="New enquiry status"
            >
              <option value="">Move to…</option>
              {transitions.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s] ?? s}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleStatusUpdate}
              disabled={!selected || loading}
              className={btnPrimary}
            >
              {loading ? (
                <>
                  <span className="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  Updating…
                </>
              ) : (
                'Update'
              )}
            </button>
          </div>
        )}

        {success && (
          <p className="mt-[var(--spacing-2)] text-xs text-[var(--color-success)]">{success}</p>
        )}
        {error && (
          <p className="mt-[var(--spacing-2)] text-xs text-[var(--color-error)]">{error}</p>
        )}
      </div>

      {/* WhatsApp contact */}
      <div className="border-t border-[var(--color-earth-100)] pt-[var(--spacing-4)]">
        <h3 className="heading-6 mb-[var(--spacing-3)]">Contact Customer</h3>
        <button
          type="button"
          onClick={openWhatsApp}
          disabled={!whatsappNumber && !phone}
          className="w-full flex items-center justify-center gap-[var(--spacing-2)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] text-xs font-semibold transition-colors disabled:opacity-40"
          style={{ background: 'var(--color-forest-500)', color: 'white' }}
        >
          <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
          Message on WhatsApp
        </button>
        {!whatsappNumber && !phone && (
          <p className="text-xs text-[var(--color-earth-400)] mt-1 text-center">
            No phone number on file.
          </p>
        )}
      </div>
    </div>
  );
}
