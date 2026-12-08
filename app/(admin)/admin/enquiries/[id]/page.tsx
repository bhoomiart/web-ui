export const instant = false;

/**
 * /admin/enquiries/[id] — Enquiry detail page.
 * Shows customer info, item snapshot, and status controls.
 */

import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { getEnquiryById, type Enquiry, type EnquiryItem } from '@/lib/db/enquiries';
import { EnquiryActionsPanel } from '@/components/admin/EnquiryActionsPanel';
import { Spinner } from '@/components/ui/Spinner';

type SnapshotJson = {
  name?: string;
  variant_name?: string | null;
  sku?: string | null;
  image_url?: string | null;
};

function parseSnap(raw: unknown): SnapshotJson {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as SnapshotJson;
  return {};
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

const STATUS_STYLES: Record<string, { label: string; color: string; bg: string }> = {
  new: { label: 'New', color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
  contacted: {
    label: 'Contacted',
    color: 'var(--color-brand-primary)',
    bg: 'var(--color-earth-100)',
  },
  converted: {
    label: 'Converted',
    color: 'var(--color-success)',
    bg: 'var(--color-success-light)',
  },
  closed: { label: 'Closed', color: 'var(--color-earth-500)', bg: 'var(--color-earth-100)' },
};

export default async function EnquiryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner size="lg" label="Loading…" />
        </div>
      }
    >
      <EnquiryDetailContent params={params} />
    </Suspense>
  );
}

async function EnquiryDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();

  const { id } = await params;
  const enq: Enquiry | null = await getEnquiryById(id);

  if (!enq) {
    return (
      <div>
        <AdminPageHeader
          title="Enquiry Not Found"
          breadcrumbs={[
            { label: 'Dashboard', href: '/admin/dashboard' },
            { label: 'Enquiries', href: '/admin/enquiries' },
            { label: 'Not Found' },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-16 text-[var(--color-earth-400)]">
          <p className="text-sm font-semibold text-[var(--color-earth-600)] mb-4">
            Enquiry not found.
          </p>
          <Link
            href="/admin/enquiries"
            className="text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
          >
            ← Back to Enquiries
          </Link>
        </div>
      </div>
    );
  }

  const cfg = STATUS_STYLES[enq.status] ?? STATUS_STYLES.closed;
  const items: EnquiryItem[] = enq.enquiry_items ?? [];

  return (
    <div>
      <AdminPageHeader
        title={`Enquiry ${enq.enquiry_ref}`}
        description={`Received ${new Date(enq.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}`}
        breadcrumbs={[
          { label: 'Dashboard', href: '/admin/dashboard' },
          { label: 'Enquiries', href: '/admin/enquiries' },
          { label: enq.enquiry_ref },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-[var(--spacing-6)]">
        {/* ── Left: items ─────────────────────────────────────────── */}
        <div className="lg:col-span-2 flex flex-col gap-[var(--spacing-6)]">
          {/* Status badge */}
          <div className="flex items-center gap-[var(--spacing-3)]">
            <span
              className="inline-flex items-center px-[var(--spacing-3)] py-1 rounded-[var(--radius-full)] text-sm font-semibold"
              style={{ color: cfg.color, background: cfg.bg }}
            >
              {cfg.label}
            </span>
            {enq.stock_released && (
              <span className="text-xs text-[var(--color-earth-500)]">Stock released</span>
            )}
            {enq.order_id ? (
              <Link
                href={`/admin/orders/${enq.order_id}`}
                className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
              >
                View Order →
              </Link>
            ) : enq.status === 'converted' ? (
              <Link
                href={`/admin/orders?q=${encodeURIComponent(enq.enquiry_ref)}`}
                className="text-xs font-semibold text-[var(--color-earth-500)] hover:underline"
                title="No order ID linked — search orders by enquiry reference"
              >
                Search Orders →
              </Link>
            ) : null}
          </div>

          {/* Items table */}
          <section>
            <h2 className="heading-5 mb-[var(--spacing-3)]">Items</h2>
            <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-[var(--color-earth-50)] border-b border-[var(--color-earth-100)]">
                  <tr>
                    <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                      Product
                    </th>
                    <th className="text-right px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                      Qty
                    </th>
                    <th className="text-right px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                      Unit
                    </th>
                    <th className="text-right px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-earth-100)]">
                  {items.map((item) => {
                    const snap = parseSnap(item.snapshot);
                    const displayName = snap.name ?? item.products?.name ?? '—';
                    return (
                      <tr key={item.id}>
                        <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                          <p className="font-medium text-[var(--color-earth-800)]">
                            {item.products ? (
                              <Link
                                href={`/admin/products?q=${encodeURIComponent(item.products.slug)}`}
                                className="hover:underline"
                              >
                                {displayName}
                              </Link>
                            ) : (
                              displayName
                            )}
                          </p>
                          {snap.variant_name && (
                            <p className="text-xs text-[var(--color-earth-500)]">
                              {snap.variant_name}
                            </p>
                          )}
                          {snap.sku && (
                            <p className="text-xs text-[var(--color-earth-400)]">SKU: {snap.sku}</p>
                          )}
                        </td>
                        <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right text-[var(--color-earth-700)]">
                          {item.quantity}
                        </td>
                        <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right text-[var(--color-earth-700)]">
                          {fmt(item.unit_price)}
                        </td>
                        <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right font-semibold text-[var(--color-earth-800)]">
                          {fmt(item.line_total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[var(--color-earth-50)] border-t border-[var(--color-earth-200)]">
                    <td
                      colSpan={3}
                      className="px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-700)]"
                    >
                      Estimated Total
                    </td>
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right text-lg font-bold text-[var(--color-brand-primary)]">
                      {fmt(enq.estimated_total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Note */}
          {enq.note && (
            <section>
              <h2 className="heading-5 mb-[var(--spacing-3)]">Customer Note</h2>
              <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
                <p className="body-base text-[var(--color-earth-700)] whitespace-pre-wrap">
                  {enq.note}
                </p>
              </div>
            </section>
          )}
        </div>

        {/* ── Right: actions + customer info ──────────────────────── */}
        <div className="flex flex-col gap-[var(--spacing-5)]">
          <EnquiryActionsPanel
            enquiryId={enq.id}
            currentStatus={enq.status}
            orderId={enq.order_id ?? null}
            customerName={enq.customer_name ?? ''}
            phone={enq.phone ?? ''}
            whatsappNumber={enq.whatsapp_number ?? ''}
            enquiryRef={enq.enquiry_ref}
            estimatedTotal={enq.estimated_total}
          />

          {/* Customer info card */}
          <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
            <h3 className="heading-6 mb-[var(--spacing-4)]">Customer</h3>
            <dl className="flex flex-col gap-[var(--spacing-2)] text-sm">
              <div>
                <dt className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-0.5">
                  Name
                </dt>
                <dd className="text-[var(--color-earth-800)]">{enq.customer_name ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-0.5">
                  Phone
                </dt>
                <dd className="text-[var(--color-earth-800)]">{enq.phone ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-0.5">
                  WhatsApp
                </dt>
                <dd>
                  {enq.whatsapp_number ? (
                    <a
                      href={`https://wa.me/${enq.whatsapp_number.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--color-forest-500)] font-semibold hover:underline"
                    >
                      {enq.whatsapp_number}
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-0.5">
                  Email
                </dt>
                <dd className="text-[var(--color-earth-800)]">{enq.email ?? '—'}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
