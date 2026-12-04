'use client';

/**
 * ProductGallery — redesigned with prev/next arrow buttons,
 * image counter, thumbnail strip, keyboard navigation, and
 * lazy video loading.
 */

import Image from 'next/image';
import React from 'react';

interface MediaItem {
  id?: string;
  url: string;
  alt_text: string | null;
  media_type?: string;
  display_order?: number;
}

interface ProductGalleryProps {
  images: MediaItem[];
  video: MediaItem | null;
  productName: string;
}

export function ProductGallery({ images, video, productName }: ProductGalleryProps) {
  const hasVideo = video != null;

  // Build a unified slide list: images first, video last
  const slides: Array<{ type: 'image'; item: MediaItem } | { type: 'video'; item: MediaItem }> = [
    ...images.map((img) => ({ type: 'image' as const, item: img })),
    ...(hasVideo ? [{ type: 'video' as const, item: video! }] : []),
  ];
  const total = slides.length;

  const [active, setActive] = React.useState(0);
  const [videoReady, setVideoReady] = React.useState(false);
  const thumbsRef = React.useRef<HTMLDivElement>(null);

  // Scroll the active thumbnail into view
  React.useEffect(() => {
    const container = thumbsRef.current;
    if (!container) return;
    const thumb = container.children[active] as HTMLElement | undefined;
    thumb?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }, [active]);

  function goTo(index: number) {
    if (slides[index]?.type !== 'video') setVideoReady(false);
    setActive(index);
  }

  function prev() {
    goTo((active - 1 + total) % total);
  }
  function next() {
    goTo((active + 1) % total);
  }

  // Keyboard left/right on the main area
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowLeft') prev();
    else if (e.key === 'ArrowRight') next();
  }

  if (total === 0) {
    return (
      <div className="aspect-square rounded-[var(--radius-xl)] bg-[var(--color-earth-100)] flex items-center justify-center">
        <svg
          aria-hidden="true"
          className="w-16 h-16 text-[var(--color-earth-300)]"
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
    );
  }

  const currentSlide = slides[active];

  return (
    <div className="flex flex-col gap-[var(--spacing-3)]">
      {/* ── Main slide ─────────────────────────────────────────────── */}
      <div
        className="relative aspect-square rounded-[var(--radius-xl)] overflow-hidden bg-[var(--color-earth-100)] select-none outline-none"
        tabIndex={0}
        role="region"
        aria-label="Product image gallery"
        onKeyDown={handleKeyDown}
      >
        {/* Active slide content */}
        {currentSlide.type === 'image' ? (
          <Image
            key={currentSlide.item.url}
            src={currentSlide.item.url}
            alt={currentSlide.item.alt_text ?? productName}
            fill
            className="object-cover transition-opacity duration-300"
            priority={active === 0}
            sizes="(max-width: 768px) 100vw, 50vw"
          />
        ) : videoReady ? (
          <video
            src={currentSlide.item.url}
            controls
            autoPlay
            className="absolute inset-0 w-full h-full object-cover"
            aria-label={`${productName} video`}
          />
        ) : (
          /* Video click-to-load placeholder */
          <button
            type="button"
            onClick={() => setVideoReady(true)}
            className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-[var(--spacing-4)] bg-[var(--color-earth-900)]/10 hover:bg-[var(--color-earth-900)]/20 transition-colors"
            aria-label="Play product video"
          >
            <span className="w-16 h-16 rounded-full bg-[var(--color-brand-primary)] text-white flex items-center justify-center shadow-[var(--shadow-button)] hover:bg-[var(--color-earth-700)] transition-colors">
              <svg
                aria-hidden="true"
                className="w-7 h-7 ml-1"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
            <span className="text-sm font-semibold text-[var(--color-earth-700)]">Play video</span>
          </button>
        )}

        {/* Image counter badge — top right */}
        {total > 1 && (
          <span
            aria-live="polite"
            aria-atomic="true"
            className="absolute top-3 right-3 px-2.5 py-1 rounded-[var(--radius-full)] text-xs font-semibold bg-black/50 text-white backdrop-blur-sm pointer-events-none"
          >
            {active + 1} / {total}
          </span>
        )}

        {/* Prev / Next arrow buttons */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow-md flex items-center justify-center hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]"
            >
              <svg
                aria-hidden="true"
                className="w-4 h-4 text-[var(--color-earth-800)]"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 15l-5-5 5-5" />
              </svg>
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next image"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 shadow-md flex items-center justify-center hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]"
            >
              <svg
                aria-hidden="true"
                className="w-4 h-4 text-[var(--color-earth-800)]"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 5l5 5-5 5" />
              </svg>
            </button>
          </>
        )}

        {/* Dot indicators — mobile only, bottom centre */}
        {total > 1 && total <= 8 && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 md:hidden">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Go to image ${i + 1}`}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  i === active ? 'bg-white scale-125' : 'bg-white/50'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── Thumbnail strip ─────────────────────────────────────────── */}
      {total > 1 && (
        <div
          ref={thumbsRef}
          className="flex gap-[var(--spacing-2)] overflow-x-auto pb-1 scrollbar-hide"
          role="tablist"
          aria-label="Product image thumbnails"
        >
          {slides.map((slide, i) => {
            const isActive = i === active;
            return (
              <button
                key={slide.type === 'image' ? slide.item.url : 'video'}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={slide.type === 'video' ? 'Video' : `Image ${i + 1}`}
                onClick={() => goTo(i)}
                className={[
                  'relative shrink-0 w-16 h-16 rounded-[var(--radius-md)] overflow-hidden border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]',
                  isActive
                    ? 'border-[var(--color-brand-primary)] opacity-100 scale-105'
                    : 'border-transparent opacity-70 hover:opacity-100 hover:border-[var(--color-earth-300)]',
                ].join(' ')}
              >
                {slide.type === 'image' ? (
                  <Image
                    src={slide.item.url}
                    alt={slide.item.alt_text ?? `${productName} image ${i + 1}`}
                    fill
                    className="object-cover"
                    sizes="64px"
                  />
                ) : (
                  /* Video thumbnail */
                  <span className="w-full h-full flex items-center justify-center bg-[var(--color-earth-200)]">
                    <svg
                      aria-hidden="true"
                      className="w-6 h-6 text-[var(--color-brand-primary)]"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
