/**
 * lib/db/inventory.ts
 *
 * Server-side inventory query and mutation functions.
 *
 * CRITICAL: stock is reserved only by create_order_with_stock() (SELECT FOR UPDATE
 * inside one transaction). Never bypass this with plain UPDATEs.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

// ─── Read ──────────────────────────────────────────────────────────────────

export async function getInventory(productId: string, variantId?: string) {
  const supabase = await createClient();
  let query = supabase.from('inventory').select('*').eq('product_id', productId);

  if (variantId) {
    query = query.eq('variant_id', variantId);
  } else {
    query = query.is('variant_id', null);
  }

  const { data, error } = await query.single();
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`getInventory: ${error.message}`);
  }
  return data;
}

export async function getInventoryWithProduct() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('inventory')
    .select('*, products(id, name, slug, status, availability_type)')
    .order('available_stock', { ascending: true });

  if (error) throw new Error(`getInventoryWithProduct: ${error.message}`);
  return data ?? [];
}

/**
 * Returns active ready_to_ship products that have no base-product inventory
 * row (variant_id IS NULL). These products will appear out-of-stock on the
 * storefront but are invisible on the admin inventory page.
 * Used to show a "needs inventory setup" warning on /admin/inventory.
 */
export async function getReadyToShipProductsWithoutInventory() {
  const supabase = await createClient();

  const { data: products, error: prodError } = await supabase
    .from('products')
    .select('id, name, slug, status, availability_type')
    .eq('status', 'active')
    .eq('availability_type', 'ready_to_ship');

  if (prodError) throw new Error(`getReadyToShipProductsWithoutInventory: ${prodError.message}`);
  if (!products || products.length === 0) return [];

  const ids = products.map((p) => p.id);

  const { data: inventoryRows, error: invError } = await supabase
    .from('inventory')
    .select('product_id')
    .in('product_id', ids)
    .is('variant_id', null);

  if (invError) throw new Error(`getReadyToShipProductsWithoutInventory: ${invError.message}`);

  const hasRow = new Set((inventoryRows ?? []).map((r) => r.product_id));
  return products.filter((p) => !hasRow.has(p.id));
}

/**
 * Returns active products whose availability_type is 'out_of_stock' but
 * have no row in the inventory table (or only rows for variants, not the
 * base product). These products are out of stock on the storefront but
 * would be invisible to queries that only read the inventory table.
 */
export async function getOutOfStockProductsWithoutInventory() {
  const supabase = await createClient();

  // Fetch all active products flagged out_of_stock
  const { data: flaggedProducts, error: prodError } = await supabase
    .from('products')
    .select('id, name, slug, status, availability_type')
    .eq('status', 'active')
    .eq('availability_type', 'out_of_stock');

  if (prodError) throw new Error(`getOutOfStockProductsWithoutInventory: ${prodError.message}`);
  if (!flaggedProducts || flaggedProducts.length === 0) return [];

  const ids = flaggedProducts.map((p) => p.id);

  // Find which of those have a base-product inventory row (variant_id IS NULL)
  const { data: inventoryRows, error: invError } = await supabase
    .from('inventory')
    .select('product_id')
    .in('product_id', ids)
    .is('variant_id', null);

  if (invError) throw new Error(`getOutOfStockProductsWithoutInventory: ${invError.message}`);

  const hasInventoryRow = new Set((inventoryRows ?? []).map((r) => r.product_id));

  // Return only those without a base inventory row
  return flaggedProducts.filter((p) => !hasInventoryRow.has(p.id));
}

// ─── Stock reservation ─────────────────────────────────────────────────────
// Reservation happens inside create_order_with_stock() (migration 023), in the same
// transaction as the order, under row locks. There is intentionally no separate
// reserve function here: reserving outside that transaction is how stock is oversold.

// ─── Manual stock adjustment ───────────────────────────────────────────────

export async function adjustStock({
  inventoryId,
  changeQty,
  changeType,
  reason,
  actorId,
}: {
  inventoryId: string;
  changeQty: number; // positive = add, negative = remove
  changeType: string;
  reason: string;
  actorId: string;
}) {
  const admin = createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin.rpc as any)('adjust_stock_manual', {
    p_inventory_id: inventoryId,
    p_change_qty: changeQty,
    p_change_type: changeType,
    p_reason: reason,
    p_actor_id: actorId,
  });

  if (error) throw new Error(`adjustStock: ${error.message}`);
}

// ─── Inventory movements history ──────────────────────────────────────────

export async function listInventoryMovements(inventoryId?: string, limit = 50) {
  const supabase = await createClient();
  let query = supabase
    .from('inventory_movements')
    .select('*, inventory(product_id, products(name, slug))')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (inventoryId) query = query.eq('inventory_id', inventoryId);

  const { data, error } = await query;
  if (error) throw new Error(`listInventoryMovements: ${error.message}`);
  return data ?? [];
}
