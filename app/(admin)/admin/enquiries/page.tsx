export const instant = false;

/**
 * /admin/enquiries — Enquiry list page.
 * Shows all WhatsApp cart enquiries with status tab filtering and search.
 */

import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { listEnquiries } from '@/lib/db/enquiries';
import { Spinner } from '@/components/ui/Spinner';
import { EnquiryListTable } from '@/components/admin/EnquiryListTable';

type TabKey = 'all' | 'new' | 'contacted' | 'converted' | 'closed';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'converted', label: 'Converted' },
  { key: 'closed', label: 'Closed' },
];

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
      <EnquiryListTable enquiries={enquiries} />
    </>
  );
}
