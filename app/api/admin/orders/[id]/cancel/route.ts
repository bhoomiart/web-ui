/**
 * POST /api/admin/orders/[id]/cancel
 *
 * Cancels all cancellable items on an order.
 * Blocked once any item is at 'shipped' or 'delivered'.
 * Returns reserved inventory to available stock.
 *
 * Body: { notes?: string }
 *
 * Accessible to admin and staff.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { CANCELLABLE_STATUSES } from '@/lib/orders/itemStatus';

type Params = { params: Promise<{ id: string }> };

/** Statuses that permanently block cancellation. */
const BLOCKS_CANCEL = new Set(['shipped', 'delivered']);

export async function POST(request: NextRequest, { params }: Params) {
  const auth = await requireStaffApi(request);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { notes?: string };

  const admin = createAdminClient();

  // Fetch items with their product/variant so we can release stock
  const { data: items, error: fetchErr } = await admin
    .from('order_items')
    .select('id, status, product_id, variant_id, quantity')
    .eq('order_id', id);

  if (fetchErr || !items || items.length === 0) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Block if any item is already shipped or delivered
  const blocker = items.find((i) => BLOCKS_CANCEL.has(i.status));
  if (blocker) {
    return NextResponse.json(
      {
        error: `Cannot cancel — item is already '${blocker.status}'. Cancellation is only allowed before shipment.`,
      },
      { status: 422 }
    );
  }

  // Only cancel items that are in a cancellable state
  const toCancel = items.filter((i) => CANCELLABLE_STATUSES.has(i.status));
  if (toCancel.length === 0) {
    return NextResponse.json({ error: 'No cancellable items on this order.' }, { status: 422 });
  }

  const itemIds = toCancel.map((i) => i.id);
  const notes = body.notes ?? 'Order cancelled';

  // Cancel items
  const { error: updateErr } = await admin
    .from('order_items')
    .update({ status: 'cancelled' })
    .in('id', itemIds);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  // Release reserved stock for each cancelled item
  for (const item of toCancel) {
    const { data: inv } = await admin
      .from('inventory')
      .select('id, reserved_stock, available_stock')
      .eq('product_id', item.product_id)
      .eq('tracking_enabled', true)
      .maybeSingle();

    if (inv) {
      await admin
        .from('inventory')
        .update({
          // available_stock is a generated column (total_stock - reserved_stock).
          // Only decrement reserved_stock; Postgres recomputes available_stock automatically.
          reserved_stock: Math.max(0, (inv.reserved_stock ?? 0) - item.quantity),
        } as never)
        .eq('id', inv.id);
    }
  }

  // Record history for each cancelled item
  const historyRows = toCancel.map((item) => ({
    order_id: id,
    order_item_id: item.id,
    previous_status: item.status,
    new_status: 'cancelled',
    notes,
    actor_id: auth.user.id,
  }));

  await admin.from('order_status_history').insert(historyRows);

  return NextResponse.json({ success: true, cancelled: toCancel.length });
}
