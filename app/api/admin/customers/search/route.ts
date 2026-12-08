/**
 * GET /api/admin/customers/search?q=<query>&limit=<n>
 *
 * Returns customer profiles matching a name / email / WhatsApp search.
 * Also returns each customer's default saved address so the order form
 * can pre-fill delivery details.
 *
 * Staff/admin only.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  const auth = await requireStaffApi(request);
  if (auth instanceof NextResponse) return auth;

  const { searchParams } = request.nextUrl;
  const q = searchParams.get('q')?.trim() ?? '';
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '20', 10), 50);

  if (!q) return NextResponse.json({ customers: [] });

  const admin = createAdminClient();

  const { data, error } = await admin
    .from('profiles')
    .select('id, full_name, email, whatsapp_number')
    .eq('role', 'customer')
    .or(`full_name.ilike.%${q}%,email.ilike.%${q}%,whatsapp_number.ilike.%${q}%`)
    .order('full_name', { ascending: true })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const customerIds = (data ?? []).map((c) => c.id);

  // Fetch default addresses for found customers in one query
  const { data: addresses } = customerIds.length
    ? await admin
        .from('customer_addresses')
        .select('user_id, full_name, phone, address_line1, address_line2, city, state, postal_code')
        .in('user_id', customerIds)
        .eq('is_default', true)
    : { data: [] };

  const addrMap = Object.fromEntries((addresses ?? []).map((a) => [a.user_id, a]));

  const customers = (data ?? []).map((c) => ({
    id: c.id,
    full_name: c.full_name,
    email: c.email,
    whatsapp_number: c.whatsapp_number,
    default_address: addrMap[c.id] ?? null,
  }));

  return NextResponse.json({ customers });
}
