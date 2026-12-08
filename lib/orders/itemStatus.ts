/**
 * Order line statuses and the moves admin can make by hand.
 *
 * Safe to import from client and server. Return and refund statuses are NOT here:
 * they change through the returns and refunds screens so the return/refund records
 * and the line status can never disagree.
 */

export const ITEM_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['customization_in_progress', 'ready_for_dispatch', 'cancelled'],
  customization_in_progress: ['ready_for_dispatch', 'cancelled'],
  ready_for_dispatch: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  cancellation_requested: ['cancelled', 'confirmed'],
};

export const ITEM_ACTION_LABELS: Record<string, string> = {
  confirmed: 'Confirm',
  processing: 'Mark processing',
  customization_in_progress: 'Mark customizing',
  ready_for_dispatch: 'Ready for dispatch',
  shipped: 'Mark shipped',
  delivered: 'Mark delivered',
  cancelled: 'Cancel',
};

export function nextStatuses(status: string): string[] {
  return ITEM_TRANSITIONS[status] ?? [];
}

/** Statuses that belong to the returns / refunds screens. */
export function isReturnOrRefundStatus(status: string): boolean {
  return (
    status.startsWith('return') ||
    status === 'returned' ||
    status.startsWith('refund') ||
    status === 'partially_refunded' ||
    status === 'refunded'
  );
}

/** Statuses from which a customer/staff can still cancel (before shipment). */
export const CANCELLABLE_STATUSES = new Set([
  'pending',
  'confirmed',
  'processing',
  'customization_in_progress',
  'ready_for_dispatch',
  'cancellation_requested',
]);

/** All statuses an item can be reverted TO by an admin. */
export const REVERT_TARGET_STATUSES: { value: string; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'processing', label: 'Processing' },
  { value: 'customization_in_progress', label: 'Customization in progress' },
  { value: 'ready_for_dispatch', label: 'Ready for dispatch' },
  { value: 'shipped', label: 'Shipped' },
];
