/**
 * GET /api/admin/products/search?q=<query>&limit=<n>
 *
 * Returns active products matching a name/SKU search.
 * Used by the manual order form product picker.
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

  const admin = createAdminClient();

  let query = admin
    .from('products')
    .select('id, name, slug, sku, price, product_media(url, alt_text, display_order)')
    .eq('status', 'active')
    .order('name', { ascending: true })
    .limit(limit);

  if (q) {
    query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Sort media so primary image comes first
  const products = (data ?? []).map((p) => ({
    ...p,
    product_media: [...(p.product_media ?? [])].sort(
      (a, b) => (a.display_order ?? 99) - (b.display_order ?? 99)
    ),
  }));

  return NextResponse.json({ products });
}
