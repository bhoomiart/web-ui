'use client';

/**
 * CreateInventoryClient
 *
 * For ready_to_ship products that have no inventory row yet.
 * Clicking "Set Up Stock" calls POST /api/admin/inventory to create the row,
 * then immediately opens the StockAdjustModal so the admin can enter the
 * initial quantity — all without leaving the inventory page.
 */

import React from 'react';
import { useRouter } from 'next/navigation';
import { StockAdjustModal } from './StockAdjustModal';

interface CreateInventoryClientProps {
  productId: string;
  productName: string;
}

export function CreateInventoryClient({ productId, productName }: CreateInventoryClientProps) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [inventoryId, setInventoryId] = React.useState<string | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);

  async function handleSetUp() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: productId }),
      });
      const data = (await res.json()) as { inventoryId?: string; error?: string };
      if (!res.ok) {
        setError(data.error ?? 'Failed to create inventory record.');
        return;
      }
      setInventoryId(data.inventoryId!);
      setModalOpen(true);
    } catch {
      setError('Network error — please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleSuccess() {
    setModalOpen(false);
    router.refresh();
  }

  return (
    <>
      <span className="inline-flex flex-col items-start gap-0.5">
        <button
          type="button"
          onClick={handleSetUp}
          disabled={loading}
          className={
            'inline-flex items-center gap-1 px-[var(--spacing-3)] py-[var(--spacing-1)] ' +
            'rounded-[var(--radius-sm)] text-xs font-semibold ' +
            'border border-[var(--color-warning)] ' +
            'bg-[var(--color-warning-light)] ' +
            'hover:bg-[var(--color-warning)] hover:text-white ' +
            'transition-colors disabled:opacity-60 disabled:cursor-not-allowed'
          }
          style={{ color: 'var(--color-warning)' }}
          aria-label={`Set up stock for ${productName}`}
        >
          {loading ? 'Creating…' : 'Set Up Stock'}
        </button>
        {error && (
          <span className="text-xs" style={{ color: 'var(--color-error)' }}>
            {error}
          </span>
        )}
      </span>

      {inventoryId && (
        <StockAdjustModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSuccess={handleSuccess}
          inventoryId={inventoryId}
          productName={productName}
          availableStock={0}
        />
      )}
    </>
  );
}
