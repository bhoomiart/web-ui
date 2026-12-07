/**
 * PATCH /api/admin/customers/[id]
 *
 * Staff-only endpoint. Updates a customer's full_name and whatsapp_number.
 * Never touches role, email, or any other column.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';

const PHONE_RE = /^\+?[0-9]{10,15}$/;

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff();
  if (actor instanceof NextResponse) return actor;

  const { id } = await params;
  if (!id) return NextResponse.json({ error: 'Missing customer ID.' }, { status: 400 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });

  const fullName = typeof body.full_name === 'string' ? body.full_name.trim().slice(0, 120) : '';
  const whatsappNumber =
    typeof body.whatsapp_number === 'string'
      ? body.whatsapp_number.trim().replace(/\s/g, '').slice(0, 20)
      : '';

  if (!fullName) {
    return NextResponse.json(
      { error: 'Full name is required.', field: 'full_name' },
      { status: 400 }
    );
  }
  if (whatsappNumber && !PHONE_RE.test(whatsappNumber)) {
    return NextResponse.json(
      { error: 'Enter a valid WhatsApp number (10 to 15 digits).', field: 'whatsapp_number' },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // Verify the target is a customer (not admin/staff) before writing
  const { data: profile, error: fetchError } = await admin
    .from('profiles')
    .select('id, role')
    .eq('id', id)
    .single();

  if (fetchError || !profile) {
    return NextResponse.json({ error: 'Customer not found.' }, { status: 404 });
  }
  if (profile.role !== 'customer') {
    return NextResponse.json({ error: 'Cannot edit non-customer profiles here.' }, { status: 403 });
  }

  const { error: updateError } = await admin
    .from('profiles')
    .update({ full_name: fullName, whatsapp_number: whatsappNumber || null })
    .eq('id', id);

  if (updateError) {
    return NextResponse.json({ error: 'Could not update customer details.' }, { status: 500 });
  }

  return NextResponse.json({
    profile: { full_name: fullName, whatsapp_number: whatsappNumber },
  });
}
