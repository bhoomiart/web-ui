/**
 * POST /api/admin/inventory
 *
 * Creates a base-product inventory row (variant_id = NULL) for a product
 * that doesn't have one yet. Used when a ready_to_ship product was created
 * before inventory auto-creation was added.
 *
 * Body: { product_id: string }
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(request: NextRequest) {
  const auth = await requireStaffApi(request);
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as Record<string, unknown>;
  const productId = (body.product_id as string | undefined)?.trim();

  if (!productId) {
    return NextResponse.json({ error: 'product_id is required.' }, { status: 400 });
  }

  const admin = createAdminClient();

  // Guard: row must not already exist
  const { data: existing } = await admin
    .from('inventory')
    .select('id')
    .eq('product_id', productId)
    .is('variant_id', null)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: 'Inventory row already exists for this product.' },
      { status: 409 }
    );
  }

  const { data, error } = await admin
    .from('inventory')
    .insert({
      product_id: productId,
      variant_id: null,
      reserved_stock: 0,
      total_stock: 0,
      tracking_enabled: true,
      low_stock_threshold: 5,
    })
    .select('id')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    action: 'inventory.create',
    table_name: 'inventory',
    record_id: data.id,
    diff: { product_id: productId } as never,
  });

  return NextResponse.json({ inventoryId: data.id }, { status: 201 });
}
