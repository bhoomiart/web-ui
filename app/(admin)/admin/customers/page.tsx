export const instant = false;

/**
 * /admin/customers — Customer list page.
 * Server Component. Supports search via searchParams.
 */

import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { Spinner } from '@/components/ui/Spinner';
import { listCustomers, type Customer } from '@/lib/db/customers';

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

function CustomerRow({ customer }: { customer: Customer }) {
  return (
    <tr className="hover:bg-[var(--color-earth-50)] transition-colors">
      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
        <div className="flex items-center gap-[var(--spacing-3)]">
          {/* Avatar initials */}
          <span
            aria-hidden="true"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-earth-100)] text-[var(--color-earth-600)] text-xs font-bold shrink-0"
          >
            {(customer.full_name ?? customer.email ?? '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <Link
              href={`/admin/customers/${customer.id}`}
              className="text-sm font-semibold text-[var(--color-earth-800)] hover:text-[var(--color-brand-primary)] hover:underline truncate block"
            >
              {customer.full_name ?? '—'}
            </Link>
            <p className="text-xs text-[var(--color-earth-500)] truncate">
              {customer.email ?? '—'}
            </p>
          </div>
        </div>
      </td>
      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-sm text-[var(--color-earth-700)]">
        {customer.whatsapp_number ? (
          <a
            href={`https://wa.me/${customer.whatsapp_number.replace(/\D/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--color-forest-500)] font-semibold hover:underline"
          >
            {customer.whatsapp_number}
          </a>
        ) : (
          '—'
        )}
      </td>
      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-sm text-[var(--color-earth-700)]">
        {customer.order_count}
      </td>
      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-sm font-semibold text-[var(--color-earth-800)]">
        {customer.total_spent > 0 ? fmt(customer.total_spent) : '—'}
      </td>
      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-sm text-[var(--color-earth-500)]">
        {formatDate(customer.created_at)}
      </td>
      <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right">
        <Link
          href={`/admin/customers/${customer.id}`}
          className="text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
        >
          View →
        </Link>
      </td>
    </tr>
  );
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireStaff();

  return (
    <div>
      <AdminPageHeader
        title="Customers"
        description="Browse and manage customer accounts."
        breadcrumbs={[{ label: 'Dashboard', href: '/admin/dashboard' }, { label: 'Customers' }]}
        action={
          <Link
            href="/admin/customers/new"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:bg-[var(--color-earth-700)] transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
              />
            </svg>
            New Customer
          </Link>
        }
      />
      <Suspense
        fallback={
          <div className="flex justify-center py-16">
            <Spinner size="lg" label="Loading…" />
          </div>
        }
      >
        <CustomersContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CustomersContent({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireStaff();

  const { q: rawQ } = await searchParams;
  const search = typeof rawQ === 'string' ? rawQ : undefined;

  const { customers, total } = await listCustomers({ search, limit: 50 });

  return (
    <div>
      {/* Search bar */}
      <form method="GET" action="/admin/customers" className="mb-[var(--spacing-5)]">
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
            placeholder="Search name, email, phone…"
            className="w-full pl-9 pr-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm text-[var(--color-earth-800)] placeholder:text-[var(--color-earth-400)] focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)] focus:border-transparent"
          />
        </div>
      </form>

      {/* Result count */}
      <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-3)]">
        {total === 0
          ? 'No customers found'
          : `${total} customer${total !== 1 ? 's' : ''}${search ? ` matching "${search}"` : ''}`}
      </p>

      {customers.length === 0 ? (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] flex flex-col items-center justify-center gap-[var(--spacing-4)] py-[var(--spacing-16)] text-center">
          <span className="text-[var(--color-earth-300)]">
            <svg
              className="w-12 h-12"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
              />
            </svg>
          </span>
          <div>
            <p className="text-sm font-semibold text-[var(--color-earth-700)]">
              {search ? 'No customers match your search' : 'No customers yet'}
            </p>
            {search && (
              <Link
                href="/admin/customers"
                className="mt-2 inline-block text-xs text-[var(--color-brand-primary)] hover:underline"
              >
                Clear search
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-earth-50)] border-b border-[var(--color-earth-100)]">
                <tr>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Customer
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    WhatsApp
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Orders
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Total Spent
                  </th>
                  <th className="text-left px-[var(--spacing-4)] py-[var(--spacing-3)] font-semibold text-[var(--color-earth-600)]">
                    Joined
                  </th>
                  <th className="px-[var(--spacing-4)] py-[var(--spacing-3)]" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-earth-100)]">
                {customers.map((c) => (
                  <CustomerRow key={c.id} customer={c} />
                ))}
              </tbody>
            </table>
          </div>

          {total > 50 && (
            <div className="px-[var(--spacing-4)] py-[var(--spacing-3)] border-t border-[var(--color-earth-100)] text-xs text-[var(--color-earth-500)] text-center">
              Showing 50 of {total} customers
            </div>
          )}
        </div>
      )}
    </div>
  );
}
