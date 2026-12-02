export const instant = false;
/**
 * /product/[slug] — Product detail page (A5-T4)
 *
 * SSR with generateMetadata, Schema.org Product JSON-LD.
 * Gallery, variant selector (client), add-to-cart (wired A6-T1),
 * restock subscribe form (wired to /api/restock/subscribe),
 * reviews section, recommendations.
 */

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getProductBySlug, getProductRecommendations } from '@/lib/db/products';
import { Suspense } from 'react';
import { io } from 'next/cache';
import { connection } from 'next/server';
import { listProductReviews, getProductRatingSummary } from '@/lib/db/reviews';
import { getStockForProducts } from '@/lib/cart/stock';
import type { StockInfo } from '@/lib/cart/types';
import { BreadcrumbNav } from '@/components/layout/BreadcrumbNav';
import { ProductCard } from '@/components/storefront/ProductCard';
import { PhotoThumbs } from '@/components/PhotoThumbs';
import { ProductGallery } from './ProductGallery';
import { AddToCartSection } from './AddToCartSection';
import { ProductViewTracker } from './ProductViewTracker';
import { RestockSubscribeForm } from './RestockSubscribeForm';
import { ProductDetailTabs } from './ProductDetailTabs';
import type { Metadata } from 'next';

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: 'Product Not Found' };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bhoomiart.com';
  const title = product.seo_title ?? product.name;
  const ogTitle = `${title} — Bhoomi Art`;
  const description =
    product.seo_description ??
    product.short_description ??
    `Shop ${product.name} — handcrafted terracotta by Bhoomi Art.`;
  const canonical = `${siteUrl}/product/${product.seo_slug ?? slug}`;

  const media = [...(product.product_media ?? [])].sort(
    (a, b) => a.display_order - b.display_order
  );
  const ogImage = product.og_image_url ?? media[0]?.url ?? null;

  return {
    title,
    description,
    openGraph: {
      title: ogTitle,
      description,
      url: canonical,
      type: 'website',
      ...(ogImage ? { images: [{ url: ogImage }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    alternates: { canonical },
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<ProductDetailSkeleton />}>
      <ProductDetailContent params={params} />
    </Suspense>
  );
}

async function ProductDetailContent({ params }: { params: Promise<{ slug: string }> }) {
  await io();
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const [ratingSummary, reviews, relatedRecs, alsoLikeRecs, stockMap] = await Promise.all([
    getProductRatingSummary(product.id),
    listProductReviews(product.id, 'newest', 5),
    getProductRecommendations(product.id, 'related', 4),
    getProductRecommendations(product.id, 'you_may_also_like', 4),
    // Live availability, rendered on the server so the page never flashes the wrong state.
    // A failure here must not break the page: the client refetches and the server re-checks every add.
    getStockForProducts([product.id]).catch(() => ({})),
  ]);

  const media = [...(product.product_media ?? [])].sort(
    (a, b) => a.display_order - b.display_order
  );
  const images = media.filter((m) => m.media_type === 'image');
  const video = media.find((m) => m.media_type === 'video') ?? null;

  // Breadcrumb: derive from first category if available
  type CatMap = {
    category_id: string;
    categories: { id: string; name: string; slug: string } | null;
  };
  const categoryMaps = (product.product_category_map ?? []) as unknown as CatMap[];
  const firstCat = categoryMaps[0]?.categories ?? null;

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Shop', href: '/shop' },
    ...(firstCat ? [{ label: firstCat.name, href: `/category/${firstCat.slug}` }] : []),
    { label: product.name },
  ];

  const isOutOfStock = product.availability_type === 'out_of_stock';
  const stockInfo: StockInfo | null = (stockMap as Record<string, StockInfo>)[product.id] ?? null;
  // Ready-to-ship product whose last unit just sold: offer "notify me" next to the disabled button.
  const soldOutByStock =
    stockInfo != null && !stockInfo.hasVariants && stockInfo.availableQty === 0;
  const isMadeToOrder = product.availability_type === 'made_to_order';

  // Schema.org Product JSON-LD
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bhoomiart.com';
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.short_description ?? undefined,
    url: `${siteUrl}/product/${slug}`,
    ...(images[0] ? { image: images[0].url } : {}),
    ...(product.sku ? { sku: product.sku } : {}),
    brand: { '@type': 'Brand', name: 'Bhoomi Art' },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: product.price ?? 0,
      availability: isOutOfStock ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      url: `${siteUrl}/product/${slug}`,
    },
    ...(ratingSummary.count > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: ratingSummary.average,
            reviewCount: ratingSummary.count,
          },
        }
      : {}),
  };

  const whatsapp = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '917019400775';
  const siteUrlForWa = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bhoomiart.com';
  const productUrl = `${siteUrlForWa}/product/${slug}`;
  const waMessage = encodeURIComponent(
    `Hi Bhoomi Art! I'm interested in "${product.name}" and would like to know more.\n\n${productUrl}\n\nCould you help me?`
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />

      <div className="container-brand py-[var(--spacing-8)] md:py-[var(--spacing-12)]">
        {/* Breadcrumb */}
        <BreadcrumbNav items={breadcrumbs} className="mb-[var(--spacing-8)]" />

        {/* Main product section */}
        <div className="grid md:grid-cols-2 gap-[var(--spacing-10)] lg:gap-[var(--spacing-16)]">
          {/* Gallery */}
          <ProductGallery images={images} video={video} productName={product.name} />

          {/* Info + actions */}
          <div className="flex flex-col gap-[var(--spacing-6)]">
            {/* Labels */}
            <div className="flex flex-wrap gap-[var(--spacing-2)]">
              {product.is_new_arrival && (
                <span
                  className="inline-flex items-center px-[var(--spacing-3)] py-[var(--spacing-1)] rounded-[var(--radius-full)] text-xs font-bold uppercase tracking-wider"
                  style={{
                    color: 'var(--color-success)',
                    background: 'var(--color-success-light)',
                  }}
                >
                  New Arrival
                </span>
              )}
              {product.is_bestseller && (
                <span
                  className="inline-flex items-center px-[var(--spacing-3)] py-[var(--spacing-1)] rounded-[var(--radius-full)] text-xs font-bold uppercase tracking-wider"
                  style={{
                    color: 'var(--color-brand-primary)',
                    background: 'var(--color-earth-100)',
                  }}
                >
                  Bestseller
                </span>
              )}
              {product.is_signature && (
                <span
                  className="inline-flex items-center px-[var(--spacing-3)] py-[var(--spacing-1)] rounded-[var(--radius-full)] text-xs font-bold uppercase tracking-wider"
                  style={{
                    color: 'var(--color-brand-clay)',
                    background: 'var(--color-brand-sand)',
                  }}
                >
                  Signature
                </span>
              )}
            </div>

            {/* Name */}
            <div>
              <h1 className="heading-2 mb-[var(--spacing-1)]">{product.name}</h1>
            </div>

            {/* Rating */}
            {ratingSummary.count > 0 && (
              <div className="flex items-center gap-[var(--spacing-2)]">
                <div className="flex" aria-label={`${ratingSummary.average} out of 5`}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <svg
                      key={i}
                      className="w-4 h-4"
                      viewBox="0 0 20 20"
                      fill={
                        i <= Math.round(ratingSummary.average)
                          ? 'var(--color-warning)'
                          : 'var(--color-earth-200)'
                      }
                    >
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                </div>
                <a
                  href="#reviews"
                  className="text-sm text-[var(--color-brand-primary)] hover:underline"
                >
                  {ratingSummary.count} review{ratingSummary.count !== 1 ? 's' : ''}
                </a>
              </div>
            )}

            {/* Price */}
            {product.price != null && (
              <div className="flex flex-col gap-[var(--spacing-2)]">
                {/* When there's a compare-at price: show both labeled clearly */}
                {product.compare_at_price != null && product.compare_at_price > product.price ? (
                  <div className="flex flex-col gap-[var(--spacing-1)]">
                    {/* Offer price — primary */}
                    <div className="flex items-center gap-[var(--spacing-3)] flex-wrap">
                      <div className="flex flex-col">
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-success)]">
                          Offer Price
                        </span>
                        <span
                          className="text-3xl font-bold leading-tight"
                          style={{ color: 'var(--color-brand-primary)' }}
                        >
                          {new Intl.NumberFormat('en-IN', {
                            style: 'currency',
                            currency: 'INR',
                            maximumFractionDigits: 0,
                          }).format(product.price)}
                        </span>
                      </div>

                      {/* Discount badge */}
                      <span
                        className="self-end mb-1 inline-flex items-center px-[var(--spacing-2-5)] py-1 rounded-[var(--radius-sm)] text-xs font-bold uppercase tracking-wider"
                        style={{
                          background: 'var(--color-success-light)',
                          color: 'var(--color-success)',
                        }}
                      >
                        {Math.round(
                          ((product.compare_at_price - product.price) / product.compare_at_price) *
                            100
                        )}
                        % off
                      </span>
                    </div>

                    {/* MRP — secondary, labeled */}
                    <div className="flex items-center gap-[var(--spacing-2)]">
                      <span className="text-xs font-semibold text-[var(--color-earth-500)]">
                        MRP:
                      </span>
                      <span className="text-base text-[var(--color-earth-400)] line-through">
                        {new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: 'INR',
                          maximumFractionDigits: 0,
                        }).format(product.compare_at_price)}
                      </span>
                      <span className="text-xs text-[var(--color-earth-400)]">
                        (incl. all taxes)
                      </span>
                    </div>
                  </div>
                ) : (
                  /* No compare-at price: just show the price */
                  <span
                    className="text-3xl font-bold"
                    style={{ color: 'var(--color-brand-primary)' }}
                  >
                    {new Intl.NumberFormat('en-IN', {
                      style: 'currency',
                      currency: 'INR',
                      maximumFractionDigits: 0,
                    }).format(product.price)}
                  </span>
                )}

                {/* Dispatch / prep time below the price */}
                {isMadeToOrder && product.preparation_time && (
                  <p className="text-sm text-[var(--color-earth-500)]">
                    Made to order · {product.preparation_time}
                  </p>
                )}
                {!isMadeToOrder && product.dispatch_timeline && (
                  <p className="text-sm text-[var(--color-earth-500)]">
                    🚚 {product.dispatch_timeline}
                  </p>
                )}
              </div>
            )}

            {/* Short description */}
            {product.short_description && (
              <p className="body-base text-[var(--color-earth-700)]">{product.short_description}</p>
            )}

            <ProductViewTracker
              productId={product.id}
              productName={product.name}
              value={product.price ?? undefined}
            />
            {/* Add to cart, plus restock subscribe when nothing is left to buy */}
            {!isOutOfStock && (
              <AddToCartSection
                initialStock={stockInfo}
                product={{
                  id: product.id,
                  name: product.name,
                  slug: product.slug,
                  price: product.price,
                  availability_type: product.availability_type,
                  image: images[0]?.url ?? null,
                }}
                variants={
                  (product.product_variants ?? []) as Array<{
                    id: string;
                    name: string;
                    sku: string | null;
                    price_modifier: number;
                    attributes: unknown;
                    status: string;
                  }>
                }
              />
            )}
            {(isOutOfStock || soldOutByStock) && (
              <RestockSubscribeForm productId={product.id} productName={product.name} />
            )}

            {/* WhatsApp enquiry */}
            <div className="border-t border-[var(--color-earth-100)] pt-[var(--spacing-5)]">
              <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-3)]">
                Want to customise, ask a question, or enquire about this piece?
              </p>
              <a
                href={`https://wa.me/${whatsapp}?text=${waMessage}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-[var(--spacing-3)] px-[var(--spacing-5)] py-[var(--spacing-2-5)] rounded-[var(--radius-button)] border-2 font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                style={{
                  borderColor: 'var(--color-forest-500)',
                  color: 'var(--color-forest-600)',
                }}
              >
                <svg aria-hidden="true" className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Enquire on WhatsApp
              </a>
            </div>

            {/* Product Information table */}
            {/* Removed — full table is in the accordion below the fold */}

            {/* Handcrafted disclaimer — shown for every product */}
            <div className="rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-[var(--color-earth-50)] px-[var(--spacing-4)] py-[var(--spacing-3)] text-xs text-[var(--color-earth-600)] leading-relaxed">
              <strong className="font-semibold text-[var(--color-earth-800)]">Please note:</strong>{' '}
              These are handcrafted products. Slight variations in colour, dimensions, weight,
              shape, and other characteristics may occur. Such variations are natural and are part
              of the uniqueness of each handcrafted product.
            </div>
          </div>
        </div>

        {/* ── Product detail tabs ─────────────────────────────────── */}
        {(() => {
          const tabs = [];

          // Always show Product Info if any spec field is populated
          const hasInfo = !!(
            product.vendor ||
            product.sku ||
            product.art_type ||
            product.materials ||
            product.color ||
            product.dimensions ||
            product.finish ||
            product.package_content ||
            product.weight_grams != null ||
            product.package_dimensions ||
            product.hsn_code ||
            product.specifications ||
            product.dispatch_timeline ||
            product.preparation_time
          );
          if (hasInfo) {
            tabs.push({
              id: 'info',
              label: 'Product Info',
              content: <ProductInfoTable product={product} />,
            });
          }

          if (product.long_description) {
            tabs.push({
              id: 'description',
              label: 'Description',
              content: (
                <div className="body-base text-[var(--color-earth-700)] whitespace-pre-wrap max-w-2xl">
                  {product.long_description}
                </div>
              ),
            });
          }

          if (product.dispatch_timeline || product.preparation_time) {
            tabs.push({
              id: 'shipping',
              label: 'Shipping',
              content: (
                <div className="body-base text-[var(--color-earth-700)] max-w-2xl space-y-[var(--spacing-2)]">
                  {product.dispatch_timeline && (
                    <p className="flex items-center gap-[var(--spacing-2)]">
                      <span aria-hidden="true">🚚</span> {product.dispatch_timeline}
                    </p>
                  )}
                  {product.preparation_time && (
                    <p className="flex items-center gap-[var(--spacing-2)]">
                      <span aria-hidden="true">🕐</span> Made to order preparation time:{' '}
                      {product.preparation_time}
                    </p>
                  )}
                  <p className="text-sm text-[var(--color-earth-500)] pt-[var(--spacing-1)]">
                    Packed carefully in protective, eco-conscious packaging to ensure safe transit.
                  </p>
                </div>
              ),
            });
          }

          if (product.care_instructions) {
            tabs.push({
              id: 'care',
              label: 'Care Guide',
              content: (
                <div className="body-base text-[var(--color-earth-700)] whitespace-pre-wrap max-w-2xl">
                  {product.care_instructions}
                </div>
              ),
            });
          }

          if (product.story_content) {
            tabs.push({
              id: 'story',
              label: 'Our Story',
              content: (
                <div className="body-base text-[var(--color-earth-700)] whitespace-pre-wrap italic max-w-2xl">
                  {product.story_content}
                </div>
              ),
            });
          }

          if (tabs.length === 0) return null;
          return (
            <section
              aria-label="Product details"
              className="mt-[var(--spacing-14)] border-t border-[var(--color-earth-100)]"
            >
              <ProductDetailTabs tabs={tabs} />
            </section>
          );
        })()}
        {/* Customer Reviews */}
        <section id="reviews" aria-labelledby="reviews-heading" className="mt-[var(--spacing-16)]">
          <h2 id="reviews-heading" className="heading-3 mb-[var(--spacing-8)]">
            Customer Reviews
          </h2>

          {ratingSummary.count === 0 ? (
            <p className="body-base text-[var(--color-earth-500)]">No reviews yet.</p>
          ) : (
            <div className="space-y-[var(--spacing-6)]">
              {reviews.reviews.map((r) => (
                <div
                  key={r.id}
                  className="border-b border-[var(--color-earth-100)] pb-[var(--spacing-6)]"
                >
                  <div className="flex items-center gap-[var(--spacing-3)] mb-[var(--spacing-2)]">
                    <div className="flex" aria-label={`${r.rating} out of 5`}>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <svg
                          key={i}
                          className="w-4 h-4"
                          viewBox="0 0 20 20"
                          fill={i <= r.rating ? 'var(--color-warning)' : 'var(--color-earth-200)'}
                        >
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                      ))}
                    </div>
                    <span className="font-semibold text-sm text-[var(--color-earth-800)]">
                      {r.customer_name}
                    </span>
                    {r.is_verified_purchase && (
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--color-success)' }}
                      >
                        ✓ Verified Purchase
                      </span>
                    )}
                  </div>
                  {r.body && <p className="body-base text-[var(--color-earth-700)]">{r.body}</p>}
                  <PhotoThumbs
                    urls={(r.review_media ?? []).map((m) => m.url)}
                    label="Customer review photo"
                  />
                  {/* Admin response */}
                  {r.admin_response && (
                    <div className="mt-[var(--spacing-3)] pl-[var(--spacing-4)] border-l-2 border-[var(--color-earth-200)]">
                      <p className="text-xs font-semibold text-[var(--color-earth-500)] mb-1">
                        Response from Bhoomi Art
                      </p>
                      <p className="text-sm text-[var(--color-earth-700)]">{r.admin_response}</p>
                    </div>
                  )}
                  <p className="caption mt-[var(--spacing-2)]">
                    {new Date(r.created_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              ))}
            </div>
          )}

          <p className="mt-[var(--spacing-8)] text-sm text-[var(--color-earth-500)]">
            Bought this piece? Once it is delivered you can review it from{' '}
            <Link
              href="/track"
              className="text-[var(--color-brand-primary)] font-semibold hover:underline"
            >
              your order details
            </Link>
            .
          </p>
        </section>

        {/* Related products */}
        {relatedRecs.length > 0 && (
          <section aria-labelledby="related-heading" className="mt-[var(--spacing-16)]">
            <h2 id="related-heading" className="heading-3 mb-[var(--spacing-8)]">
              You May Also Like
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-[var(--spacing-4)] md:gap-[var(--spacing-6)]">
              {relatedRecs.map((rec) => {
                const p = rec.recommended as unknown as
                  Parameters<typeof ProductCard>[0]['product'] | null;
                if (!p) return null;
                return <ProductCard key={p.id} product={p} />;
              })}
            </div>
          </section>
        )}

        {/* Also like */}
        {alsoLikeRecs.length > 0 && (
          <section aria-labelledby="also-like-heading" className="mt-[var(--spacing-16)]">
            <h2 id="also-like-heading" className="heading-3 mb-[var(--spacing-8)]">
              More from Bhoomi Art
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-[var(--spacing-4)] md:gap-[var(--spacing-6)]">
              {alsoLikeRecs.map((rec) => {
                const p = rec.recommended as unknown as
                  Parameters<typeof ProductCard>[0]['product'] | null;
                if (!p) return null;
                return <ProductCard key={p.id} product={p} />;
              })}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

// ─── Product Information Table ─────────────────────────────────────────────────

type ProductForTable = {
  vendor: string | null;
  sku: string | null;
  art_type: string | null;
  materials: string | null;
  color: string | null;
  dimensions: unknown;
  finish: string | null;
  package_content: string | null;
  weight_grams: number | null;
  package_dimensions: unknown;
  hsn_code: string | null;
  specifications: unknown;
  dispatch_timeline: string | null;
  preparation_time: string | null;
  availability_type: string;
};

function formatDim(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val;
  const v = val as Record<string, unknown>;
  if (v.w !== undefined && v.b !== undefined && v.h !== undefined)
    return `${v.w} × ${v.b} × ${v.h} cm`;
  if (v.l !== undefined && v.b !== undefined && v.h !== undefined)
    return `${v.l} × ${v.b} × ${v.h} cm`;
  if (v.raw) return String(v.raw);
  return null;
}

function ProductInfoTable({ product }: { product: ProductForTable }) {
  const rows: { label: string; value: string }[] = [];

  if (product.vendor) rows.push({ label: 'Vendor', value: product.vendor });
  if (product.sku) rows.push({ label: 'SKU', value: product.sku });
  if (product.art_type) rows.push({ label: 'Art Type', value: product.art_type });
  if (product.materials) rows.push({ label: 'Material', value: product.materials });
  if (product.color) rows.push({ label: 'Color', value: product.color });

  const dim = formatDim(product.dimensions);
  if (dim) rows.push({ label: 'Product Size (W×B×H)', value: dim });

  if (product.finish) rows.push({ label: 'Finish', value: product.finish });
  if (product.package_content)
    rows.push({ label: 'Package Content', value: product.package_content });

  if (product.weight_grams != null) {
    const kg = (product.weight_grams / 1000).toFixed(2).replace(/\.?0+$/, '');
    rows.push({ label: 'Weight', value: `${kg} Kg (${product.weight_grams}g)` });
  }

  const pkgDim = formatDim(product.package_dimensions);
  if (pkgDim) rows.push({ label: 'Package Dimensions', value: pkgDim });

  if (product.hsn_code) rows.push({ label: 'HSN Code', value: product.hsn_code });

  // Availability / dispatch
  if (product.availability_type === 'ready_to_ship' && product.dispatch_timeline) {
    rows.push({ label: 'Dispatch', value: product.dispatch_timeline });
  }
  if (product.availability_type === 'made_to_order' && product.preparation_time) {
    rows.push({ label: 'Preparation Time', value: product.preparation_time });
  }

  // Extra specifications from JSONB
  if (product.specifications && typeof product.specifications === 'object') {
    for (const [k, v] of Object.entries(product.specifications as Record<string, unknown>)) {
      if (k !== 'raw' && v != null) rows.push({ label: k, value: String(v) });
    }
  }

  if (rows.length === 0) return null;

  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-[var(--spacing-8)] gap-y-[var(--spacing-4)]">
      {rows.map(({ label, value }) => (
        <div key={label} className="flex flex-col gap-0.5">
          <dt className="text-[11px] font-semibold text-[var(--color-earth-500)] uppercase tracking-wider">
            {label}
          </dt>
          <dd className="text-sm font-medium text-[var(--color-earth-800)]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProductDetailSkeleton() {
  return (
    <div className="container-brand py-[var(--spacing-8)] md:py-[var(--spacing-12)]">
      <div className="h-4 w-64 bg-[var(--color-earth-100)] rounded animate-pulse mb-[var(--spacing-8)]" />
      <div className="grid md:grid-cols-2 gap-[var(--spacing-10)] lg:gap-[var(--spacing-16)]">
        <div className="aspect-square rounded-[var(--radius-image)] bg-[var(--color-earth-100)] animate-pulse" />
        <div className="flex flex-col gap-[var(--spacing-6)]">
          <div className="h-8 w-3/4 bg-[var(--color-earth-100)] rounded animate-pulse" />
          <div className="h-6 w-24 bg-[var(--color-earth-100)] rounded animate-pulse" />
          <div className="h-20 bg-[var(--color-earth-100)] rounded animate-pulse" />
          <div className="h-12 w-40 bg-[var(--color-earth-100)] rounded animate-pulse" />
        </div>
      </div>
    </div>
  );
}
