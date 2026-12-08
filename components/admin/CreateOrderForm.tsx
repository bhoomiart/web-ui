'use client';

/**
 * CreateOrderForm
 *
 * Full manual order creation form for admin/staff.
 * - Product search with debounce
 * - Add / remove items, adjust quantity and price
 * - Customer details + delivery address
 * - Shipping, discount, payment status
 * - Submits to POST /api/admin/orders
 */

import React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

// ─── Types ─────────────────────────────────────────────────────────────────

interface ProductResult {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  price: number;
  product_media: { url: string; alt_text: string | null }[];
}

interface OrderItem {
  productId: string;
  variantId: string;
  name: string;
  sku: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

const inputCls =
  'w-full px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm text-[var(--color-earth-800)] focus:outline-none focus:border-[var(--color-brand-primary)] focus:ring-1 focus:ring-[var(--color-brand-primary)]/20';

const labelCls =
  'block text-xs font-semibold text-[var(--color-earth-600)] mb-1 uppercase tracking-wide';

// ─── Product picker ─────────────────────────────────────────────────────────

function ProductPicker({ onAdd }: { onAdd: (p: ProductResult) => void }) {
  const [q, setQ] = React.useState('');
  const [results, setResults] = React.useState<ProductResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!q.trim()) {
        setResults([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      fetch(`/api/admin/products/search?q=${encodeURIComponent(q)}&limit=20`)
        .then((r) => r.json() as Promise<{ products?: ProductResult[] }>)
        .then((data) => setResults(data.products ?? []))
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 300);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [q]);

  return (
    <div>
      <label htmlFor="product-search" className={labelCls}>
        Search Products
      </label>
      <div className="relative">
        <input
          id="product-search"
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or SKU…"
          className={inputCls}
          autoComplete="off"
        />
        {loading && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-[var(--color-earth-300)] border-t-[var(--color-brand-primary)] animate-spin" />
        )}
      </div>

      {results.length > 0 && (
        <ul className="mt-1 bg-white border border-[var(--color-earth-200)] rounded-[var(--radius-md)] shadow-md max-h-64 overflow-y-auto divide-y divide-[var(--color-earth-100)]">
          {results.map((p) => {
            const thumb = p.product_media[0]?.url ?? null;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    onAdd(p);
                    setQ('');
                    setResults([]);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2 hover:bg-[var(--color-earth-50)] transition-colors text-left"
                >
                  {thumb ? (
                    <Image
                      src={thumb}
                      alt=""
                      width={36}
                      height={36}
                      className="w-9 h-9 object-cover rounded shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded bg-[var(--color-earth-100)] shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[var(--color-earth-800)] truncate">
                      {p.name}
                    </p>
                    {p.sku && <p className="text-xs text-[var(--color-earth-500)]">SKU: {p.sku}</p>}
                  </div>
                  <span className="text-sm font-semibold text-[var(--color-brand-primary)] shrink-0">
                    {fmt(p.price)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {q.trim() && !loading && results.length === 0 && (
        <p className="mt-1 text-xs text-[var(--color-earth-400)] px-1">No active products found.</p>
      )}
    </div>
  );
}

// ─── Layout helpers (defined outside component to avoid react-hooks/static-components) ──

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-6 flex flex-col gap-4">
      <h2 className="heading-5 border-b border-[var(--color-earth-100)] pb-3">{title}</h2>
      {children}
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>;
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className={labelCls}>
        {label} {required && <span className="text-[var(--color-error)]">*</span>}
      </label>
      {children}
    </div>
  );
}

// ─── Main form ──────────────────────────────────────────────────────────────

export function CreateOrderForm() {
  const router = useRouter();

  // Customer
  const [customerName, setCustomerName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');

  // Delivery
  const [addressLine1, setAddressLine1] = React.useState('');
  const [addressLine2, setAddressLine2] = React.useState('');
  const [city, setCity] = React.useState('');
  const [state, setState] = React.useState('');
  const [postalCode, setPostalCode] = React.useState('');

  // Items
  const [items, setItems] = React.useState<OrderItem[]>([]);

  // Pricing
  const [shippingFee, setShippingFee] = React.useState(0);
  const [discountAmount, setDiscountAmount] = React.useState(0);
  const [paymentStatus, setPaymentStatus] = React.useState('pending');

  // Notes
  const [notes, setNotes] = React.useState('');

  // Submit
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Computed
  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const total = subtotal + shippingFee - discountAmount;

  function addProduct(p: ProductResult) {
    setItems((prev) => {
      const existing = prev.findIndex((i) => i.productId === p.id && !i.variantId);
      if (existing >= 0) {
        return prev.map((i, idx) => (idx === existing ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          productId: p.id,
          variantId: '',
          name: p.name,
          sku: p.sku,
          imageUrl: p.product_media[0]?.url ?? null,
          quantity: 1,
          unitPrice: p.price,
        },
      ];
    });
  }

  function updateItem(idx: number, patch: Partial<OrderItem>) {
    setItems((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) {
      setError('Add at least one product.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          phone,
          email: email || null,
          addressLine1,
          addressLine2: addressLine2 || null,
          city: city || null,
          state,
          postalCode: postalCode || null,
          notes: notes || null,
          shippingFee,
          discountAmount,
          paymentStatus,
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId || null,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            snapshot: { name: i.name, sku: i.sku, image_url: i.imageUrl },
          })),
        }),
      });
      const data = (await res.json()) as { error?: string; orderId?: string; orderNumber?: string };
      if (!res.ok) {
        setError(data.error ?? 'Failed to create order.');
        return;
      }
      router.push(`/admin/orders/${data.orderId}`);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* ── Customer ─────────────────────────────────────────────── */}
      <Section title="Customer">
        <Row>
          <Field label="Name" required>
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className={inputCls}
              placeholder="Jaya Paul"
            />
          </Field>
          <Field label="Phone" required>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputCls}
              placeholder="+91 98765 43210"
              type="tel"
            />
          </Field>
        </Row>
        <Field label="Email">
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputCls}
            placeholder="optional"
            type="email"
          />
        </Field>
      </Section>

      {/* ── Delivery address ─────────────────────────────────────── */}
      <Section title="Delivery Address">
        <Field label="Address Line 1" required>
          <input
            required
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
            className={inputCls}
            placeholder="House / flat, street"
          />
        </Field>
        <Field label="Address Line 2">
          <input
            value={addressLine2}
            onChange={(e) => setAddressLine2(e.target.value)}
            className={inputCls}
            placeholder="Landmark, area"
          />
        </Field>
        <Row>
          <Field label="City">
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={inputCls}
              placeholder="Mumbai"
            />
          </Field>
          <Field label="State" required>
            <input
              required
              value={state}
              onChange={(e) => setState(e.target.value)}
              className={inputCls}
              placeholder="Maharashtra"
            />
          </Field>
        </Row>
        <Field label="Postal Code">
          <input
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            className={inputCls}
            placeholder="400001"
          />
        </Field>
      </Section>

      {/* ── Products ─────────────────────────────────────────────── */}
      <Section title="Products">
        <ProductPicker onAdd={addProduct} />

        {items.length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            {items.map((item, idx) => (
              <div
                key={`${item.productId}-${item.variantId}-${idx}`}
                className="flex items-center gap-3 p-3 border border-[var(--color-earth-200)] rounded-[var(--radius-md)] bg-[var(--color-earth-50)]"
              >
                {item.imageUrl ? (
                  <Image
                    src={item.imageUrl}
                    alt=""
                    width={40}
                    height={40}
                    className="w-10 h-10 object-cover rounded shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 bg-[var(--color-earth-200)] rounded shrink-0" />
                )}

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[var(--color-earth-800)] truncate">
                    {item.name}
                  </p>
                  {item.sku && (
                    <p className="text-xs text-[var(--color-earth-500)]">SKU: {item.sku}</p>
                  )}
                </div>

                {/* Qty */}
                <div className="flex items-center gap-1 shrink-0">
                  <label className="sr-only">Quantity</label>
                  <button
                    type="button"
                    onClick={() =>
                      item.quantity > 1
                        ? updateItem(idx, { quantity: item.quantity - 1 })
                        : removeItem(idx)
                    }
                    className="w-6 h-6 rounded bg-[var(--color-earth-200)] text-[var(--color-earth-700)] text-sm font-bold flex items-center justify-center hover:bg-[var(--color-earth-300)]"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem(idx, { quantity: Math.max(1, parseInt(e.target.value) || 1) })
                    }
                    className="w-12 text-center border border-[var(--color-earth-200)] rounded text-sm py-0.5"
                    aria-label="Quantity"
                  />
                  <button
                    type="button"
                    onClick={() => updateItem(idx, { quantity: item.quantity + 1 })}
                    className="w-6 h-6 rounded bg-[var(--color-earth-200)] text-[var(--color-earth-700)] text-sm font-bold flex items-center justify-center hover:bg-[var(--color-earth-300)]"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                {/* Price */}
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-xs text-[var(--color-earth-500)]">₹</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={item.unitPrice}
                    onChange={(e) =>
                      updateItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-20 border border-[var(--color-earth-200)] rounded text-sm py-0.5 px-1 text-right"
                    aria-label="Unit price"
                  />
                </div>

                <span className="text-sm font-semibold text-[var(--color-earth-800)] shrink-0 w-16 text-right">
                  {fmt(item.quantity * item.unitPrice)}
                </span>

                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="shrink-0 text-[var(--color-earth-400)] hover:text-[var(--color-error)] transition-colors"
                  aria-label={`Remove ${item.name}`}
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}

        {items.length === 0 && (
          <p className="text-sm text-[var(--color-earth-400)] text-center py-4 border border-dashed border-[var(--color-earth-200)] rounded-[var(--radius-md)]">
            Search and add products above
          </p>
        )}
      </Section>

      {/* ── Pricing ──────────────────────────────────────────────── */}
      <Section title="Pricing">
        <Row>
          <Field label="Shipping Fee">
            <input
              type="number"
              min={0}
              step={1}
              value={shippingFee}
              onChange={(e) => setShippingFee(parseFloat(e.target.value) || 0)}
              className={inputCls}
            />
          </Field>
          <Field label="Discount">
            <input
              type="number"
              min={0}
              step={1}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(parseFloat(e.target.value) || 0)}
              className={inputCls}
            />
          </Field>
        </Row>
        <Field label="Payment Status">
          <select
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className={inputCls}
          >
            <option value="pending">Pending</option>
            <option value="received">Received</option>
          </select>
        </Field>

        {/* Summary */}
        <div className="bg-[var(--color-earth-50)] rounded-[var(--radius-md)] p-4 border border-[var(--color-earth-100)] flex flex-col gap-1 text-sm">
          <div className="flex justify-between text-[var(--color-earth-600)]">
            <span>Subtotal</span>
            <span className="font-medium">{fmt(subtotal)}</span>
          </div>
          <div className="flex justify-between text-[var(--color-earth-600)]">
            <span>Shipping</span>
            <span className="font-medium">{fmt(shippingFee)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-[var(--color-success)]">
              <span>Discount</span>
              <span className="font-medium">−{fmt(discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-base text-[var(--color-earth-900)] border-t border-[var(--color-earth-200)] pt-2 mt-1">
            <span>Order Total</span>
            <span>{fmt(total)}</span>
          </div>
        </div>
      </Section>

      {/* ── Notes ────────────────────────────────────────────────── */}
      <Section title="Notes">
        <Field label="Internal / customer notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className={inputCls}
            placeholder="Customisation requests, special instructions…"
          />
        </Field>
      </Section>

      {/* ── Submit ───────────────────────────────────────────────── */}
      {error && (
        <div className="bg-[var(--color-error)]/10 text-[var(--color-error)] text-sm font-medium rounded-[var(--radius-md)] px-4 py-3">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-5 py-2.5 rounded-[var(--radius-button)] border border-[var(--color-earth-200)] text-sm font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)] transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting || items.length === 0}
          className="flex items-center gap-2 px-6 py-2.5 rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:bg-[var(--color-earth-700)] transition-colors disabled:opacity-50"
        >
          {submitting ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              Creating…
            </>
          ) : (
            <>
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Create Order
            </>
          )}
        </button>
      </div>
    </form>
  );
}
