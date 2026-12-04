/**
 * POST /api/enquiry
 *
 * Records a WhatsApp cart enquiry in the database and reserves stock.
 * Called from ReviewOrderClient right after window.open(whatsappUrl).
 *
 * Requirements:
 *   - Customer must be signed in (enquiries are tied to a user_id)
 *   - Items and prices are taken from the server cart (not trusted from body)
 *   - Stock is reserved via create_enquiry_with_stock() (atomic)
 *   - Admin is notified by email and Web Push
 *
 * Body: {
 *   enquiryRef:     string        (ENQ-YYYYMMDD-XXXX, generated client-side)
 *   note?:          string
 *   expectedTotal?: number        (advisory — server recomputes from cart)
 * }
 *
 * Responses:
 *   201 { enquiryId, enquiryRef }
 *   400 invalid body / empty cart
 *   401 not signed in
 *   409 { code: 'STOCK_CHANGED' | 'CART_CHANGED' } — items unavailable
 *   429 rate-limited
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireCustomerApi } from '@/lib/auth/customer';
import { rateLimit, clientIp } from '@/lib/api/rateLimit';
import { validateCart } from '@/lib/cart/validateCart';
import { isPurchasable } from '@/lib/cart/types';
import { getOrCreateCartId, listCartRows } from '@/lib/db/cart';
import { sendEnquiryNotificationEmail } from '@/lib/email';
import { sendAdminPush } from '@/lib/push';
import { adminPhone } from '@/lib/whatsapp';

const str = (v: unknown, max: number): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

function fail(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

function parseDetail(d: unknown): Record<string, unknown> {
  if (typeof d !== 'string') return {};
  try {
    return JSON.parse(d) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function POST(request: NextRequest) {
  // ── Auth ────────────────────────────────────────────────────────────────────
  const customer = await requireCustomerApi();
  if (customer instanceof NextResponse) return customer;

  // ── Rate limit: 5 enquiries per customer per minute ─────────────────────────
  const ipKey = clientIp(request);
  if (
    !rateLimit(`enquiry:${customer.id}`, 5, 60_000) ||
    !rateLimit(`enquiry:ip:${ipKey}`, 10, 60_000)
  ) {
    return fail(429, 'Too many requests. Please wait a minute and try again.');
  }

  let body: { enquiryRef?: unknown; note?: unknown; expectedTotal?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid request body.');
  }

  const enquiryRef = str(body.enquiryRef, 40);
  if (!/^ENQ-\d{8}-\d{4}$/.test(enquiryRef)) {
    return fail(400, 'Invalid enquiry reference.');
  }
  const note = str(body.note, 1000);

  try {
    const supabase = await createClient();

    // ── Load server cart ──────────────────────────────────────────────────────
    const cartId = await getOrCreateCartId(supabase, customer.id);
    const rows = await listCartRows(supabase, cartId);
    if (rows.length === 0) return fail(400, 'Your cart is empty.', { code: 'CART_EMPTY' });

    // ── Re-validate against live stock / prices ───────────────────────────────
    const lines = await validateCart(
      rows.map((r) => ({ productId: r.product_id, variantId: r.variant_id, quantity: r.quantity })),
      supabase
    );

    const problems = lines.filter((l) => !isPurchasable(l.status));
    if (problems.length > 0) {
      return fail(
        409,
        'Some items in your cart are no longer available. Please review your cart.',
        {
          code: 'CART_CHANGED',
          problems: problems.map((l) => ({ name: l.name, status: l.status })),
        }
      );
    }

    const estimatedTotal = lines.reduce((s, l) => s + (l.lineTotal ?? 0), 0);

    // ── Fetch profile for contact info ────────────────────────────────────────
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('full_name, phone, email')
      .eq('id', customer.id)
      .single();

    // The customer's WhatsApp number is the same as their account phone.
    // If the profile has no phone, fall back to the admin business number placeholder
    // so the field is never null (admin can see the customer's WA was opened).
    const waNumber = profile?.phone ?? adminPhone();

    // ── Create enquiry + reserve stock (atomic) ───────────────────────────────
    const { data, error } = await admin.rpc('create_enquiry_with_stock', {
      p_enquiry: {
        enquiry_ref: enquiryRef,
        user_id: customer.id,
        customer_name: profile?.full_name ?? null,
        phone: profile?.phone ?? null,
        whatsapp_number: waNumber,
        email: profile?.email ?? customer.email ?? null,
        note: note || null,
        estimated_total: estimatedTotal,
      },
      p_items: lines.map((l) => ({
        product_id: l.productId,
        variant_id: l.variantId,
        quantity: l.quantity,
        unit_price: l.unitPrice ?? 0,
        snapshot: {
          name: l.name,
          variant_name: l.variantName,
          sku: l.sku ?? null,
          image_url: l.image,
        },
      })),
    });

    if (error) {
      const code = error.message;
      const detail = parseDetail(error.details);

      if (code === 'INSUFFICIENT_STOCK') {
        const left = typeof detail.available === 'number' ? detail.available : 0;
        return fail(
          409,
          left > 0
            ? `Only ${left} unit(s) available. Please update your cart.`
            : 'An item just sold out. Please update your cart.',
          { code: 'STOCK_CHANGED' }
        );
      }
      if (code === 'PRODUCT_UNAVAILABLE' || code === 'NO_INVENTORY') {
        return fail(409, 'An item in your cart is no longer available. Please update your cart.', {
          code: 'STOCK_CHANGED',
        });
      }

      console.error('enquiry: create_enquiry_with_stock failed', code);
      return fail(500, 'Could not record your enquiry. Your WhatsApp message was still sent.');
    }

    const result = data as unknown as { enquiry_id: string; enquiry_ref: string } | null;
    if (!result) {
      return fail(500, 'Could not record your enquiry. Your WhatsApp message was still sent.');
    }

    // ── Notifications (best-effort — never block the response) ────────────────
    const emailData = {
      enquiryRef,
      customerName: profile?.full_name ?? null,
      phone: profile?.phone ?? null,
      whatsappNumber: waNumber,
      email: profile?.email ?? customer.email ?? null,
      estimatedTotal,
      note: note || null,
      items: lines.map((l) => ({
        name: l.name,
        variantName: l.variantName,
        quantity: l.quantity,
        unitPrice: l.unitPrice ?? 0,
        lineTotal: l.lineTotal,
      })),
    };

    void sendEnquiryNotificationEmail(emailData);
    void sendAdminPush({
      title: '🏺 New WhatsApp Enquiry',
      body: `${emailData.customerName ?? 'A customer'} · ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(estimatedTotal)}`,
      url: '/admin/enquiries',
      tag: `enquiry-${result.enquiry_id}`,
    });

    return NextResponse.json(
      { enquiryId: result.enquiry_id, enquiryRef: result.enquiry_ref },
      { status: 201 }
    );
  } catch (err) {
    console.error('enquiry: unexpected', err instanceof Error ? err.message : err);
    return fail(500, 'An unexpected error occurred. Your WhatsApp message was still sent.');
  }
}
