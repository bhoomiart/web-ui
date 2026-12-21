'use client';

/**
 * OrderActionsPanel
 *
 * Client component that lives in the admin order detail sidebar.
 * - "All items" status update (forward moves)
 * - Cancel order (pre-shipment only)
 * - Revert status (admin only — moves items back to any previous status)
 * - Payment status update
 * - WhatsApp customer contact
 */

import React from 'react';
import { useRouter } from 'next/navigation';
import { OrderStatusBadge } from './OrderStatusBadge';
import { templates, customerWhatsAppUrl } from '@/lib/whatsapp';
import {
  ITEM_ACTION_LABELS,
  REVERT_TARGET_STATUSES,
  CANCELLABLE_STATUSES,
  nextStatuses,
} from '@/lib/orders/itemStatus';

interface OrderActionsPanelProps {
  orderId: string;
  currentStatus: string;
  currentPaymentStatus: string;
  customerName: string;
  phone: string;
  orderNumber: string;
  itemStatuses: string[];
  /** True when the signed-in user is an admin (revert is admin-only) */
  isAdmin: boolean;
  /** Pricing breakdown for WhatsApp confirmation messages */
  subtotal?: number;
  shippingFee?: number;
  discountAmount?: number;
  totalAmount?: number;
}

const STATUS_LABELS = ITEM_ACTION_LABELS;

const WA_TEMPLATES: Record<
  string,
  (
    name: string,
    orderNum: string,
    pricing?: { subtotal: number; shippingFee: number; discountAmount: number; total: number }
  ) => string
> = {
  confirmed: (n, o, pricing) => templates.orderConfirmation(n, o, pricing),
  processing: (n, o) => templates.processingUpdate(n, o),
  ready_for_dispatch: (n, o) =>
    templates.processingUpdate(n, o, 'Your order is packed and ready to ship!'),
  shipped: (n, o) => templates.dispatchUpdate(n, o),
  delivered: (n, o) => templates.deliveryConfirmation(n, o),
  cancelled: (n, o) => templates.cancellationUpdate(n, o),
  return_approved: (n, o) => templates.returnRefundUpdate(n, o, 'return_approved'),
};

export function OrderActionsPanel({
  orderId,
  currentStatus,
  currentPaymentStatus,
  customerName,
  phone,
  orderNumber,
  itemStatuses,
  isAdmin,
  subtotal,
  shippingFee,
  discountAmount,
  totalAmount,
}: OrderActionsPanelProps) {
  const router = useRouter();
  const [selectedStatus, setSelectedStatus] = React.useState('');
  const [statusNotes, setStatusNotes] = React.useState('');
  const [paymentStatus, setPaymentStatus] = React.useState(currentPaymentStatus);
  const [paymentNotes, setPaymentNotes] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  // Cancel state
  const [cancelNotes, setCancelNotes] = React.useState('');
  const [cancelLoading, setCancelLoading] = React.useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = React.useState(false);

  // Revert state (admin only)
  const [revertStatus, setRevertStatus] = React.useState('');
  const [revertNotes, setRevertNotes] = React.useState('');
  const [revertLoading, setRevertLoading] = React.useState(false);

  // Derived
  const transitions = [...new Set(itemStatuses.flatMap((st) => nextStatuses(st)))];
  const canCancel =
    !itemStatuses.some((s) => s === 'shipped' || s === 'delivered') &&
    itemStatuses.some((s) => CANCELLABLE_STATUSES.has(s));

  async function handleStatusUpdate() {
    if (!selectedStatus) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: selectedStatus, notes: statusNotes || undefined }),
      });
      const data = (await res.json()) as { error?: string; updated?: number; skipped?: number };
      if (!res.ok) {
        setError(data.error ?? 'Failed to update status.');
        return;
      }
      setSuccess(
        `${data.updated ?? 0} item(s) moved to "${selectedStatus.replace(/_/g, ' ')}"` +
          (data.skipped ? `, ${data.skipped} skipped (not at a stage that allows it).` : '.')
      );
      setSelectedStatus('');
      setStatusNotes('');
      router.refresh();
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePaymentUpdate() {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/payment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_status: paymentStatus,
          payment_notes: paymentNotes || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Failed to update payment.');
        return;
      }
      setSuccess('Payment status updated.');
      setPaymentNotes('');
      router.refresh();
    } catch {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    setCancelLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: cancelNotes || 'Order cancelled by staff' }),
      });
      const data = (await res.json()) as { error?: string; cancelled?: number };
      if (!res.ok) {
        setError(data.error ?? 'Failed to cancel order.');
        return;
      }
      setSuccess(`Order cancelled — ${data.cancelled ?? 0} item(s) updated.`);
      setCancelNotes('');
      setShowCancelConfirm(false);
      router.refresh();
    } catch {
      setError('Network error.');
    } finally {
      setCancelLoading(false);
    }
  }

  async function handleRevert() {
    if (!revertStatus) return;
    setRevertLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/revert`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: revertStatus, notes: revertNotes || undefined }),
      });
      const data = (await res.json()) as { error?: string; reverted?: number };
      if (!res.ok) {
        setError(data.error ?? 'Failed to revert status.');
        return;
      }
      setSuccess(`Reverted ${data.reverted ?? 0} item(s) to "${revertStatus.replace(/_/g, ' ')}".`);
      setRevertStatus('');
      setRevertNotes('');
      router.refresh();
    } catch {
      setError('Network error.');
    } finally {
      setRevertLoading(false);
    }
  }

  function openWhatsApp(template?: string) {
    const pricing =
      template === 'confirmed' && subtotal !== undefined && totalAmount !== undefined
        ? {
            subtotal,
            shippingFee: shippingFee ?? 0,
            discountAmount: discountAmount ?? 0,
            total: totalAmount,
          }
        : undefined;
    const msg = template
      ? (WA_TEMPLATES[template]?.(customerName, orderNumber, pricing) ?? templates.generalEnquiry())
      : `Hi ${customerName}! Regarding your Bhoomi Art order #${orderNumber}.`;
    window.open(customerWhatsAppUrl(phone, msg), '_blank', 'noopener,noreferrer');
  }

  const inputClass =
    'w-full px-[var(--spacing-3)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm text-[var(--color-earth-800)] focus:outline-none focus:border-[var(--color-brand-primary)] focus:ring-1 focus:ring-[var(--color-brand-primary)]/20';
  const btnPrimary =
    'flex items-center justify-center gap-[var(--spacing-1)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-xs font-semibold hover:bg-[var(--color-earth-700)] transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]';

  return (
    <div className="flex flex-col gap-[var(--spacing-5)]">
      {/* Status update */}
      <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
        <h3 className="heading-6 mb-[var(--spacing-1)]">Order Status</h3>
        <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-4)]">
          Follows the items. Use the buttons here to move all items at once, or change one item in
          the table.
        </p>

        <div className="flex items-center justify-between mb-[var(--spacing-4)]">
          <span className="text-sm text-[var(--color-earth-500)]">Current</span>
          <OrderStatusBadge status={currentStatus} />
        </div>

        {transitions.length > 0 ? (
          <div className="flex flex-col gap-[var(--spacing-3)]">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className={inputClass}
              aria-label="New status for all items"
            >
              <option value="">Move all items to…</option>
              {transitions.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s] ?? s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <textarea
              value={statusNotes}
              onChange={(e) => setStatusNotes(e.target.value)}
              placeholder="Optional notes for this status change…"
              rows={2}
              className={inputClass}
            />
            <button
              type="button"
              onClick={handleStatusUpdate}
              disabled={!selectedStatus || loading}
              className={btnPrimary}
            >
              {loading ? (
                <span
                  className="w-3 h-3 rounded-full border border-white border-t-transparent animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              Update All Items
            </button>

            {/* Quick WhatsApp for the selected transition */}
            {selectedStatus && WA_TEMPLATES[selectedStatus] && (
              <button
                type="button"
                onClick={() => openWhatsApp(selectedStatus)}
                className="flex items-center justify-center gap-[var(--spacing-1)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] border border-[var(--color-forest-500)] text-[var(--color-forest-500)] text-xs font-semibold hover:bg-[var(--color-forest-50)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-forest-500)]"
              >
                <svg
                  aria-hidden="true"
                  className="w-3.5 h-3.5"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Also notify customer
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-[var(--color-earth-400)] italic">
            No item can be moved by hand right now. Returns and refunds are handled on their own
            pages.
          </p>
        )}

        {error && (
          <p role="alert" className="mt-[var(--spacing-2)] text-xs text-[var(--color-error)]">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="mt-[var(--spacing-2)] text-xs text-[var(--color-success)]">
            {success}
          </p>
        )}
      </div>

      {/* Cancel order */}
      {canCancel && (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
          <h3 className="heading-6 mb-[var(--spacing-1)]">Cancel Order</h3>
          <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-3)]">
            Cancels all items and releases reserved stock. Not available once shipped.
          </p>
          {!showCancelConfirm ? (
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              className="w-full flex items-center justify-center gap-[var(--spacing-2)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] border border-[var(--color-error)] text-[var(--color-error)] text-xs font-semibold hover:bg-[var(--color-error)]/5 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              Cancel Order
            </button>
          ) : (
            <div className="flex flex-col gap-[var(--spacing-3)]">
              <textarea
                value={cancelNotes}
                onChange={(e) => setCancelNotes(e.target.value)}
                placeholder="Reason for cancellation (optional)…"
                rows={2}
                className={inputClass}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  className="flex-1 px-3 py-1.5 rounded-[var(--radius-button)] border border-[var(--color-earth-200)] text-xs font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)] transition-colors"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={cancelLoading}
                  className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 rounded-[var(--radius-button)] bg-[var(--color-error)] text-white text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                >
                  {cancelLoading && (
                    <span className="w-3 h-3 rounded-full border border-white border-t-transparent animate-spin" />
                  )}
                  Confirm Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Revert status (admin only) */}
      {isAdmin && (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
          <h3 className="heading-6 mb-[var(--spacing-1)]">Revert Status</h3>
          <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-3)]">
            Move all items back to a previous status. Use to correct accidental updates.
          </p>
          <div className="flex flex-col gap-[var(--spacing-3)]">
            <select
              value={revertStatus}
              onChange={(e) => setRevertStatus(e.target.value)}
              className={inputClass}
              aria-label="Revert all items to…"
            >
              <option value="">Revert all items to…</option>
              {REVERT_TARGET_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <textarea
              value={revertNotes}
              onChange={(e) => setRevertNotes(e.target.value)}
              placeholder="Reason for revert (optional)…"
              rows={2}
              className={inputClass}
            />
            <button
              type="button"
              onClick={handleRevert}
              disabled={!revertStatus || revertLoading}
              className="flex items-center justify-center gap-[var(--spacing-1)] px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] bg-[var(--color-earth-700)] text-white text-xs font-semibold hover:bg-[var(--color-earth-800)] transition-colors disabled:opacity-50"
            >
              {revertLoading && (
                <span className="w-3 h-3 rounded-full border border-white border-t-transparent animate-spin" />
              )}
              Revert Status
            </button>
          </div>
        </div>
      )}

      {/* Payment */}
      <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
        <h3 className="heading-6 mb-[var(--spacing-4)]">Payment</h3>
        <div className="flex flex-col gap-[var(--spacing-3)]">
          <select
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className={inputClass}
            aria-label="Payment status"
          >
            <option value="pending">Pending</option>
            <option value="received">Received</option>
            <option value="failed">Failed</option>
          </select>
          <input
            type="text"
            value={paymentNotes}
            onChange={(e) => setPaymentNotes(e.target.value)}
            placeholder="UPI/bank reference (optional)"
            className={inputClass}
          />
          <button
            type="button"
            onClick={handlePaymentUpdate}
            disabled={loading}
            className={btnPrimary}
          >
            Update Payment
          </button>
        </div>
      </div>

      {/* WhatsApp contact */}
      <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
        <h3 className="heading-6 mb-[var(--spacing-3)]">Contact Customer</h3>
        <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-3)]">
          Opens WhatsApp with a pre-filled message.
        </p>
        <div className="flex flex-col gap-[var(--spacing-2)]">
          <button
            type="button"
            onClick={() => openWhatsApp()}
            className="flex items-center gap-[var(--spacing-2)] px-[var(--spacing-3)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-forest-400)] text-[var(--color-forest-500)] text-xs font-semibold hover:bg-[var(--color-forest-50)] transition-colors text-left"
          >
            <svg
              aria-hidden="true"
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            General enquiry
          </button>
        </div>
      </div>
    </div>
  );
}
