/**
 * lib/db/customers.ts
 *
 * Server-side query functions for customer data.
 * All reads use the admin client (bypasses RLS) — always call requireStaff()
 * before using these in page components.
 */

import { createAdminClient } from '@/lib/supabase/admin';

export interface CustomerAddress {
  id: string;
  label: string | null;
  full_name: string;
  phone: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  is_default: boolean;
  created_at: string;
}

export interface CustomerOrderSummary {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  total_amount: number | null;
  created_at: string;
}

export interface Customer {
  id: string;
  email: string | null;
  full_name: string | null;
  whatsapp_number: string | null;
  created_at: string;
  order_count: number;
  total_spent: number;
}

export interface CustomerDetail extends Customer {
  addresses: CustomerAddress[];
  recent_orders: CustomerOrderSummary[];
}

// ─── List ─────────────────────────────────────────────────────────────────────

export async function listCustomers({
  limit = 50,
  offset = 0,
  search,
}: {
  limit?: number;
  offset?: number;
  search?: string;
} = {}): Promise<{ customers: Customer[]; total: number }> {
  const admin = createAdminClient();

  let query = admin
    .from('profiles')
    .select('id, email, full_name, whatsapp_number, created_at', { count: 'exact' })
    .eq('role', 'customer')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search?.trim()) {
    query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(`listCustomers: ${error.message}`);

  if (!data || data.length === 0) {
    return { customers: [], total: count ?? 0 };
  }

  // Fetch order stats for the returned customers in one query
  const customerIds = data.map((p) => p.id);
  const { data: orderStats, error: statsError } = await admin
    .from('orders')
    .select('user_id, total_amount')
    .in('user_id', customerIds)
    .not('total_amount', 'is', null);

  if (statsError) throw new Error(`listCustomers (order stats): ${statsError.message}`);

  // Aggregate per customer
  const statsMap: Record<string, { order_count: number; total_spent: number }> = {};
  for (const row of orderStats ?? []) {
    if (!row.user_id) continue;
    if (!statsMap[row.user_id]) statsMap[row.user_id] = { order_count: 0, total_spent: 0 };
    statsMap[row.user_id].order_count += 1;
    statsMap[row.user_id].total_spent += row.total_amount ?? 0;
  }

  const customers: Customer[] = data.map((p) => ({
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    whatsapp_number: p.whatsapp_number ?? null,
    created_at: p.created_at,
    order_count: statsMap[p.id]?.order_count ?? 0,
    total_spent: statsMap[p.id]?.total_spent ?? 0,
  }));

  return { customers, total: count ?? 0 };
}

// ─── Detail ───────────────────────────────────────────────────────────────────

export async function getCustomerById(id: string): Promise<CustomerDetail | null> {
  const admin = createAdminClient();

  // Profile
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, email, full_name, whatsapp_number, created_at, role')
    .eq('id', id)
    .single();

  if (profileError) {
    if (profileError.code === 'PGRST116') return null;
    throw new Error(`getCustomerById (profile): ${profileError.message}`);
  }

  if (!profile || profile.role !== 'customer') return null;

  // Addresses
  const { data: addresses, error: addrError } = await admin
    .from('customer_addresses')
    .select(
      'id, label, full_name, phone, address_line1, address_line2, city, state, postal_code, is_default, created_at'
    )
    .eq('user_id', id)
    .order('is_default', { ascending: false })
    .order('updated_at', { ascending: false });

  if (addrError) throw new Error(`getCustomerById (addresses): ${addrError.message}`);

  // Orders
  const { data: orders, error: ordersError } = await admin
    .from('orders')
    .select('id, order_number, status, payment_status, total_amount, created_at')
    .eq('user_id', id)
    .order('created_at', { ascending: false })
    .limit(10);

  if (ordersError) throw new Error(`getCustomerById (orders): ${ordersError.message}`);

  // Aggregate totals across all orders
  const { data: allOrders, error: allOrdersError } = await admin
    .from('orders')
    .select('total_amount')
    .eq('user_id', id)
    .not('total_amount', 'is', null);

  if (allOrdersError) throw new Error(`getCustomerById (all orders): ${allOrdersError.message}`);

  const order_count = allOrders?.length ?? 0;
  const total_spent = (allOrders ?? []).reduce((sum, o) => sum + (o.total_amount ?? 0), 0);

  return {
    id: profile.id,
    email: profile.email,
    full_name: profile.full_name,
    whatsapp_number: profile.whatsapp_number ?? null,
    created_at: profile.created_at,
    order_count,
    total_spent,
    addresses: (addresses ?? []) as CustomerAddress[],
    recent_orders: (orders ?? []) as CustomerOrderSummary[],
  };
}
