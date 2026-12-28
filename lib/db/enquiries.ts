/**
 * lib/db/enquiries.ts
 *
 * Server-side query functions for the enquiries table.
 * All reads use the admin client (bypasses RLS) — always call requireStaff()
 * before using these in page components.
 */

import { createAdminClient } from '@/lib/supabase/admin';

export interface EnquiryItem {
  id: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  snapshot: unknown;
  products: {
    id: string;
    name: string;
    slug: string;
    product_media: { url: string; display_order: number }[];
  } | null;
}

export interface Enquiry {
  id: string;
  enquiry_ref: string;
  customer_name: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  note: string | null;
  estimated_total: number;
  status: string;
  stock_released: boolean;
  order_id: string | null;
  created_at: string;
  updated_at: string;
  enquiry_items: EnquiryItem[];
}

const ENQUIRY_SELECT = `
  id, enquiry_ref, customer_name, phone, whatsapp_number, email,
  note, estimated_total, status, stock_released, order_id, created_at, updated_at,
  enquiry_items(
    id, quantity, unit_price, line_total, snapshot,
    products(id, name, slug, product_media(url, display_order))
  )
`;

export async function listEnquiries({
  status,
  limit = 50,
  offset = 0,
  search,
}: {
  status?: string;
  limit?: number;
  offset?: number;
  search?: string;
} = {}): Promise<{ enquiries: Enquiry[]; total: number }> {
  const admin = createAdminClient();
  let query = admin
    .from('enquiries')
    .select(ENQUIRY_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status && status !== 'all')
    query = query.eq('status', status as 'new' | 'contacted' | 'converted' | 'closed');
  if (search?.trim()) {
    query = query.or(
      `enquiry_ref.ilike.%${search}%,customer_name.ilike.%${search}%,phone.ilike.%${search}%`
    );
  }

  const { data, error, count } = await query;
  if (error) throw new Error(`listEnquiries: ${error.message}`);
  return { enquiries: (data ?? []) as Enquiry[], total: count ?? 0 };
}

export async function getEnquiryById(id: string): Promise<Enquiry | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('enquiries')
    .select(ENQUIRY_SELECT)
    .eq('id', id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(`getEnquiryById: ${error.message}`);
  }
  return data as Enquiry;
}

export async function listEnquiriesByCustomer(userId: string, limit = 20): Promise<Enquiry[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('enquiries')
    .select(ENQUIRY_SELECT)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`listEnquiriesByCustomer: ${error.message}`);
  return (data ?? []) as Enquiry[];
}

export async function countNewEnquiries(): Promise<number> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from('enquiries')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'new');
  if (error) return 0;
  return count ?? 0;
}
