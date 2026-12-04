/**
 * PATCH /api/admin/enquiries/[id]/status
 *
 * Changes the status of an enquiry. When status is 'closed', reserved stock
 * is released via release_enquiry_stock().
 *
 * Body: { status: 'new' | 'contacted' | 'converted' | 'closed' }
 * Requires admin or staff session.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer';
import { createAdminClient } from '@/lib/supabase/admin';

const VALID_STATUSES = ['new', 'contacted', 'converted', 'closed'] as const;
type EnquiryStatus = (typeof VALID_STATUSES)[number];

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireCustomerApi();
  if (actor instanceof NextResponse) return actor;

  const { id } = await params;

  let body: { status?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  const newStatus = body.status as EnquiryStatus;
  if (!VALID_STATUSES.includes(newStatus)) {
    return fail(400, `status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  const admin = createAdminClient();

  // Verify the enquiry exists
  const { data: enquiry, error: fetchErr } = await admin
    .from('enquiries')
    .select('id, status, stock_released')
    .eq('id', id)
    .single();

  if (fetchErr || !enquiry) return fail(404, 'Enquiry not found.');
  if (enquiry.status === newStatus) return NextResponse.json({ ok: true });

  const enqData = enquiry;

  // If closing, release reserved stock first (idempotent)
  if (newStatus === 'closed' && !enqData.stock_released) {
    const { error: releaseErr } = await admin.rpc('release_enquiry_stock', {
      p_enquiry_id: id,
      p_actor_id: actor.id,
    });
    if (releaseErr) {
      console.error('enquiry status: release_enquiry_stock failed', releaseErr.message);
      return fail(500, 'Could not release stock. Please try again.');
    }
  }

  const { error: updateErr } = await admin
    .from('enquiries')
    .update({ status: newStatus })
    .eq('id', id);

  if (updateErr) {
    console.error('enquiry status: update failed', updateErr.message);
    return fail(500, 'Could not update status.');
  }

  return NextResponse.json({ ok: true });
}
