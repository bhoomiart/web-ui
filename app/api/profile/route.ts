/**
 * /api/profile
 *
 *   GET    the signed-in customer's name, whatsapp_number and email
 *   PATCH  change name and whatsapp_number   Body: { full_name, whatsapp_number }
 *
 * Writes use the service role but are limited to the signed-in customer's own row
 * and to these two columns, so a customer can never touch `role`.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer';
import { createAdminClient } from '@/lib/supabase/admin';

const PHONE_RE = /^\+?[0-9]{10,15}$/;

export async function GET() {
  const customer = await requireCustomerApi();
  if (customer instanceof NextResponse) return customer;

  const { data } = await createAdminClient()
    .from('profiles')
    .select('full_name, whatsapp_number')
    .eq('id', customer.id)
    .maybeSingle();

  return NextResponse.json({
    profile: {
      email: customer.email,
      full_name: data?.full_name ?? '',
      whatsapp_number: data?.whatsapp_number ?? '',
    },
  });
}

export async function PATCH(request: NextRequest) {
  const customer = await requireCustomerApi();
  if (customer instanceof NextResponse) return customer;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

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
  if (!whatsappNumber) {
    return NextResponse.json(
      { error: 'WhatsApp number is required for order communication.', field: 'whatsapp_number' },
      { status: 400 }
    );
  }
  if (!PHONE_RE.test(whatsappNumber)) {
    return NextResponse.json(
      { error: 'Enter a valid WhatsApp number (10 to 15 digits).', field: 'whatsapp_number' },
      { status: 400 }
    );
  }

  const { error } = await createAdminClient()
    .from('profiles')
    .update({ full_name: fullName, whatsapp_number: whatsappNumber })
    .eq('id', customer.id);
  if (error) return NextResponse.json({ error: 'Could not save your details.' }, { status: 500 });

  return NextResponse.json({
    profile: {
      email: customer.email,
      full_name: fullName,
      whatsapp_number: whatsappNumber,
    },
  });
}
