'use client';

/**
 * EnquiryListTable
 *
 * Client wrapper for the enquiries table in /admin/enquiries.
 * Needed so each row can render a DeleteEnquiryButton (client component).
 * On delete, calls router.refresh() to re-fetch the server-rendered list.
 */

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DeleteEnquiryButton } from './DeleteEnquiryButton';
import type { Enquiry } from '@/lib/db/enquiries';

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

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

interface Props {
  enquiries: Enquiry[];
}

export function EnquiryListTable({ enquiries }: Props) {
  const router = useRouter();

  if (enquiries.length === 0) {
    return (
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
    );
  }

  return (
    <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] overflow-hidden">
      <div className="overflow-x-auto">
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
              <th className="px-[var(--spacing-4)] py-[var(--spacing-3)]" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-earth-100)]">
            {enquiries.map((enq) => {
              const cfg = STATUS_STYLES[enq.status] ?? STATUS_STYLES.closed;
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
                    <p className="text-xs text-[var(--color-earth-500)]">
                      {enq.phone ?? enq.email ?? '—'}
                    </p>
                  </td>
                  <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-[var(--color-earth-600)]">
                    {items.length} item{items.length !== 1 ? 's' : ''}
                  </td>
                  <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right font-semibold text-[var(--color-earth-800)]">
                    {fmt(enq.estimated_total)}
                  </td>
                  <td className="px-[var(--spacing-4)] py-[var(--spacing-3)]">
                    <span
                      className="inline-flex items-center px-[var(--spacing-2)] py-0.5 rounded-[var(--radius-full)] text-xs font-semibold"
                      style={{ color: cfg.color, background: cfg.bg }}
                    >
                      {cfg.label}
                    </span>
                  </td>
                  <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-xs text-[var(--color-earth-500)]">
                    {new Date(enq.created_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </td>
                  <td className="px-[var(--spacing-4)] py-[var(--spacing-3)] text-right">
                    <DeleteEnquiryButton
                      enquiryId={enq.id}
                      enquiryRef={enq.enquiry_ref}
                      variant="icon"
                      onDeleted={() => router.refresh()}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
