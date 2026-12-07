'use client';

/**
 * ProductForm — create/edit form for products.
 * Calls POST /api/admin/products (create) or PATCH /api/admin/products/[id] (edit).
 * No Server Action imports.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { FormField, Input, Textarea, Select, Checkbox } from '@/components/ui/Form';
import { MediaManager, IMAGE_SLOTS } from './MediaManager';
import type { MediaItem } from './MediaManager';

type Category = { id: string; name: string };

type ProductData = {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  long_description: string | null;
  materials: string | null;
  care_instructions: string | null;
  story_content: string | null;
  price: number | null;
  compare_at_price: number | null;
  sku: string | null;
  vendor: string | null;
  art_type: string | null;
  color: string | null;
  finish: string | null;
  weight_grams: number | null;
  package_content: string | null;
  package_dimensions: unknown;
  hsn_code: string | null;
  dispatch_timeline: string | null;
  dimensions: unknown;
  specifications: unknown;
  availability_type: string;
  preparation_time: string | null;
  status: string;
  is_featured: boolean;
  is_signature: boolean;
  is_bestseller: boolean;
  is_new_arrival: boolean;
  seo_title: string | null;
  seo_description: string | null;
  seo_slug: string | null;
  og_image_url: string | null;
};

interface ProductFormProps {
  product?: ProductData;
  categories: Category[];
  media?: MediaItem[];
  currentCategoryId?: string | null;
}

const TABS = [
  'Basic Info',
  'Specifications',
  'Description',
  'Flags & Collections',
  'SEO',
  'Images & Media',
] as const;
type Tab = (typeof TABS)[number];

function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Serialise a dimensions JSONB {w,b,h} or {l,b,h} back to "W x B x H" for the input field */
function dimToString(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  const v = val as Record<string, unknown>;
  if (v.w !== undefined && v.b !== undefined && v.h !== undefined)
    return `${v.w} x ${v.b} x ${v.h}`;
  if (v.l !== undefined && v.b !== undefined && v.h !== undefined)
    return `${v.l} x ${v.b} x ${v.h}`;
  if (v.raw) return String(v.raw);
  return '';
}

/** Collect form fields into a plain object for JSON POST */
function collectFields(form: HTMLFormElement, booleanFields: string[]): Record<string, unknown> {
  const fd = new FormData(form);
  const result: Record<string, unknown> = {};
  for (const [key, value] of fd.entries()) {
    result[key] = value;
  }
  for (const field of booleanFields) {
    result[field] = fd.has(field);
  }
  return result;
}

export function ProductForm({
  product,
  categories,
  media = [],
  currentCategoryId,
}: ProductFormProps) {
  const router = useRouter();
  const isEdit = !!product;
  const [activeTab, setActiveTab] = React.useState<Tab>('Basic Info');
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [slug, setSlug] = React.useState(product?.slug ?? '');
  const [autoSlug, setAutoSlug] = React.useState(!isEdit);
  const [saved, setSaved] = React.useState(false);
  const [queued, setQueued] = React.useState<File[]>([]);
  const [queuedRoles, setQueuedRoles] = React.useState<string[]>([]);
  const queuedInputRef = React.useRef<HTMLInputElement>(null);
  const previews = React.useMemo(() => queued.map((f) => URL.createObjectURL(f)), [queued]);
  React.useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  function addQueued(files: FileList | null) {
    if (!files) return;
    const ok = Array.from(files).filter(
      (f) =>
        ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type) &&
        f.size <= 52_428_800
    );
    if (ok.length < files.length)
      setError('Some files were skipped. Use JPG, PNG, WebP or GIF up to 50MB.');
    setQueued((q) => [...q, ...ok].slice(0, 10));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);

    const booleans = ['is_featured', 'is_signature', 'is_bestseller', 'is_new_arrival'];
    const body = collectFields(e.currentTarget, booleans);

    const url = isEdit ? `/api/admin/products/${product.id}` : '/api/admin/products';
    const method = isEdit ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { error?: string; product?: { id: string } };

    setPending(false);

    if (!res.ok || json.error) {
      setError(json.error ?? 'Something went wrong. Please try again.');
      return;
    }

    if (!isEdit && json.product?.id) {
      let failed = 0;
      for (let i = 0; i < queued.length; i++) {
        const file = queued[i];
        const fd = new FormData();
        fd.append('file', file);
        fd.append('productId', json.product.id);
        if (queuedRoles[i]) fd.append('imageRole', queuedRoles[i]);
        try {
          const up = await fetch('/api/admin/upload-product-media', { method: 'POST', body: fd });
          if (!up.ok) failed++;
        } catch {
          failed++;
        }
      }
      if (failed > 0) {
        window.alert(
          `The product was created, but ${failed} image(s) failed to upload. Add them on the next page.`
        );
      }
      router.push(`/admin/products/${json.product.id}/edit`);
    } else {
      router.refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 4000);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-[var(--spacing-6)]">
      {/* Tab bar */}
      <div className="sticky -top-6 z-10 flex gap-0 border-b border-[var(--color-earth-100)] overflow-x-auto bg-[var(--color-earth-50)]">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={[
              'px-[var(--spacing-4)] py-[var(--spacing-2-5)] text-sm font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap',
              activeTab === tab
                ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-primary)]'
                : 'border-transparent text-[var(--color-earth-500)] hover:text-[var(--color-earth-800)]',
            ].join(' ')}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── Basic Info ────────────────────────────────────────────── */}
      <div className={activeTab === 'Basic Info' ? 'block' : 'hidden'}>
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-6)] grid grid-cols-1 md:grid-cols-2 gap-[var(--spacing-5)]">
          {/* Name */}
          <FormField label="Product Name" required htmlFor="name" className="md:col-span-2">
            <Input
              id="name"
              name="name"
              required
              defaultValue={product?.name}
              placeholder="Handcrafted Floral Cutout Terracotta Vase"
              onChange={(e) => {
                if (autoSlug) setSlug(slugify(e.target.value));
              }}
            />
          </FormField>

          {/* Slug */}
          <FormField
            label="Slug"
            required
            htmlFor="slug"
            hint="Used in product URL: /product/[slug]"
          >
            <Input
              id="slug"
              name="slug"
              required
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setAutoSlug(false);
              }}
              placeholder="handcrafted-floral-cutout-terracotta-vase"
            />
          </FormField>

          {/* SKU */}
          <FormField label="SKU" htmlFor="sku">
            <Input id="sku" name="sku" defaultValue={product?.sku ?? ''} placeholder="BHM-VC-001" />
          </FormField>

          {/* Vendor */}
          <FormField label="Vendor" htmlFor="vendor">
            <Input
              id="vendor"
              name="vendor"
              defaultValue={product?.vendor ?? 'BHOOMI ART'}
              placeholder="BHOOMI ART"
            />
          </FormField>

          {/* Price */}
          <FormField label="Price (₹)" htmlFor="price" hint="Leave blank if price on request">
            <Input
              id="price"
              name="price"
              type="number"
              step="0.01"
              min="0"
              defaultValue={product?.price ?? ''}
              placeholder="1299.00"
            />
          </FormField>

          {/* Compare-at price */}
          <FormField
            label="Compare-at Price / MRP (₹)"
            htmlFor="compare_at_price"
            hint="Original / list price shown struck-through. Must be higher than price."
          >
            <Input
              id="compare_at_price"
              name="compare_at_price"
              type="number"
              step="0.01"
              min="0"
              defaultValue={product?.compare_at_price ?? ''}
              placeholder="1799.00"
            />
          </FormField>

          {/* Availability */}
          <FormField label="Availability" required htmlFor="availability_type">
            <Select
              id="availability_type"
              name="availability_type"
              defaultValue={product?.availability_type ?? 'ready_to_ship'}
            >
              <option value="ready_to_ship">Ready to Ship</option>
              <option value="made_to_order">Made to Order</option>
              <option value="out_of_stock">Out of Stock</option>
            </Select>
          </FormField>

          {/* Preparation time */}
          <FormField
            label="Preparation Time"
            htmlFor="preparation_time"
            hint="For Made to Order — e.g. '7–10 business days'"
          >
            <Input
              id="preparation_time"
              name="preparation_time"
              defaultValue={product?.preparation_time ?? ''}
              placeholder="7–10 business days"
            />
          </FormField>

          {/* Dispatch timeline */}
          <FormField
            label="Dispatch Timeline"
            htmlFor="dispatch_timeline"
            hint="For Ready to Ship — e.g. 'Ships within 1–3 business days'"
          >
            <Input
              id="dispatch_timeline"
              name="dispatch_timeline"
              defaultValue={product?.dispatch_timeline ?? ''}
              placeholder="Ships within 1–3 business days"
            />
          </FormField>

          {/* Status */}
          <FormField label="Status" required htmlFor="status">
            <Select id="status" name="status" defaultValue={product?.status ?? 'draft'}>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </Select>
          </FormField>

          {/* Short Description */}
          <FormField
            label="Short Description"
            htmlFor="short_description"
            className="md:col-span-2"
            hint="Shown on product cards (1–2 sentences)"
          >
            <Textarea
              id="short_description"
              name="short_description"
              rows={3}
              defaultValue={product?.short_description ?? ''}
              placeholder="A beautifully handcrafted terracotta vase…"
            />
          </FormField>
        </div>
      </div>

      {/* ── Specifications ────────────────────────────────────────── */}
      <div className={activeTab === 'Specifications' ? 'block' : 'hidden'}>
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-6)] grid grid-cols-1 md:grid-cols-2 gap-[var(--spacing-5)]">
          <p className="md:col-span-2 text-xs text-[var(--color-earth-500)] bg-[var(--color-earth-50)] rounded-[var(--radius-md)] px-[var(--spacing-4)] py-[var(--spacing-3)]">
            These fields are displayed in the Product Information table on the customer product page
            — exactly like the competitor reference.
          </p>

          {/* Product Type (use category name, but allow override) */}
          <FormField
            label="Art Type"
            htmlFor="art_type"
            hint="e.g. Floral Cutout & Hand-Painted Art"
          >
            <Input
              id="art_type"
              name="art_type"
              defaultValue={product?.art_type ?? ''}
              placeholder="Floral Cutout & Hand-Painted Art"
            />
          </FormField>

          {/* Material */}
          <FormField label="Material" htmlFor="materials">
            <Input
              id="materials"
              name="materials"
              defaultValue={product?.materials ?? ''}
              placeholder="Terracotta Clay"
            />
          </FormField>

          {/* Color */}
          <FormField label="Color" htmlFor="color">
            <Input
              id="color"
              name="color"
              defaultValue={product?.color ?? ''}
              placeholder="Terracotta Reddish-Brown with Black & Gold Accents"
            />
          </FormField>

          {/* Finish */}
          <FormField label="Finish" htmlFor="finish">
            <Input
              id="finish"
              name="finish"
              defaultValue={product?.finish ?? ''}
              placeholder="Hand-finished clay with painted accents"
            />
          </FormField>

          {/* Product Dimensions */}
          <FormField
            label="Product Size (W × B × H in cm)"
            htmlFor="dimensions"
            hint="Enter as W x B x H — e.g. 19 x 19 x 43"
          >
            <Input
              id="dimensions"
              name="dimensions"
              defaultValue={dimToString(product?.dimensions)}
              placeholder="19 x 19 x 43"
            />
          </FormField>

          {/* Weight */}
          <FormField
            label="Weight (grams)"
            htmlFor="weight_grams"
            hint="Enter in grams — e.g. 3110 for 3.11 Kg"
          >
            <Input
              id="weight_grams"
              name="weight_grams"
              type="number"
              min="0"
              step="1"
              defaultValue={product?.weight_grams ?? ''}
              placeholder="3110"
            />
          </FormField>

          {/* Package Content */}
          <FormField label="Package Content" htmlFor="package_content" hint="e.g. 1 Vase">
            <Input
              id="package_content"
              name="package_content"
              defaultValue={product?.package_content ?? ''}
              placeholder="1 Vase"
            />
          </FormField>

          {/* Package Dimensions */}
          <FormField
            label="Package Dimensions (L × B × H in cm)"
            htmlFor="package_dimensions"
            hint="Outer box — e.g. 25 x 25 x 49"
          >
            <Input
              id="package_dimensions"
              name="package_dimensions"
              defaultValue={dimToString(product?.package_dimensions)}
              placeholder="25 x 25 x 49"
            />
          </FormField>

          {/* HSN */}
          <FormField
            label="HSN Code"
            htmlFor="hsn_code"
            hint="e.g. 69120010 — confirm with your accountant"
          >
            <Input
              id="hsn_code"
              name="hsn_code"
              defaultValue={product?.hsn_code ?? ''}
              placeholder="69120010"
            />
          </FormField>

          {/* Specifications (free-form JSON or key: value text) */}
          <FormField
            label="Additional Specifications (JSON)"
            htmlFor="specifications"
            className="md:col-span-2"
            hint='Optional extra key-value pairs shown in the specs table — e.g. {"Occasion": "Home Décor", "Style": "Traditional"}'
          >
            <Textarea
              id="specifications"
              name="specifications"
              rows={4}
              defaultValue={
                product?.specifications
                  ? typeof product.specifications === 'string'
                    ? product.specifications
                    : JSON.stringify(product.specifications, null, 2)
                  : ''
              }
              placeholder='{"Occasion": "Home Décor", "Style": "Traditional"}'
            />
          </FormField>
        </div>
      </div>

      {/* ── Description ───────────────────────────────────────────── */}
      <div className={activeTab === 'Description' ? 'block' : 'hidden'}>
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-6)] flex flex-col gap-[var(--spacing-5)]">
          <FormField label="Full Description" htmlFor="long_description">
            <Textarea
              id="long_description"
              name="long_description"
              rows={8}
              defaultValue={product?.long_description ?? ''}
              placeholder="This exquisite piece is handcrafted by our artisans…"
            />
          </FormField>
          <FormField label="Craftsmanship / Story" htmlFor="story_content">
            <Textarea
              id="story_content"
              name="story_content"
              rows={6}
              defaultValue={product?.story_content ?? ''}
              placeholder="Every stroke tells a story…"
            />
          </FormField>
          <FormField label="Care Instructions" htmlFor="care_instructions">
            <Textarea
              id="care_instructions"
              name="care_instructions"
              rows={4}
              defaultValue={product?.care_instructions ?? ''}
              placeholder="Dust gently or wipe with a soft, slightly damp cloth to preserve the clay finish and painted details. Avoid harsh chemicals, abrasive scrubbers, or prolonged soaking in water."
            />
          </FormField>
        </div>
      </div>

      {/* ── Flags & Collections ───────────────────────────────────── */}
      <div className={activeTab === 'Flags & Collections' ? 'block' : 'hidden'}>
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-6)] flex flex-col gap-[var(--spacing-6)]">
          <div>
            <p className="text-sm font-semibold text-[var(--color-earth-700)] mb-[var(--spacing-3)]">
              Product Labels
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-[var(--spacing-3)]">
              <Checkbox name="is_featured" label="Featured" defaultChecked={product?.is_featured} />
              <Checkbox
                name="is_signature"
                label="Signature"
                defaultChecked={product?.is_signature}
              />
              <Checkbox
                name="is_bestseller"
                label="Best Seller"
                defaultChecked={product?.is_bestseller}
              />
              <Checkbox
                name="is_new_arrival"
                label="New Arrival"
                defaultChecked={product?.is_new_arrival}
              />
            </div>
          </div>
          {categories.length > 0 && (
            <FormField label="Category" htmlFor="category_id">
              <Select
                id="category_id"
                name="category_id"
                placeholder="Select category…"
                defaultValue={currentCategoryId ?? ''}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
        </div>
      </div>

      {/* ── SEO ───────────────────────────────────────────────────── */}
      <div className={activeTab === 'SEO' ? 'block' : 'hidden'}>
        <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-6)] flex flex-col gap-[var(--spacing-5)]">
          <FormField label="SEO Title" htmlFor="seo_title">
            <Input
              id="seo_title"
              name="seo_title"
              defaultValue={product?.seo_title ?? ''}
              placeholder="Handcrafted Floral Cutout Terracotta Vase | Bhoomi Art"
            />
          </FormField>
          <FormField label="Meta Description" htmlFor="seo_description">
            <Textarea
              id="seo_description"
              name="seo_description"
              rows={3}
              defaultValue={product?.seo_description ?? ''}
            />
          </FormField>
          <FormField label="SEO Slug" htmlFor="seo_slug" hint="Leave blank to use the product slug">
            <Input id="seo_slug" name="seo_slug" defaultValue={product?.seo_slug ?? ''} />
          </FormField>
          <FormField label="OG Image URL" htmlFor="og_image_url">
            <Input
              id="og_image_url"
              name="og_image_url"
              defaultValue={product?.og_image_url ?? ''}
              placeholder="https://…"
            />
          </FormField>
        </div>
      </div>

      {/* ── Images & Media ────────────────────────────────────────── */}
      <div className={activeTab === 'Images & Media' ? 'block' : 'hidden'}>
        {isEdit ? (
          /* Existing product — full slot-based MediaManager */
          <MediaManager productId={product!.id} media={media} />
        ) : (
          /* New product — simple queue; uploads happen after product is created */
          <div className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-[var(--spacing-6)]">
            <p className="text-xs text-[var(--color-earth-500)] bg-[var(--color-earth-50)] rounded-[var(--radius-md)] px-[var(--spacing-4)] py-[var(--spacing-3)] mb-[var(--spacing-5)]">
              Queue images now — they will upload when you click{' '}
              <strong className="font-semibold text-[var(--color-earth-700)]">
                Create Product
              </strong>
              . After creation you can assign each image to a named slot (Thumbnail, Front View,
              etc.).
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--spacing-4)] mb-[var(--spacing-4)]">
              {IMAGE_SLOTS.filter((s) => s.role !== 'video').map((slot, i) => {
                const queued_item = queued[i] ?? null;
                const preview = queued_item ? URL.createObjectURL(queued_item) : null;
                return (
                  <div key={slot.role} className="flex flex-col gap-[var(--spacing-1-5)]">
                    <p className="text-xs font-semibold text-[var(--color-earth-700)]">
                      {slot.label}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const inp = document.createElement('input');
                        inp.type = 'file';
                        inp.accept = slot.accept;
                        inp.onchange = (ev) => {
                          const f = (ev.target as HTMLInputElement).files?.[0];
                          if (!f) return;
                          setQueued((q) => {
                            const next = [...q];
                            next[i] = f;
                            return next;
                          });
                          setQueuedRoles((r) => {
                            const next = [...r];
                            next[i] = slot.role;
                            return next;
                          });
                        };
                        inp.click();
                      }}
                      className={[
                        'relative rounded-[var(--radius-md)] border-2 overflow-hidden transition-colors',
                        slot.role === 'thumbnail'
                          ? 'border-[var(--color-warning)] aspect-square'
                          : 'border-[var(--color-earth-200)] aspect-square',
                        'flex items-center justify-center hover:border-[var(--color-brand-primary)]',
                      ].join(' ')}
                    >
                      {preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={preview}
                          alt={slot.label}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[var(--color-earth-300)]">
                          <svg
                            className="w-6 h-6"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                          </svg>
                        </span>
                      )}
                      {slot.role === 'thumbnail' && (
                        <span className="absolute top-1 left-1 text-[9px] font-bold bg-[var(--color-warning)] text-white px-1 py-0.5 rounded">
                          ★ Thumbnail
                        </span>
                      )}
                      {queued_item && (
                        <button
                          type="button"
                          aria-label="Remove"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setQueued((q) => {
                              const n = [...q];
                              n[i] = undefined as unknown as File;
                              return n.filter(Boolean);
                            });
                            setQueuedRoles((r) => {
                              const n = [...r];
                              n.splice(i, 1);
                              return n;
                            });
                          }}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[var(--color-error)] text-white flex items-center justify-center text-xs"
                        >
                          ×
                        </button>
                      )}
                    </button>
                    <p className="text-[10px] text-[var(--color-earth-400)] leading-tight">
                      {slot.hint}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Fallback: also allow uploading extra images in bulk */}
            <input
              ref={queuedInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              aria-label="Add extra product images"
              onChange={(e) => {
                addQueued(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => queuedInputRef.current?.click()}
              className="px-[var(--spacing-4)] py-[var(--spacing-2)] rounded-[var(--radius-button)] border border-[var(--color-earth-200)] text-sm font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)]"
            >
              + Add more images
            </button>
            {queued.filter(Boolean).length > 0 && (
              <p className="mt-[var(--spacing-2)] text-xs text-[var(--color-earth-400)]">
                {queued.filter(Boolean).length} image(s) queued — will upload on create.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Error + Submit */}
      {saved && (
        <div
          role="status"
          className="flex items-center gap-[var(--spacing-3)] px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-md)] bg-[var(--color-success-light)] border border-[var(--color-success)]/30"
        >
          <svg
            aria-hidden="true"
            className="w-5 h-5 shrink-0"
            style={{ color: 'var(--color-success)' }}
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
          <p className="text-sm font-semibold" style={{ color: 'var(--color-success)' }}>
            Product saved successfully.
          </p>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-md)] bg-[var(--color-error-light)] border border-[var(--color-error)]/20"
        >
          <p className="text-sm text-[var(--color-error)]">{error}</p>
        </div>
      )}

      <div className="flex gap-[var(--spacing-3)]">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-[var(--spacing-2)] px-[var(--spacing-6)] py-[var(--spacing-2-5)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold shadow-[var(--shadow-button)] hover:opacity-90 disabled:opacity-60 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:ring-offset-2"
        >
          {pending ? 'Saving…' : saved ? '✓ Saved' : isEdit ? 'Save Changes' : 'Create Product'}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="px-[var(--spacing-5)] py-[var(--spacing-2-5)] rounded-[var(--radius-button)] border border-[var(--color-earth-200)] text-sm font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)] transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
