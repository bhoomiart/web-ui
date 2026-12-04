'use client';

/**
 * ReviewOrderClient — WhatsApp-first order review page.
 *
 * The customer sees their cart items, prices, and an estimated subtotal.
 * Before sending they can:
 *   - Review all items and quantities
 *   - See any stock/availability warnings
 *   - Optionally add a note (included in the WhatsApp message)
 *
 * On "Order via WhatsApp":
 *   1. Requires sign-in (opens the auth modal if not signed in).
 *   2. Cart is re-validated against live stock.
 *   3. POST /api/enquiry reserves stock and records the enquiry in the DB.
 *   4. A formatted WhatsApp message is built and the browser opens WhatsApp.
 *   5. Cart is cleared and the customer is redirected to the confirmation page.
 */

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/lib/store/cartStore';
import { useAuthStore } from '@/lib/store/authStore';
import { useAuthModalStore } from '@/lib/store/authModalStore';
import { trackEvent } from '@/lib/analytics';
import { buildWhatsAppUrl, adminPhone, templates } from '@/lib/whatsapp';

/** Generates a short enquiry reference like ENQ-20261204-3721 */
function generateEnquiryRef(): string {
  const date = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
    .replace(/-/g, '');
  const rand = String(Math.floor(Math.random() * 9000) + 1000);
  return `ENQ-${date}-${rand}`;
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bhoomiart.com';

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

export function ReviewOrderClient() {
  // The cart lives in localStorage — wait for the browser before rendering items.
  const hydrated = React.useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false
  );

  const router = useRouter();

  const items = useCartStore((s) => s.items);
  const syncing = useCartStore((s) => s.syncing);
  const syncWithServer = useCartStore((s) => s.syncWithServer);
  const clearCart = useCartStore((s) => s.clearCart);

  const user = useAuthStore((s) => s.user);
  const authReady = useAuthStore((s) => s.ready);
  const openAuth = useAuthModalStore((s) => s.open);
  const signedIn = authReady ? Boolean(user) : false;

  const [note, setNote] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string | null>(null);

  // Open sign-in modal once if not signed in
  const promptedAuth = React.useRef(false);
  React.useEffect(() => {
    if (!hydrated || !authReady || signedIn || promptedAuth.current) return;
    promptedAuth.current = true;
    openAuth({
      reason: 'Sign in to send your order enquiry via WhatsApp',
      redirectTo: '/checkout',
    });
  }, [hydrated, authReady, signedIn, openAuth]);

  // Re-validate stock on arrival.
  React.useEffect(() => {
    void syncWithServer({ force: true, notify: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const purchasableItems = items.filter(
    (i) => i.status !== 'out_of_stock' && i.status !== 'unavailable'
  );
  const blockingItems = items.filter(
    (i) => i.status === 'out_of_stock' || i.status === 'unavailable'
  );
  const adjustedItems = items.filter((i) => i.status === 'adjusted');
  const subtotal = purchasableItems.reduce((n, i) => n + i.price * i.quantity, 0);
  const canSend = purchasableItems.length > 0 && blockingItems.length === 0 && !syncing && signedIn;

  async function handleOrderViaWhatsApp() {
    if (sending) return;

    // Guard: must be signed in
    if (!signedIn) {
      openAuth({
        reason: 'Sign in to send your order enquiry via WhatsApp',
        redirectTo: '/checkout',
      });
      return;
    }

    setValidationError(null);
    setSending(true);

    try {
      // Re-validate right before opening WhatsApp.
      const ok = await syncWithServer({ force: true, notify: true });
      if (!ok) {
        setValidationError(
          "We couldn't verify your cart. Please check your connection and try again."
        );
        return;
      }

      const state = useCartStore.getState();
      if (!state.isValid()) {
        setValidationError('Some items have changed. Please review the notes above and try again.');
        return;
      }

      const currentItems = state.items.filter(
        (i) => i.status !== 'out_of_stock' && i.status !== 'unavailable'
      );
      if (currentItems.length === 0) {
        setValidationError('Your cart is empty or all items are unavailable.');
        return;
      }

      const currentSubtotal = currentItems.reduce((n, i) => n + i.price * i.quantity, 0);

      // Build the WhatsApp message from validated items.
      let message = templates.cartEnquiry(
        currentItems.map((i) => ({
          name: i.name,
          variantName: i.variantName,
          sku: undefined, // sku is not stored on the client CartItem; name is enough
          quantity: i.quantity,
          unitPrice: i.price,
          slug: i.slug,
        })),
        currentSubtotal,
        SITE_URL
      );

      const ref = generateEnquiryRef();

      if (note.trim()) {
        message += `\n\n*Note:* ${note.trim()}`;
      }

      message += `\n\n*Enquiry Ref:* ${ref}`;

      trackEvent('whatsapp_click', {
        context: 'cart_order',
        item_count: currentItems.length,
        value: currentSubtotal,
        currency: 'INR',
      });

      // Record the enquiry in the DB and reserve stock.
      // This is best-effort: if it fails we still open WhatsApp.
      try {
        const enqRes = await fetch('/api/enquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enquiryRef: ref, note: note.trim() || undefined }),
        });
        if (!enqRes.ok) {
          const body = (await enqRes.json().catch(() => ({}))) as { error?: string; code?: string };
          if (enqRes.status === 401) {
            setValidationError('Please sign in to send your order enquiry.');
            return;
          }
          if (enqRes.status === 409) {
            // Stock changed between validation and submission — sync and show the error
            void syncWithServer({ force: true, notify: true });
            setValidationError(
              body.error ?? 'Some items changed. Please review your cart and try again.'
            );
            return;
          }
          // Non-fatal: log but proceed — the WhatsApp message still carries all info
          console.warn('enquiry: server error', body.error);
        }
      } catch {
        // Network error — proceed anyway
        console.warn('enquiry: network error, continuing with WhatsApp');
      }

      const url = buildWhatsAppUrl(adminPhone(), message);
      window.open(url, '_blank', 'noopener,noreferrer');

      // Clear the cart so stock availability reflects the pending enquiry
      // and the customer doesn't accidentally submit the same order twice.
      void clearCart();

      // Navigate to the confirmation page.
      router.push(`/order/${ref}`);
    } finally {
      setSending(false);
    }
  }

  // ── Loading skeleton ───────────────────────────────────────────────────────

  if (!hydrated) {
    return (
      <div
        className="container-brand py-[var(--spacing-8)] md:py-[var(--spacing-12)]"
        aria-busy="true"
      >
        <h1 className="heading-2 mb-[var(--spacing-8)]">Review Order</h1>
        <div className="grid lg:grid-cols-[1fr_380px] gap-[var(--spacing-8)]">
          <div className="h-72 rounded-[var(--radius-xl)] bg-[var(--color-earth-100)] animate-pulse" />
          <div className="h-64 rounded-[var(--radius-xl)] bg-[var(--color-earth-100)] animate-pulse" />
        </div>
      </div>
    );
  }

  // ── Empty cart ─────────────────────────────────────────────────────────────

  if (items.length === 0 && !syncing) {
    return (
      <div className="container-brand py-[var(--spacing-16)] text-center">
        <p className="heading-3 mb-[var(--spacing-4)]">Your cart is empty</p>
        <p className="body-large text-[var(--color-earth-600)] mb-[var(--spacing-8)]">
          Add some pieces to your cart before reviewing your order.
        </p>
        <Link
          href="/shop"
          className="inline-flex items-center gap-[var(--spacing-2)] px-[var(--spacing-6)] py-[var(--spacing-3)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white font-semibold hover:bg-[var(--color-earth-700)] transition-colors"
        >
          Explore Products
        </Link>
      </div>
    );
  }

  // ── Sign-in wall ───────────────────────────────────────────────────────────

  if (hydrated && authReady && !signedIn) {
    return (
      <div className="container-brand py-[var(--spacing-16)] max-w-md mx-auto text-center">
        <div className="w-16 h-16 rounded-full bg-[var(--color-earth-100)] flex items-center justify-center mx-auto mb-[var(--spacing-5)]">
          <svg
            className="w-8 h-8 text-[var(--color-earth-500)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
            />
          </svg>
        </div>
        <h1 className="heading-3 mb-[var(--spacing-3)]">Sign in to continue</h1>
        <p className="body-base text-[var(--color-earth-600)] mb-[var(--spacing-6)]">
          You need to be signed in to send a WhatsApp order enquiry. Your cart is saved.
        </p>
        <button
          type="button"
          onClick={() =>
            openAuth({
              reason: 'Sign in to send your order enquiry via WhatsApp',
              redirectTo: '/checkout',
            })
          }
          className="inline-flex items-center gap-[var(--spacing-2)] px-[var(--spacing-6)] py-[var(--spacing-3)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white font-semibold hover:bg-[var(--color-earth-700)] transition-colors"
        >
          Sign in
        </button>
      </div>
    );
  }

  // ── Main layout ────────────────────────────────────────────────────────────

  return (
    <div className="container-brand py-[var(--spacing-8)] md:py-[var(--spacing-12)]">
      <h1 className="heading-2 mb-[var(--spacing-2)]">Review Order</h1>
      <p className="body-base text-[var(--color-earth-600)] mb-[var(--spacing-8)]">
        Check your items below, then send your order enquiry to Bhoomi Art on WhatsApp.
      </p>

      <div className="grid lg:grid-cols-[1fr_380px] gap-[var(--spacing-8)] items-start">
        {/* ── Left: Order items ─────────────────────────────────────────── */}
        <div className="flex flex-col gap-[var(--spacing-6)]">
          {/* Stock warnings */}
          {(blockingItems.length > 0 || adjustedItems.length > 0) && (
            <div
              role="alert"
              className="rounded-[var(--radius-lg)] border border-[var(--color-warning)] bg-[var(--color-warning-light)] p-[var(--spacing-4)] text-sm"
              style={{ color: 'var(--color-warning-dark)' }}
            >
              {blockingItems.length > 0 ? (
                <>
                  <p className="font-semibold mb-1">
                    {blockingItems.length === 1
                      ? `"${blockingItems[0].name}" is no longer available.`
                      : `${blockingItems.length} items are no longer available.`}
                  </p>
                  <p>Remove them from your cart to continue.</p>
                </>
              ) : (
                <>
                  <p className="font-semibold mb-1">
                    Some quantities were adjusted to match stock.
                  </p>
                  <p>Review the updated quantities below.</p>
                </>
              )}
            </div>
          )}

          {/* Item list */}
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-earth-200)] bg-white overflow-hidden shadow-[var(--shadow-card)]">
            <div className="px-[var(--spacing-5)] py-[var(--spacing-4)] border-b border-[var(--color-earth-100)] flex items-center justify-between">
              <h2 className="heading-5">
                Your Items
                {syncing && (
                  <span className="ml-[var(--spacing-2)] inline-flex items-center gap-1 text-xs font-normal text-[var(--color-earth-500)]">
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full border-2 border-[var(--color-earth-200)] border-t-[var(--color-brand-primary)] animate-spin"
                    />
                    Checking availability…
                  </span>
                )}
              </h2>
              <Link
                href="/shop"
                className="text-sm text-[var(--color-brand-primary)] hover:underline"
              >
                Continue shopping
              </Link>
            </div>

            <ul className="divide-y divide-[var(--color-earth-100)]" role="list">
              {items.map((item) => {
                const isBlocked = item.status === 'out_of_stock' || item.status === 'unavailable';
                const isAdjusted = item.status === 'adjusted';

                return (
                  <li
                    key={item.key}
                    className={`flex gap-[var(--spacing-4)] px-[var(--spacing-5)] py-[var(--spacing-4)] ${
                      isBlocked ? 'opacity-60' : ''
                    }`}
                  >
                    {/* Image */}
                    <div className="relative w-16 h-16 flex-shrink-0 rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-earth-100)]">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          className="object-cover"
                          sizes="64px"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--color-earth-300)]">
                          <svg
                            aria-hidden="true"
                            className="w-6 h-6"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="1"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-[var(--spacing-2)]">
                        <div>
                          <p className="font-semibold text-[var(--color-earth-900)] text-sm leading-snug">
                            <Link
                              href={`/product/${item.slug}`}
                              className="hover:text-[var(--color-brand-primary)] hover:underline transition-colors"
                            >
                              {item.name}
                            </Link>
                          </p>
                          {item.variantName && (
                            <p className="text-xs text-[var(--color-earth-500)] mt-0.5">
                              {item.variantName}
                            </p>
                          )}
                        </div>
                        <p className="font-semibold text-[var(--color-earth-900)] text-sm whitespace-nowrap flex-shrink-0">
                          {isBlocked ? (
                            <span className="text-[var(--color-error)]">Unavailable</span>
                          ) : (
                            fmt(item.price * item.quantity)
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-[var(--spacing-3)] mt-[var(--spacing-1-5)]">
                        <span className="text-xs text-[var(--color-earth-500)]">
                          Qty: {item.quantity} × {fmt(item.price)}
                        </span>
                        {isAdjusted && item.message && (
                          <span
                            className="text-xs font-semibold"
                            style={{ color: 'var(--color-warning-dark)' }}
                          >
                            {item.message}
                          </span>
                        )}
                        {item.status === 'low_stock' && item.availableQty != null && (
                          <span
                            className="text-xs font-semibold"
                            style={{ color: 'var(--color-warning-dark)' }}
                          >
                            Only {item.availableQty} left
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Optional note */}
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-earth-200)] bg-white p-[var(--spacing-5)] shadow-[var(--shadow-card)]">
            <label
              htmlFor="order-note"
              className="block text-sm font-semibold text-[var(--color-earth-700)] mb-[var(--spacing-2)]"
            >
              Add a note (optional)
            </label>
            <textarea
              id="order-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Any special requests, customisation details, or questions for Bhoomi Art…"
              className="w-full px-[var(--spacing-4)] py-[var(--spacing-2-5)] rounded-[var(--radius-input)] border border-[var(--color-earth-200)] bg-white text-[var(--font-size-base)] text-[var(--color-earth-900)] placeholder:text-[var(--color-earth-400)] focus:outline-none focus:ring-2 focus:border-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]/20 resize-none"
            />
            <p className="text-xs text-[var(--color-earth-400)] mt-1 text-right">
              {note.length}/500
            </p>
          </div>
        </div>

        {/* ── Right: Order summary + WhatsApp CTA ───────────────────────── */}
        <div className="flex flex-col gap-[var(--spacing-4)] lg:sticky lg:top-[var(--spacing-8)]">
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-earth-200)] bg-white p-[var(--spacing-5)] shadow-[var(--shadow-card)]">
            <h2 className="heading-5 mb-[var(--spacing-4)]">Order Summary</h2>

            <dl className="flex flex-col gap-[var(--spacing-2)] text-sm mb-[var(--spacing-4)]">
              {purchasableItems.map((item) => (
                <div key={item.key} className="flex justify-between gap-2">
                  <dt className="text-[var(--color-earth-600)] truncate">
                    {item.name}
                    {item.variantName ? ` — ${item.variantName}` : ''} × {item.quantity}
                  </dt>
                  <dd className="font-medium text-[var(--color-earth-800)] whitespace-nowrap">
                    {fmt(item.price * item.quantity)}
                  </dd>
                </div>
              ))}
              {blockingItems.length > 0 && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--color-error)]">
                    {blockingItems.length} unavailable item{blockingItems.length > 1 ? 's' : ''}{' '}
                    (excluded)
                  </dt>
                  <dd className="text-[var(--color-error)]">—</dd>
                </div>
              )}
            </dl>

            <div className="border-t border-[var(--color-earth-100)] pt-[var(--spacing-3)] flex justify-between items-center">
              <span className="text-sm font-semibold text-[var(--color-earth-700)]">
                Estimated Total
              </span>
              <span className="text-xl font-bold" style={{ color: 'var(--color-brand-primary)' }}>
                {fmt(subtotal)}
              </span>
            </div>
            <p className="text-xs text-[var(--color-earth-400)] mt-1">
              Delivery charges confirmed separately via WhatsApp.
            </p>
          </div>

          {/* Disclaimer */}
          <div className="rounded-[var(--radius-lg)] bg-[var(--color-earth-50)] border border-[var(--color-earth-200)] p-[var(--spacing-4)] text-xs text-[var(--color-earth-600)] leading-relaxed">
            <strong className="font-semibold text-[var(--color-earth-800)]">
              Your order is not confirmed yet.
            </strong>{' '}
            Product availability, final pricing, delivery charges, and delivery details will be
            confirmed by Bhoomi Art through WhatsApp.
          </div>

          {validationError && (
            <p role="alert" className="text-sm text-[var(--color-error)]">
              {validationError}
            </p>
          )}

          {/* WhatsApp CTA */}
          <button
            type="button"
            onClick={handleOrderViaWhatsApp}
            disabled={!canSend || sending}
            aria-disabled={!canSend || sending}
            className="w-full flex items-center justify-center gap-[var(--spacing-3)] h-12 rounded-[var(--radius-button)] font-bold text-[var(--font-size-base)] transition-colors shadow-[var(--shadow-button-green)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-forest-500)] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
            style={
              canSend && !sending
                ? { backgroundColor: 'var(--color-forest-500)', color: 'white' }
                : {}
            }
          >
            {sending ? (
              <>
                <span
                  aria-hidden="true"
                  className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin"
                />
                Opening WhatsApp…
              </>
            ) : (
              <>
                {/* WhatsApp icon */}
                <svg
                  aria-hidden="true"
                  className="w-5 h-5 flex-shrink-0"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                {blockingItems.length > 0
                  ? 'Remove unavailable items to continue'
                  : 'Order via WhatsApp'}
              </>
            )}
          </button>

          {/* Fallback contact link */}
          <p className="text-center text-xs text-[var(--color-earth-500)]">
            Can&apos;t open WhatsApp?{' '}
            <Link href="/contact" className="text-[var(--color-brand-primary)] hover:underline">
              Contact us here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
