'use client';

/**
 * MediaManager — slot-based image/video manager for a product.
 *
 * Shows a named template of image slots (Thumbnail, Front View, etc.).
 * Each slot can hold one media item uploaded directly into it.
 * Extra/unassigned items appear below in a free grid.
 * Drag-to-reorder works within the free grid.
 *
 * API calls:
 *   POST   /api/admin/upload-product-media  — upload (with imageRole)
 *   DELETE /api/admin/media/[id]            — delete
 *   PATCH  /api/admin/media/[id]            — bulk reorder / role update
 */

import * as React from 'react';
import Image from 'next/image';

export type MediaItem = {
  id: string;
  url: string;
  media_type: string;
  alt_text: string | null;
  display_order: number;
  image_role: string | null;
};

// ─── Slot definitions ─────────────────────────────────────────────────────────

export const IMAGE_SLOTS: { role: string; label: string; hint: string; accept: string }[] = [
  {
    role: 'thumbnail',
    label: '1. Product Thumbnail',
    hint: 'Main image — shown on listing cards and as the first gallery image.',
    accept: 'image/*',
  },
  {
    role: 'front_view',
    label: '2. Front View',
    hint: 'Clean front-facing shot of the product.',
    accept: 'image/*',
  },
  {
    role: 'side_view',
    label: '3. Side View',
    hint: 'Side angle to show depth, profile, and proportions.',
    accept: 'image/*',
  },
  {
    role: 'detail',
    label: '4. Detail / Close-up',
    hint: 'Close-up of the art motif, texture, or decorative finish.',
    accept: 'image/*',
  },
  {
    role: 'top_view',
    label: '5. Top View',
    hint: "Bird's-eye view to show the shape from above.",
    accept: 'image/*',
  },
  {
    role: 'lifestyle',
    label: '6. Lifestyle Shot',
    hint: 'Product in a room or garden setting to show scale and styling.',
    accept: 'image/*',
  },
  {
    role: 'dimensions',
    label: '7. Dimensions Reference',
    hint: 'Product photo with measurement annotations overlaid.',
    accept: 'image/*',
  },
  {
    role: 'customisation',
    label: '9. Customisation — Before & After',
    hint: 'Side-by-side or split image showing the original piece and the customised result.',
    accept: 'image/*',
  },
  {
    role: 'video',
    label: '8. Product Video',
    hint: '360° or demo video (MP4 / WebM, max 50 MB).',
    accept: 'video/mp4,video/webm',
  },
];

// ─── Component ────────────────────────────────────────────────────────────────

interface MediaManagerProps {
  productId: string;
  media: MediaItem[];
}

export function MediaManager({ productId, media: initialMedia }: MediaManagerProps) {
  const [media, setMedia] = React.useState<MediaItem[]>(initialMedia);
  const [uploading, setUploading] = React.useState<Record<string, boolean>>({});
  const [error, setError] = React.useState<string | null>(null);
  const fileRefs = React.useRef<Record<string, HTMLInputElement | null>>({});

  // Index media by role for quick slot lookup
  const byRole = React.useMemo(() => {
    const map: Record<string, MediaItem> = {};
    for (const item of media) {
      if (item.image_role && !map[item.image_role]) map[item.image_role] = item;
    }
    return map;
  }, [media]);

  // Items without a named slot (or duplicates beyond the first per role)
  const unslotted = React.useMemo(() => {
    const usedIds = new Set(Object.values(byRole).map((m) => m.id));
    return media
      .filter((m) => !usedIds.has(m.id))
      .sort((a, b) => a.display_order - b.display_order);
  }, [media, byRole]);

  // ── Upload ────────────────────────────────────────────────────────────────

  async function uploadFile(file: File, role: string) {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');
    if (!isImage && !isVideo) {
      setError(`${file.name}: unsupported type.`);
      return;
    }
    if (file.size > 52_428_800) {
      setError(`${file.name}: exceeds 50MB.`);
      return;
    }

    setError(null);
    setUploading((u) => ({ ...u, [role]: true }));

    const form = new FormData();
    form.append('file', file);
    form.append('productId', productId);
    form.append('imageRole', role);

    const res = await fetch('/api/admin/upload-product-media', { method: 'POST', body: form });
    const json = (await res.json()) as {
      url?: string;
      id?: string;
      image_role?: string | null;
      error?: string;
    };

    setUploading((u) => ({ ...u, [role]: false }));

    if (!res.ok || json.error) {
      setError(json.error ?? 'Upload failed.');
      return;
    }

    const newItem: MediaItem = {
      id: json.id!,
      url: json.url!,
      media_type: isVideo ? 'video' : 'image',
      alt_text: null,
      display_order: media.length,
      image_role: json.image_role ?? role,
    };

    // If a slot already had an item, replace it (old row stays in DB until deleted)
    setMedia((prev) => {
      const existing = prev.find((m) => m.image_role === role);
      if (existing) return prev.map((m) => (m.id === existing.id ? newItem : m));
      return [...prev, newItem];
    });
  }

  // ── Delete ────────────────────────────────────────────────────────────────

  async function handleDelete(mediaId: string) {
    const res = await fetch(`/api/admin/media/${mediaId}`, { method: 'DELETE' });
    if (!res.ok) {
      const j = (await res.json()) as { error?: string };
      setError(j.error ?? 'Delete failed.');
      return;
    }
    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
  }

  // ── Drag-reorder (unslotted grid only) ────────────────────────────────────

  function handleDragStart(e: React.DragEvent, index: number) {
    e.dataTransfer.setData('dragIndex', String(index));
  }

  async function handleDrop(e: React.DragEvent, dropIndex: number) {
    e.preventDefault();
    const dragIndex = Number(e.dataTransfer.getData('dragIndex'));
    if (dragIndex === dropIndex) return;

    const reordered = [...unslotted];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(dropIndex, 0, moved);
    const withOrder = reordered.map((item, i) => ({ ...item, display_order: i }));

    // Update state
    setMedia((prev) => {
      const usedIds = new Set(withOrder.map((m) => m.id));
      return [...prev.filter((m) => !usedIds.has(m.id)), ...withOrder];
    });

    await fetch(`/api/admin/media/bulk`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: withOrder.map((m) => ({ id: m.id, display_order: m.display_order })),
      }),
    });
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-[var(--spacing-8)]">
      {error && (
        <div
          role="alert"
          className="px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-md)] bg-[var(--color-error-light)] border border-[var(--color-error)]/20"
        >
          <p className="text-sm text-[var(--color-error)]">{error}</p>
        </div>
      )}

      {/* ── Named slots ─────────────────────────────────────────── */}
      <div>
        <p className="text-xs text-[var(--color-earth-500)] mb-[var(--spacing-4)] bg-[var(--color-earth-50)] rounded-[var(--radius-md)] px-[var(--spacing-4)] py-[var(--spacing-3)]">
          Upload one image per slot. The{' '}
          <strong className="font-semibold text-[var(--color-earth-700)]">Product Thumbnail</strong>{' '}
          is shown on listing cards and is the first gallery image on the product page.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--spacing-4)]">
          {IMAGE_SLOTS.map((slot) => {
            const item = byRole[slot.role] ?? null;
            const busy = uploading[slot.role] ?? false;
            const isThumbnail = slot.role === 'thumbnail';

            return (
              <div key={slot.role} className="flex flex-col gap-[var(--spacing-2)]">
                {/* Slot label */}
                <div className="flex items-center gap-[var(--spacing-1-5)]">
                  {isThumbnail && (
                    <svg
                      aria-hidden="true"
                      className="w-3.5 h-3.5 shrink-0"
                      viewBox="0 0 20 20"
                      fill="var(--color-warning)"
                    >
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  )}
                  <p className="text-xs font-semibold text-[var(--color-earth-800)]">
                    {slot.label}
                  </p>
                </div>

                {/* Slot card */}
                <div
                  className={[
                    'relative rounded-[var(--radius-lg)] overflow-hidden border-2 transition-colors',
                    isThumbnail
                      ? 'border-[var(--color-warning)] aspect-square'
                      : slot.role === 'video'
                        ? 'border-[var(--color-earth-200)] aspect-video'
                        : 'border-[var(--color-earth-200)] aspect-square',
                  ].join(' ')}
                >
                  {item ? (
                    // ── Filled slot ──────────────────────────────
                    <div className="group w-full h-full">
                      {item.media_type === 'video' ? (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[var(--color-earth-50)]">
                          <svg
                            className="w-10 h-10 text-[var(--color-earth-400)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.5"
                              d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.5"
                              d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                            />
                          </svg>
                          <p className="text-xs text-[var(--color-earth-500)]">Video uploaded</p>
                        </div>
                      ) : (
                        <Image
                          src={item.url}
                          alt={item.alt_text ?? slot.label}
                          fill
                          className="object-cover"
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        />
                      )}

                      {/* Thumbnail crown badge */}
                      {isThumbnail && (
                        <span className="absolute top-1.5 left-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-bold bg-[var(--color-warning)] text-white leading-none">
                          <svg
                            aria-hidden="true"
                            className="w-2.5 h-2.5"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                          >
                            <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                          </svg>
                          Thumbnail
                        </span>
                      )}

                      {/* Hover actions */}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-[var(--spacing-2)]">
                        {/* Replace */}
                        <button
                          type="button"
                          onClick={() => fileRefs.current[slot.role]?.click()}
                          aria-label={`Replace ${slot.label}`}
                          className="w-8 h-8 rounded-full bg-white/90 flex items-center justify-center hover:bg-white transition-colors"
                          title="Replace"
                        >
                          <svg
                            className="w-4 h-4 text-[var(--color-earth-800)]"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                            />
                          </svg>
                        </button>
                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Remove ${slot.label}`}
                          className="w-8 h-8 rounded-full bg-[var(--color-error)] flex items-center justify-center hover:opacity-90 transition-opacity"
                          title="Remove"
                        >
                          <svg
                            className="w-4 h-4 text-white"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="2.5"
                          >
                            <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ) : (
                    // ── Empty slot ───────────────────────────────
                    <button
                      type="button"
                      onClick={() => fileRefs.current[slot.role]?.click()}
                      disabled={busy}
                      className="w-full h-full flex flex-col items-center justify-center gap-[var(--spacing-2)] text-[var(--color-earth-400)] hover:text-[var(--color-brand-primary)] hover:bg-[var(--color-earth-50)] transition-colors"
                      aria-label={`Upload ${slot.label}`}
                    >
                      {busy ? (
                        <span
                          aria-hidden="true"
                          className="w-6 h-6 rounded-full border-2 border-[var(--color-earth-200)] border-t-[var(--color-brand-primary)] animate-spin"
                        />
                      ) : (
                        <svg
                          className="w-7 h-7"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                      )}
                      <span className="text-xs font-medium text-center px-2">
                        {busy ? 'Uploading…' : 'Upload'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Hint */}
                <p className="text-[11px] text-[var(--color-earth-400)] leading-tight">
                  {slot.hint}
                </p>

                {/* Hidden file input per slot */}
                <input
                  ref={(el) => {
                    fileRefs.current[slot.role] = el;
                  }}
                  type="file"
                  accept={slot.accept}
                  className="sr-only"
                  aria-hidden="true"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadFile(f, slot.role);
                    e.target.value = '';
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Unslotted / extra images ─────────────────────────────── */}
      {unslotted.length > 0 && (
        <div>
          <p className="text-sm font-semibold text-[var(--color-earth-700)] mb-[var(--spacing-3)]">
            Additional Images
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-[var(--spacing-3)]">
            {unslotted.map((item, index) => (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => handleDrop(e, index)}
                className="relative group rounded-[var(--radius-md)] overflow-hidden bg-[var(--color-earth-50)] border border-[var(--color-earth-100)] aspect-square cursor-grab active:cursor-grabbing"
              >
                {item.media_type === 'video' ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <svg
                      className="w-6 h-6 text-[var(--color-earth-400)]"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                        d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                        d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                  </div>
                ) : (
                  <Image
                    src={item.url}
                    alt={item.alt_text ?? `Image ${index + 1}`}
                    fill
                    className="object-cover"
                    sizes="(max-width: 640px) 33vw, 16vw"
                  />
                )}
                <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-black/50 text-white text-[9px] font-bold flex items-center justify-center">
                  {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label={`Delete image ${index + 1}`}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[var(--color-error)] text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                >
                  <svg
                    className="w-3 h-3"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
          <p className="mt-[var(--spacing-2)] text-xs text-[var(--color-earth-400)]">
            Drag to reorder.
          </p>
        </div>
      )}
    </div>
  );
}
