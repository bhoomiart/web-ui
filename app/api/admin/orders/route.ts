/**
 * POST /api/admin/orders
 *
 * Creates a manual order from the admin dashboard.
 * Accessible by admin and staff roles.
 *
 * Body: {
 *   customerName, phone, email?,
 *   addressLine1, addressLine2?, city?, state, postalCode?,
 *   notes?, shippingFee?, discountAmount?, paymentStatus?,
 *   items: Array<{ productId, variantId?, quantity, unitPrice, snapshot? }>
 * }
 *
 * Returns: 201 { orderId, orderNumber }
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const auth = await requireStaffApi(request);
  if (auth instanceof NextResponse) return auth;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  const str = (v: unknown, max = 500): string =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';

  const shippingFee = typeof body.shippingFee === 'number' ? body.shippingFee : 0;
  const discountAmount = typeof body.discountAmount === 'number' ? body.discountAmount : 0;

  if (shippingFee < 0 || discountAmount < 0) {
    return fail(400, 'shippingFee and discountAmount must be non-negative.');
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return fail(400, 'At least one item is required.');
  }

  const items = rawItems.map((item: Record<string, unknown>) => ({
    product_id: str(item.productId),
    variant_id: str(item.variantId) || null,
    quantity: typeof item.quantity === 'number' ? Math.floor(item.quantity) : 0,
    unit_price: typeof item.unitPrice === 'number' ? item.unitPrice : 0,
    snapshot: item.snapshot ?? {},
  }));

  const admin = createAdminClient();

  const userId = typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin.rpc as any)('create_manual_order', {
    p_order: {
      user_id: userId,
      customer_name: str(body.customerName),
      phone: str(body.phone),
      email: str(body.email) || null,
      address_line1: str(body.addressLine1),
      address_line2: str(body.addressLine2) || null,
      city: str(body.city) || null,
      state: str(body.state),
      postal_code: str(body.postalCode) || null,
      notes: str(body.notes, 2000) || null,
      shipping_fee: shippingFee,
      discount_amount: discountAmount,
      payment_status: str(body.paymentStatus) || 'pending',
      items,
    },
  });

  if (error) {
    const code = error.message;
    if (code === 'MISSING_CUSTOMER_NAME') return fail(400, 'Customer name is required.');
    if (code === 'MISSING_PHONE') return fail(400, 'Phone number is required.');
    if (code === 'MISSING_ADDRESS') return fail(400, 'Address line 1 is required.');
    if (code === 'MISSING_STATE') return fail(400, 'State is required.');
    if (code === 'NO_ITEMS') return fail(400, 'At least one item is required.');
    if (code === 'INVALID_QUANTITY') return fail(400, 'Item quantity must be at least 1.');
    if (code === 'INVALID_PRICE') return fail(400, 'Item price cannot be negative.');
    if (code?.startsWith('PRODUCT_NOT_FOUND'))
      return fail(400, 'One or more products were not found or are not active.');
    console.error('create_manual_order failed:', error);
    return fail(500, 'Could not create order. Please try again.');
  }

  const result = data as { order_id: string; order_number: string } | null;
  if (!result) return fail(500, 'Could not create order. Please try again.');

  return NextResponse.json(
    { orderId: result.order_id, orderNumber: result.order_number },
    { status: 201 }
  );
}
