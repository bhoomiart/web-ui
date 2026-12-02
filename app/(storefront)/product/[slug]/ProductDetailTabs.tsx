'use client';

/**
 * ProductDetailTabs — replaces the accordion below the main product section.
 * Tabs: Product Info · Description · Shipping · Care Guide · Our Story
 * Only tabs with content are rendered.
 */

import React from 'react';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface TabContent {
  id: string;
  label: string;
  content: React.ReactNode;
}

interface ProductDetailTabsProps {
  tabs: TabContent[];
}

// ─── Component ─────────────────────────────────────────────────────────────────

export function ProductDetailTabs({ tabs }: ProductDetailTabsProps) {
  const [activeId, setActiveId] = React.useState(tabs[0]?.id ?? '');

  if (tabs.length === 0) return null;

  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];

  return (
    <div>
      {/* Tab bar */}
      <div
        role="tablist"
        aria-label="Product details"
        className="flex gap-0 border-b-2 border-[var(--color-earth-100)] overflow-x-auto scrollbar-hide"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          return (
            <button
              key={tab.id}
              role="tab"
              id={`tab-${tab.id}`}
              aria-controls={`panel-${tab.id}`}
              aria-selected={isActive}
              type="button"
              onClick={() => setActiveId(tab.id)}
              className={[
                'relative px-[var(--spacing-5)] py-[var(--spacing-3-5)] text-sm font-semibold whitespace-nowrap transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-brand-primary)]',
                isActive
                  ? 'text-[var(--color-brand-primary)]'
                  : 'text-[var(--color-earth-500)] hover:text-[var(--color-earth-800)]',
              ].join(' ')}
            >
              {tab.label}
              {/* Active underline */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-brand-primary)] rounded-full"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Panel */}
      <div
        key={activeTab.id}
        role="tabpanel"
        id={`panel-${activeTab.id}`}
        aria-labelledby={`tab-${activeTab.id}`}
        className="py-[var(--spacing-7)]"
      >
        {activeTab.content}
      </div>
    </div>
  );
}
