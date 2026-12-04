'use client';

import { useRouter } from 'next/navigation';

interface SortOption {
  value: string;
  label: string;
}

interface SortSelectProps {
  options: SortOption[];
  current: string;
  collection?: string;
  availability: string;
}

function buildHref(sort: string, collection: string | undefined, availability: string): string {
  const p = new URLSearchParams();
  if (sort !== 'newest') p.set('sort', sort);
  if (collection) p.set('collection', collection);
  if (availability !== 'all') p.set('availability', availability);
  const q = p.toString();
  return q ? `/shop?${q}` : '/shop';
}

export function SortSelect({ options, current, collection, availability }: SortSelectProps) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-[var(--spacing-2)]">
      <label htmlFor="sort-select" className="text-sm text-[var(--color-earth-600)]">
        Sort:
      </label>
      <select
        id="sort-select"
        value={current}
        onChange={(e) => router.push(buildHref(e.target.value, collection, availability))}
        className="text-sm border border-[var(--color-earth-200)] rounded-[var(--radius-md)] px-[var(--spacing-3)] py-[var(--spacing-2)] bg-white text-[var(--color-earth-800)] focus:outline-none focus:border-[var(--color-brand-primary)] cursor-pointer"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
