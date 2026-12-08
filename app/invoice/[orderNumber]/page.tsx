/**
 * /invoice/[orderNumber]?t=<token>
 *
 * Public, unauthenticated invoice page.
 * The HMAC token in the query string makes the URL unguessable without
 * knowing the server secret — no login needed, shareable with customers.
 *
 * Opens in a new tab from the admin order detail page.
 * Inherits only the root layout (no admin sidebar/topbar).
 */

export const instant = false;

import { notFound } from 'next/navigation';
import Image from 'next/image';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyInvoiceToken } from '@/lib/invoiceToken';
import { InvoiceActions } from './InvoiceActions';
import type { Json } from '@/lib/types/database';

type SnapshotJson = { name?: string; sku?: string | null; image_url?: string | null };

function parseSnap(raw: Json): SnapshotJson {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as SnapshotJson;
  return {};
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export default async function PublicInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { orderNumber } = await params;
  const { t: token } = await searchParams;

  // Look up the order by order_number
  const admin = createAdminClient();
  const { data: order } = await admin
    .from('orders')
    .select(
      `id, order_number, customer_name, phone, email,
       address_line1, address_line2, city, state, postal_code,
       notes, subtotal_amount, shipping_fee, discount_amount, total_amount,
       payment_status, created_at,
       order_items(id, quantity, unit_price, item_total, snapshot)`
    )
    .eq('order_number', orderNumber)
    .single();

  if (!order) notFound();

  // Verify HMAC token
  if (!token || !verifyInvoiceToken(order.id, token)) notFound();

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bhoomiart.com';
  const publicUrl = `${siteUrl}/invoice/${order.order_number}?t=${token}`;

  const items =
    (order.order_items as Array<{
      id: string;
      quantity: number;
      unit_price: number;
      item_total: number;
      snapshot: Json;
    }>) ?? [];

  const address = [
    order.address_line1,
    order.address_line2,
    order.city,
    order.state,
    order.postal_code,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { margin: 0; background: white; }
        }
        @page { size: A4; margin: 16mm; }
        body { font-family: system-ui, -apple-system, sans-serif; background: #f5f5f4; }
      `}</style>

      <div className="min-h-screen bg-[#f5f5f4] print:bg-white p-6 print:p-0">
        {/* Action bar — hidden on print */}
        <div className="no-print max-w-2xl mx-auto flex items-center justify-between gap-3 mb-4">
          <span className="text-sm text-[#78716c] font-medium">
            Bhoomi Art — Invoice #{order.order_number}
          </span>
          <InvoiceActions
            orderNumber={order.order_number}
            customerName={order.customer_name}
            customerPhone={order.phone}
            total={order.total_amount ?? 0}
            publicUrl={publicUrl}
          />
        </div>

        {/* Invoice card */}
        <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-md print:shadow-none print:rounded-none">
          {/* Header */}
          <div className="flex items-start justify-between px-10 pt-10 pb-6 border-b border-[#e7e5e4]">
            <div>
              <p
                className="text-2xl font-bold tracking-tight text-[#1c1917]"
                style={{ fontFamily: 'Georgia, serif' }}
              >
                Bhoomi Art
              </p>
              <p className="text-xs text-[#78716c] mt-0.5">ba4bhoomiart@gmail.com</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-[#1c1917]">Invoice</p>
              <p className="text-sm font-semibold text-[#44403c] mt-0.5">#{order.order_number}</p>
              <p className="text-xs text-[#78716c] mt-1">{fmtDate(order.created_at)}</p>
            </div>
          </div>

          {/* Bill to */}
          <div className="px-10 py-6 border-b border-[#e7e5e4]">
            <p className="text-xs font-semibold text-[#78716c] uppercase tracking-widest mb-2">
              Bill To
            </p>
            <p className="text-sm font-semibold text-[#1c1917]">{order.customer_name}</p>
            {order.phone && <p className="text-sm text-[#44403c]">{order.phone}</p>}
            {order.email && <p className="text-sm text-[#44403c]">{order.email}</p>}
            {address && <p className="text-sm text-[#44403c] mt-1">{address}</p>}
          </div>

          {/* Items */}
          <div className="px-10 py-6">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#e7e5e4]">
                  <th className="text-left pb-3 font-semibold text-[#78716c] text-xs uppercase tracking-wide">
                    Item
                  </th>
                  <th className="text-center pb-3 font-semibold text-[#78716c] text-xs uppercase tracking-wide w-16">
                    Qty
                  </th>
                  <th className="text-right pb-3 font-semibold text-[#78716c] text-xs uppercase tracking-wide w-24">
                    Unit
                  </th>
                  <th className="text-right pb-3 font-semibold text-[#78716c] text-xs uppercase tracking-wide w-24">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => {
                  const snap = parseSnap(item.snapshot);
                  return (
                    <tr
                      key={item.id}
                      className={i < items.length - 1 ? 'border-b border-[#f5f5f4]' : ''}
                    >
                      <td className="py-3 text-[#1c1917] font-medium">
                        <div className="flex items-center gap-3">
                          {snap.image_url ? (
                            <Image
                              src={snap.image_url}
                              alt={snap.name ?? ''}
                              width={48}
                              height={48}
                              className="w-12 h-12 object-cover rounded shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded bg-[#f5f5f4] shrink-0" />
                          )}
                          <div>
                            {snap.name ?? '—'}
                            {snap.sku && (
                              <span className="block text-xs text-[#a8a29e] font-normal">
                                SKU: {snap.sku}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-center text-[#44403c]">{item.quantity}</td>
                      <td className="py-3 text-right text-[#44403c]">{fmt(item.unit_price)}</td>
                      <td className="py-3 text-right font-semibold text-[#1c1917]">
                        {fmt(item.item_total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="px-10 pb-10">
            <div className="ml-auto w-64 flex flex-col gap-1 text-sm border-t border-[#e7e5e4] pt-4">
              <div className="flex justify-between text-[#44403c]">
                <span>Subtotal</span>
                <span>{fmt(order.subtotal_amount ?? 0)}</span>
              </div>
              {(order.shipping_fee ?? 0) > 0 && (
                <div className="flex justify-between text-[#44403c]">
                  <span>Shipping</span>
                  <span>{fmt(order.shipping_fee ?? 0)}</span>
                </div>
              )}
              {(order.discount_amount ?? 0) > 0 && (
                <div className="flex justify-between text-[#16a34a]">
                  <span>Discount</span>
                  <span>−{fmt(order.discount_amount ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-base text-[#1c1917] border-t border-[#e7e5e4] pt-2 mt-1">
                <span>Total</span>
                <span>{fmt(order.total_amount ?? 0)}</span>
              </div>
              <div className="flex justify-between text-xs mt-1">
                <span className="text-[#78716c]">Payment</span>
                <span
                  className={`font-semibold capitalize ${
                    order.payment_status === 'received'
                      ? 'text-[#16a34a]'
                      : order.payment_status === 'failed'
                        ? 'text-[#dc2626]'
                        : 'text-[#d97706]'
                  }`}
                >
                  {order.payment_status}
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-10 py-5 bg-[#fafaf9] rounded-b-xl print:rounded-none border-t border-[#e7e5e4] text-center">
            <p className="text-xs text-[#a8a29e]">
              Thank you for shopping with Bhoomi Art 🏺 — Handcrafted terracotta, made with love.
            </p>
            {order.notes && (
              <p className="text-xs text-[#78716c] mt-2">
                <span className="font-semibold">Note:</span> {order.notes}
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
