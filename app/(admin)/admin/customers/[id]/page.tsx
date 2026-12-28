export const instant = false;

/**
 * /admin/customers/[id] — Customer detail page.
 * Server Component. Shows profile, order history, and saved addresses.
 */

import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { Spinner } from '@/components/ui/Spinner';
import { getCustomerById, type CustomerDetail } from '@/lib/db/customers';
import { listEnquiriesByCustomer } from '@/lib/db/enquiries';
import { OrderStatusBadge } from '@/components/admin/OrderStatusBadge';
import { CustomerEditForm } from './CustomerEditForm';
import { CustomerEnquiriesSection } from '@/components/admin/CustomerEnquiriesSection';

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function paymentBadge(status: string) {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    pending: { label: 'Pending', color: 'var(--color-warning)', bg: 'var(--color-warning-light)' },
    received: {
      label: 'Received',
      color: 'var(--color-success)',
      bg: 'var(--color-success-light)',
    },
    failed: { label: 'Failed', color: 'var(--color-error)', bg: 'var(--color-error-light)' },
  };
  const cfg = map[status] ?? {
    label: status,
    color: 'var(--color-earth-500)',
    bg: 'var(--color-earth-100)',
  };
  return (
    <span
      className="inline-flex items-center px-[var(--spacing-2)] py-0.5 rounded-[var(--radius-full)] text-xs font-semibold"
      style={{ color: cfg.color, background: cfg.bg }}
    >
      {cfg.label}
    </span>
  );
}

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();

  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner size="lg" label="Loading…" />
        </div>
      }
    >
      <CustomerDetailContent params={params} />
    </Suspense>
  );
}

async function CustomerDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();

  const { id } = await params;
  const [customer, enquiries] = await Promise.all([
    getCustomerById(id),
    listEnquiriesByCustomer(id),
  ]);

  if (!customer) {
    return (
      <div>
        <AdminPageHeader
          title="Customer Not Found"
          breadcrumbs={[
            { label: 'Dashboard', href: '/admin/dashboard' },
            { label: 'Customers', href: '/admin/customers' },
            { label: 'Not Found' },
          ]}
        />
        <div className="flex flex-col items-center justify-center py-16 gap-[var(--spacing-4)] text-center">
          <p className="text-sm font-semibold text-[var(--color-earth-600)]">Customer not found.</p>
          <Link
            href="/admin/customers"
            className="text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
          >
            ← Back to Customers
          </Link>
        </div>
      </div>
    );
  }

  const displayName = customer.full_name ?? customer.email ?? 'Unknown';

  return (
    <div>
      <AdminPageHeader
        title={displayName}
        description={`Customer since ${formatDate(customer.created_at)}`}
        breadcrumbs={[
          { label: 'Dashboard', href: '/admin/dashboard' },
          { label: 'Customers', href: '/admin/customers' },
          { label: displayName },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-[var(--spacing-6)]">
        {/* ── Left: orders + addresses ─────────────────────────────── */}
        <div className="lg:col-span-2 flex flex-col gap-[var(--spacing-6)]">
          {/* Summary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-[var(--spacing-4)]">
            <StatCard label="Total Orders" value={String(customer.order_count)} />
            <StatCard
              label="Total Spent"
              value={customer.total_spent > 0 ? fmt(customer.total_spent) : '—'}
            />
            <StatCard
              label="Avg. Order Value"
              value={
                customer.order_count > 0 ? fmt(customer.total_spent / customer.order_count) : '—'
              }
            />
          </div>

          {/* Recent orders */}
          <section>
            <h2 className="heading-5 mb-[var(--spacing-3)]">Recent Orders</h2>
            {customer.recent_orders.length === 0 ? (
              <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] flex items-center justify-center py-[var(--spacing-10)]">
                <p className="text-sm text-[var(--color-earth-500)]">No orders yet.</p>
              </div>
            ) : (
              <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--color-earth-50)] border-b border-[var(--color-earth-100)]">
                      <tr>
                        <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                          Order
                        </th>
                        <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                          Status
                        </th>
                        <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                          Payment
                        </th>
                        <th className="text-right px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                          Total
                        </th>
                        <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                          Date
                        </th>
                        <th className="px-[var(--spacing-4)] py-[var(--spacing-3)]" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-earth-100)]">
                      {customer.recent_orders.map((order) => (
                        <tr
                          key={order.id}
                          className="hover:bg-[var(--color-earth-50)] transition-colors"
                        >
                          <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] font-medium text-[var(--color-earth-800)]">
                            {order.order_number}
                          </td>
                          <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                            <OrderStatusBadge status={order.status} />
                          </td>
                          <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                            {paymentBadge(order.payment_status)}
                          </td>
                          <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right font-semibold text-[var(--color-earth-800)]">
                            {order.total_amount != null ? fmt(order.total_amount) : '—'}
                          </td>
                          <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-[var(--color-earth-500)]">
                            {formatDate(order.created_at)}
                          </td>
                          <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right">
                            <Link
                              href={`/admin/orders/${order.id}`}
                              className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
                            >
                              View →
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {customer.order_count > 10 && (
                  <div className="px-[var(--spacing-4)] py-[var(--spacing-3)] border-t border-[var(--color-earth-100)] text-xs text-[var(--color-earth-500)] text-center">
                    Showing 10 most recent of {customer.order_count} orders
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Saved addresses */}
          <section>
            <h2 className="heading-5 mb-[var(--spacing-3)]">Saved Addresses</h2>
            {customer.addresses.length === 0 ? (
              <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] flex items-center justify-center py-[var(--spacing-10)]">
                <p className="text-sm text-[var(--color-earth-500)]">No saved addresses.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--spacing-4)]">
                {customer.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-4)]"
                  >
                    <div className="flex items-start justify-between gap-[var(--spacing-2)] mb-[var(--spacing-2)]">
                      <p className="text-sm font-semibold text-[var(--color-earth-800)]">
                        {addr.full_name}
                        {addr.label && (
                          <span className="ml-2 text-xs font-normal text-[var(--color-earth-500)]">
                            ({addr.label})
                          </span>
                        )}
                      </p>
                      {addr.is_default && (
                        <span className="text-xs font-semibold px-[var(--spacing-2)] py-0.5 rounded-[var(--radius-full)] bg-[var(--color-success-light)] text-[var(--color-success)] shrink-0">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--color-earth-600)]">{addr.phone}</p>
                    <p className="text-xs text-[var(--color-earth-600)] mt-1">
                      {addr.address_line1}
                      {addr.address_line2 && `, ${addr.address_line2}`}
                    </p>
                    <p className="text-xs text-[var(--color-earth-600)]">
                      {addr.city}, {addr.state} — {addr.postal_code}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Enquiries */}
          <section>
            <div className="flex items-center justify-between mb-[var(--spacing-3)]">
              <h2 className="heading-5">Enquiries</h2>
              {enquiries.length > 0 && (
                <span className="text-xs text-[var(--color-earth-500)]">
                  {enquiries.length} total
                </span>
              )}
            </div>
            <CustomerEnquiriesSection enquiries={enquiries} />
          </section>
        </div>

        {/* ── Right: profile info ───────────────────────────────────── */}
        <div className="flex flex-col gap-[var(--spacing-5)]">
          <CustomerEditForm
            customerId={customer.id}
            initialFullName={customer.full_name}
            initialWhatsapp={customer.whatsapp_number}
          />

          {/* Read-only account info */}
          <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
            <h3 className="heading-6 mb-[var(--spacing-4)]">Account</h3>
            <dl className="flex flex-col gap-[var(--spacing-3)] text-sm">
              <InfoRow label="Email" value={customer.email ?? '—'} />
              <InfoRow label="Joined" value={formatDate(customer.created_at)} />
              <InfoRow label="Customer ID" value={customer.id} mono />
            </dl>
          </div>

          {/* Quick actions */}
          <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-5)]">
            <h3 className="heading-6 mb-[var(--spacing-4)]">Quick Links</h3>
            <div className="flex flex-col gap-[var(--spacing-2)]">
              <Link
                href={`/admin/orders?q=${encodeURIComponent(customer.email ?? customer.whatsapp_number ?? '')}`}
                className="text-sm text-[var(--color-brand-primary)] hover:underline font-semibold"
              >
                Search orders by this customer →
              </Link>
              <Link
                href="/admin/customers"
                className="text-sm text-[var(--color-earth-500)] hover:underline"
              >
                ← Back to all customers
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-4)]">
      <p className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-1">
        {label}
      </p>
      <p className="text-xl font-bold text-[var(--color-earth-800)]">{value}</p>
    </div>
  );
}

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-0.5">
        {label}
      </dt>
      <dd className={`text-[var(--color-earth-800)] break-all ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </dd>
    </div>
  );
}
