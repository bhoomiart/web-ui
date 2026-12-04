export const instant = false;

/**
 * /admin/enquiries — Enquiry list page.
 * Shows all WhatsApp cart enquiries with status tab filtering and search.
 */

import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { listEnquiries, type Enquiry } from '@/lib/db/enquiries';
import { Spinner } from '@/components/ui/Spinner';

type TabKey = 'all' | 'new' | 'contacted' | 'converted' | 'closed';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'converted', label: 'Converted' },
  { key: 'closed', label: 'Closed' },
];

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

function statusBadge(status: string) {
  const cfg = STATUS_STYLES[status] ?? STATUS_STYLES.closed;
  return (
    <span
      className="inline-flex items-center px-[var(--spacing-2)] py-0.5 rounded-[var(--radius-full)] text-xs font-semibold"
      style={{ color: cfg.color, background: cfg.bg }}
    >
      {cfg.label}
    </span>
  );
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();

  return (
    <div>
      <AdminPageHeader
        title="Enquiries"
        description="WhatsApp cart enquiries from customers."
        breadcrumbs={[{ label: 'Dashboard', href: '/admin/dashboard' }, { label: 'Enquiries' }]}
      />
      <Suspense
        fallback={
          <div className="flex justify-center py-16">
            <Spinner size="lg" label="Loading…" />
          </div>
        }
      >
        <EnquiriesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EnquiriesContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { q: rawQ, status: rawStatus } = await searchParams;
  const search = typeof rawQ === 'string' ? rawQ : undefined;
  const statusParam = typeof rawStatus === 'string' ? rawStatus : undefined;
  const activeTab = (statusParam ?? 'all') as TabKey;

  const { enquiries } = await listEnquiries({
    search,
    status: statusParam,
    limit: 50,
  });

  function tabHref(tab: TabKey) {
    const p = new URLSearchParams();
    if (search) p.set('q', search);
    if (tab !== 'all') p.set('status', tab);
    const qs = p.toString();
    return `/admin/enquiries${qs ? `?${qs}` : ''}`;
  }

  return (
    <>
      {/* Search */}
      <form method="GET" action="/admin/enquiries" className="mb-[var(--spacing-5)]">
        {statusParam && <input type="hidden" name="status" value={statusParam} />}
        <div className="relative max-w-sm">
          <svg
            className="absolute left-[var(--spacing-3)] top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-earth-400)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="search"
            name="q"
            defaultValue={search}
            placeholder="Search ref, name, phone…"
            className="w-full pl-9 pr-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm placeholder:text-[var(--color-earth-400)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)] focus:border-transparent"
          />
        </div>
      </form>

      {/* Tabs */}
      <div className="flex gap-[var(--spacing-1)] mb-[var(--spacing-5)] border-b border-[var(--color-earth-100)]">
        {TABS.map((tab) => {
          const isActive = tab.key === activeTab;
          return (
            <Link
              key={tab.key}
              href={tabHref(tab.key)}
              className={`px-[var(--spacing-4)] py-[var(--spacing-2)] text-sm font-semibold border-b-2 transition-colors -mb-px ${
                isActive
                  ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-primary)]'
                  : 'border-transparent text-[var(--color-earth-500)] hover:text-[var(--color-earth-800)]'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Table */}
      {enquiries.length === 0 ? (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] flex flex-col items-center justify-center py-16 text-[var(--color-earth-400)]">
          <svg
            className="w-10 h-10 mb-3 opacity-30"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8.625 9.75a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
            />
          </svg>
          <p className="text-sm font-semibold text-[var(--color-earth-500)]">No enquiries found.</p>
        </div>
      ) : (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-earth-50)] border-b border-[var(--color-earth-100)]">
              <tr>
                <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                  Ref
                </th>
                <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                  Customer
                </th>
                <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                  Items
                </th>
                <th className="text-right px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                  Est. Total
                </th>
                <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                  Status
                </th>
                <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                  Date
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-earth-100)]">
              {enquiries.map((enq: Enquiry) => {
                const items = enq.enquiry_items ?? [];
                return (
                  <tr key={enq.id} className="hover:bg-[var(--color-earth-50)] transition-colors">
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                      <Link
                        href={`/admin/enquiries/${enq.id}`}
                        className="font-mono text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
                      >
                        {enq.enquiry_ref}
                      </Link>
                    </td>
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                      <p className="font-medium text-[var(--color-earth-800)]">
                        {enq.customer_name ?? '—'}
                      </p>
                      <p className="text-xs text-[var(--color-earth-500)]">{enq.phone ?? '—'}</p>
                    </td>
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-[var(--color-earth-600)]">
                      {items.length} item{items.length !== 1 ? 's' : ''}
                    </td>
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right font-semibold text-[var(--color-earth-800)]">
                      {fmt(enq.estimated_total)}
                    </td>
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                      {statusBadge(enq.status)}
                    </td>
                    <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-xs text-[var(--color-earth-500)]">
                      {new Date(enq.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
