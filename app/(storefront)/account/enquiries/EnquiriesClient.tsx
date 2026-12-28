'use client';

/**
 * EnquiriesClient
 *
 * Customer-facing enquiry history. Follows the same auth-state-machine
 * pattern as TrackOrderClient and ProfileForm.
 */

import React from 'react';
import { useAuthStore } from '@/lib/store/authStore';
import { useAuthModalStore } from '@/lib/store/authModalStore';

// ─── Types ────────────────────────────────────────────────────────────────────

interface EnquiryItem {
  id: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  snapshot: { name?: string; variant_name?: string | null; sku?: string | null } | null;
  products: { name: string } | null;
}

interface Enquiry {
  id: string;
  enquiry_ref: string;
  estimated_total: number;
  status: string;
  note: string | null;
  order_id: string | null;
  created_at: string;
  enquiry_items: EnquiryItem[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const STATUS_CFG: Record<string, { label: string; variant: string; color: string; bg: string }> = {
  new: {
    label: 'New',
    variant: 'warning',
    color: 'var(--color-warning-dark)',
    bg: 'var(--color-warning-light)',
  },
  contacted: {
    label: 'Contacted',
    variant: 'info',
    color: 'var(--color-info-dark)',
    bg: 'var(--color-info-light)',
  },
  converted: {
    label: 'Order placed',
    variant: 'success',
    color: 'var(--color-success-dark)',
    bg: 'var(--color-success-light)',
  },
  closed: {
    label: 'Closed',
    variant: 'default',
    color: 'var(--color-earth-600)',
    bg: 'var(--color-earth-100)',
  },
};

// ─── Component ────────────────────────────────────────────────────────────────

export function EnquiriesClient() {
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const authReady = useAuthStore((s) => s.ready);
  const openAuth = useAuthModalStore((s) => s.open);

  const [enquiries, setEnquiries] = React.useState<Enquiry[] | null>(null);
  const [pageState, setPageState] = React.useState<'loading' | 'ok' | 'guest' | 'error'>('loading');
  const [openId, setOpenId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    fetch('/api/my-enquiries', { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setPageState('guest');
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error();
        setEnquiries(data.enquiries as Enquiry[]);
        setPageState('ok');
      })
      .catch(() => {
        if (!cancelled) setPageState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, userId]);

  // ── Loading ────────────────────────────────────────────────────────────────
  if (pageState === 'loading') {
    return (
      <p className="body-base text-[var(--color-earth-600)]" role="status">
        Loading your enquiries…
      </p>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (pageState === 'error') {
    return (
      <div role="alert" className="text-[var(--color-error)]">
        Could not load your enquiries.{' '}
        <button
          type="button"
          className="underline"
          onClick={() => {
            setPageState('loading');
            setEnquiries(null);
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  // ── Guest ──────────────────────────────────────────────────────────────────
  if (pageState === 'guest') {
    return (
      <div className="bg-white rounded-[var(--radius-xl)] border border-[var(--color-earth-200)] shadow-[var(--shadow-card)] p-[var(--spacing-6)] text-center">
        <p className="font-semibold text-[var(--color-earth-800)] mb-[var(--spacing-3)]">
          Sign in to see your enquiries
        </p>
        <button
          type="button"
          onClick={() => openAuth({ reason: 'Sign in to see your enquiries' })}
          className="px-[var(--spacing-6)] h-11 rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white font-bold hover:bg-[var(--color-earth-700)] transition-colors"
        >
          Sign in
        </button>
      </div>
    );
  }

  // Filter out converted enquiries — the order is the source of truth once converted
  const visibleEnquiries = (enquiries ?? []).filter((e) => e.status !== 'converted');

  // ── Signed in — empty ──────────────────────────────────────────────────────
  if (visibleEnquiries.length === 0) {
    return (
      <div className="bg-white rounded-[var(--radius-xl)] border border-[var(--color-earth-200)] shadow-[var(--shadow-card)] p-[var(--spacing-10)] text-center">
        <p className="text-2xl mb-[var(--spacing-3)]" aria-hidden="true">
          🏺
        </p>
        <p className="font-semibold text-[var(--color-earth-800)] mb-[var(--spacing-1)]">
          No enquiries yet
        </p>
        <p className="text-sm text-[var(--color-earth-500)]">
          When you send a WhatsApp enquiry, it will appear here.
        </p>
      </div>
    );
  }

  // ── Signed in — list ───────────────────────────────────────────────────────
  return (
    <ul className="flex flex-col gap-[var(--spacing-4)]">
      {visibleEnquiries.map((enq) => {
        const cfg = STATUS_CFG[enq.status] ?? STATUS_CFG.closed;
        const isOpen = openId === enq.id;
        const itemCount = enq.enquiry_items?.length ?? 0;

        return (
          <li
            key={enq.id}
            className="bg-white rounded-[var(--radius-xl)] border border-[var(--color-earth-200)] shadow-[var(--shadow-card)]"
          >
            {/* ── Row header (clickable to expand) ── */}
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : enq.id)}
              className="w-full text-left p-[var(--spacing-4)] flex items-center justify-between gap-[var(--spacing-3)] flex-wrap"
            >
              <span>
                <span className="block font-mono font-bold text-[var(--color-earth-900)]">
                  {enq.enquiry_ref}
                </span>
                <span className="block text-xs text-[var(--color-earth-500)] mt-0.5">
                  {formatDate(enq.created_at)} · {itemCount} {itemCount === 1 ? 'item' : 'items'} ·{' '}
                  {fmt(enq.estimated_total)}
                </span>
              </span>

              <span className="flex items-center gap-[var(--spacing-2)]">
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold"
                  style={{ color: cfg.color, background: cfg.bg }}
                >
                  {cfg.label}
                </span>
                <svg
                  className={`w-4 h-4 text-[var(--color-earth-400)] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </span>
            </button>

            {/* ── Expanded detail ── */}
            {isOpen && (
              <div className="border-t border-[var(--color-earth-100)] p-[var(--spacing-4)] flex flex-col gap-[var(--spacing-4)]">
                {/* Item list */}
                <div className="flex flex-col gap-[var(--spacing-2)]">
                  {enq.enquiry_items.map((item) => {
                    const snap = item.snapshot;
                    const name = snap?.name ?? item.products?.name ?? 'Product';
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-[var(--spacing-3)] text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--color-earth-800)] truncate">
                            {name}
                          </p>
                          {snap?.variant_name && (
                            <p className="text-xs text-[var(--color-earth-500)]">
                              {snap.variant_name}
                            </p>
                          )}
                          {snap?.sku && (
                            <p className="text-xs text-[var(--color-earth-400)]">SKU: {snap.sku}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="font-semibold text-[var(--color-earth-800)]">
                            {fmt(item.line_total)}
                          </p>
                          <p className="text-xs text-[var(--color-earth-500)]">
                            {item.quantity} × {fmt(item.unit_price)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Total */}
                <div className="flex justify-between items-center pt-[var(--spacing-2)] border-t border-[var(--color-earth-100)]">
                  <span className="text-sm font-semibold text-[var(--color-earth-700)]">
                    Estimated Total
                  </span>
                  <span className="font-bold text-[var(--color-brand-primary)]">
                    {fmt(enq.estimated_total)}
                  </span>
                </div>

                {/* Customer note */}
                {enq.note && (
                  <div className="bg-[var(--color-earth-50)] rounded-[var(--radius-md)] p-[var(--spacing-3)]">
                    <p className="text-xs font-semibold text-[var(--color-earth-500)] uppercase tracking-wide mb-1">
                      Your note
                    </p>
                    <p className="text-sm text-[var(--color-earth-700)] whitespace-pre-wrap">
                      {enq.note}
                    </p>
                  </div>
                )}

                {/* Linked order */}
                {enq.order_id && (
                  <p className="text-xs text-[var(--color-success-dark)] font-semibold">
                    ✓ This enquiry was converted to an order.{' '}
                    <a href="/account/orders" className="underline">
                      View orders →
                    </a>
                  </p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
