/**
 * DELETE /api/admin/enquiries/[id]
 *
 * Permanently deletes an enquiry and its items (cascade).
 * If the enquiry has reserved stock and has not been closed yet,
 * stock is released first via release_enquiry_stock().
 *
 * Requires admin or staff session.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer';
import { createAdminClient } from '@/lib/supabase/admin';

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await requireCustomerApi();
  if (actor instanceof NextResponse) return actor;

  const { id } = await params;
  const admin = createAdminClient();

  // Verify the enquiry exists
  const { data: enquiry, error: fetchErr } = await admin
    .from('enquiries')
    .select('id, status, stock_released')
    .eq('id', id)
    .single();

  if (fetchErr || !enquiry) return fail(404, 'Enquiry not found.');

  // Release reserved stock if not already done
  if (!enquiry.stock_released && enquiry.status !== 'closed') {
    const { error: releaseErr } = await admin.rpc('release_enquiry_stock', {
      p_enquiry_id: id,
      p_actor_id: actor.id,
    });
    if (releaseErr) {
      console.error('enquiry delete: release_enquiry_stock failed', releaseErr.message);
      return fail(500, 'Could not release reserved stock. Please try again.');
    }
  }

  // Delete the enquiry (enquiry_items cascade via FK)
  const { error: deleteErr } = await admin.from('enquiries').delete().eq('id', id);

  if (deleteErr) {
    console.error('enquiry delete: failed', deleteErr.message);
    return fail(500, 'Could not delete enquiry.');
  }

  return NextResponse.json({ ok: true });
}
