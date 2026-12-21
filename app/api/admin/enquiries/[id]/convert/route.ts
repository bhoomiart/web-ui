/**
 * POST /api/admin/enquiries/[id]/convert
 *
 * Converts a WhatsApp enquiry into a pending order.
 * Stock is already reserved from the enquiry — this only creates the order rows.
 *
 * Body: {
 *   addressLine1?: string
 *   addressLine2?: string
 *   city?: string
 *   state?: string
 *   postalCode?: string
 *   shippingFee?: number   (default 0)
 *   discountAmount?: number (default 0)
 * }
 *
 * Responses:
 *   201 { orderId, orderNumber }
 *   400 invalid input
 *   401 unauthenticated
 *   409 enquiry already converted or closed
 *   404 enquiry not found
 *   500 unexpected error
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi(request);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;

  let body: {
    addressLine1?: unknown;
    addressLine2?: unknown;
    city?: unknown;
    state?: unknown;
    postalCode?: unknown;
    shippingFee?: unknown;
    discountAmount?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  const str = (v: unknown, max: number): string =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';

  const shippingFee = typeof body.shippingFee === 'number' ? body.shippingFee : 0;
  const discountAmount = typeof body.discountAmount === 'number' ? body.discountAmount : 0;

  if (shippingFee < 0 || discountAmount < 0) {
    return fail(400, 'shippingFee and discountAmount must be non-negative.');
  }

  const admin = createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin.rpc as any)('convert_enquiry_to_order', {
    p_enquiry_id: id,
    p_delivery: {
      address_line1: str(body.addressLine1, 200),
      address_line2: str(body.addressLine2, 200),
      city: str(body.city, 100),
      state: str(body.state, 60),
      postal_code: str(body.postalCode, 12),
      shipping_fee: shippingFee,
      discount_amount: discountAmount,
    },
  });

  if (error) {
    const code = error.message;
    if (code === 'ENQUIRY_NOT_FOUND') return fail(404, 'Enquiry not found.');
    if (code === 'ENQUIRY_CLOSED') return fail(409, 'Cannot convert a closed enquiry.');
    if (code === 'ENQUIRY_ALREADY_CONVERTED')
      return fail(409, 'This enquiry is already linked to an order.');
    if (code === 'ENQUIRY_MISSING_PHONE')
      return fail(400, 'No phone or WhatsApp number on this enquiry. Add one before converting.');
    console.error('convert_enquiry_to_order failed:', code);
    return fail(500, 'Could not create order. Please try again.');
  }

  const result = data as unknown as { order_id: string; order_number: string } | null;
  if (!result) return fail(500, 'Could not create order. Please try again.');

  return NextResponse.json(
    { orderId: result.order_id, orderNumber: result.order_number },
    { status: 201 }
  );
}
