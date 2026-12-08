/**
 * PATCH /api/admin/orders/[id]/revert
 *
 * Admin-only. Moves all order items back to a previous status,
 * bypassing the normal forward-only transition rules.
 *
 * Body: { status: string, notes?: string }
 *
 * Blocked targets: delivered, cancelled, and any return/refund status
 * (those have their own workflows and should not be reverted this way).
 *
 * Every change is recorded in order_status_history.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { REVERT_TARGET_STATUSES, isReturnOrRefundStatus } from '@/lib/orders/itemStatus';

type Params = { params: Promise<{ id: string }> };

const REVERT_ALLOWED = new Set(REVERT_TARGET_STATUSES.map((s) => s.value));

export async function PATCH(request: NextRequest, { params }: Params) {
  const auth = await requireAdminApi(request);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;

  const body = (await request.json()) as { status?: string; notes?: string };
  if (!body.status) {
    return NextResponse.json({ error: 'status is required.' }, { status: 400 });
  }

  if (!REVERT_ALLOWED.has(body.status) || isReturnOrRefundStatus(body.status)) {
    return NextResponse.json(
      {
        error: `Cannot revert to '${body.status}'. Allowed targets: ${[...REVERT_ALLOWED].join(', ')}.`,
      },
      { status: 422 }
    );
  }

  const admin = createAdminClient();

  // Fetch current items
  const { data: items, error: fetchErr } = await admin
    .from('order_items')
    .select('id, status')
    .eq('order_id', id);

  if (fetchErr || !items || items.length === 0) {
    return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  }

  // Skip items already at the target status or in a return/refund state
  const toUpdate = items.filter(
    (i) => i.status !== body.status && !isReturnOrRefundStatus(i.status)
  );

  if (toUpdate.length === 0) {
    return NextResponse.json(
      { error: 'All items are already at that status or in a return/refund state.' },
      { status: 422 }
    );
  }

  const itemIds = toUpdate.map((i) => i.id);

  // Update item statuses
  const { error: updateErr } = await admin
    .from('order_items')
    .update({ status: body.status as never })
    .in('id', itemIds);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  // Record history for each item
  const historyRows = toUpdate.map((item) => ({
    order_id: id,
    order_item_id: item.id,
    previous_status: item.status,
    new_status: body.status!,
    notes: body.notes ?? `Reverted by admin from '${item.status}' to '${body.status}'`,
    actor_id: auth.user.id,
  }));

  const { error: histErr } = await admin.from('order_status_history').insert(historyRows);
  if (histErr) {
    console.error('revert: history insert failed', histErr);
  }

  return NextResponse.json({ success: true, reverted: toUpdate.length });
}
