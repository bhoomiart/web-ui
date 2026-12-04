/**
 * POST /api/admin/products
 * Create a new product. Admin and staff.
 * Body: JSON product fields
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { slugify } from '@/lib/api/slugify';

export async function POST(request: NextRequest) {
  const auth = await requireStaffApi(request);
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as Record<string, unknown>;

  const name = body.name as string;
  if (!name?.trim()) {
    return NextResponse.json({ error: 'Product name is required.' }, { status: 400 });
  }

  const slug = (body.slug as string | undefined)?.trim() || slugify(name);

  const admin = createAdminClient();

  const parseDimensionsInput = (raw: unknown): import('@/lib/types/database').Json | null => {
    if (!raw || (raw as string).toString().trim() === '') return null;
    if (typeof raw === 'object' && raw !== null) return raw as import('@/lib/types/database').Json;
    const parts = (raw as string).split(/[x×]/i).map((s) => s.trim());
    if (parts.length === 3) {
      const [w, b, h] = parts.map(Number);
      if (!isNaN(w) && !isNaN(b) && !isNaN(h))
        return { w, b, h } as import('@/lib/types/database').Json;
    }
    return { raw: raw as string } as import('@/lib/types/database').Json;
  };

  const parsePackageDimensionsInput = (
    raw: unknown
  ): import('@/lib/types/database').Json | null => {
    if (!raw || (raw as string).toString().trim() === '') return null;
    if (typeof raw === 'object' && raw !== null) return raw as import('@/lib/types/database').Json;
    const parts = (raw as string).split(/[x×]/i).map((s) => s.trim());
    if (parts.length === 3) {
      const [l, b, h] = parts.map(Number);
      if (!isNaN(l) && !isNaN(b) && !isNaN(h))
        return { l, b, h } as import('@/lib/types/database').Json;
    }
    return { raw: raw as string } as import('@/lib/types/database').Json;
  };

  const { data: product, error } = await admin
    .from('products')
    .insert({
      name,
      slug,
      short_description: (body.short_description as string) || null,
      long_description: (body.long_description as string) || null,
      materials: (body.materials as string) || null,
      care_instructions: (body.care_instructions as string) || null,
      story_content: (body.story_content as string) || null,
      price: body.price != null && body.price !== '' ? Number(body.price) : null,
      compare_at_price:
        body.compare_at_price != null && body.compare_at_price !== ''
          ? Number(body.compare_at_price)
          : null,
      sku: (body.sku as string) || null,
      vendor: (body.vendor as string) || null,
      art_type: (body.art_type as string) || null,
      color: (body.color as string) || null,
      finish: (body.finish as string) || null,
      weight_grams:
        body.weight_grams != null && body.weight_grams !== '' ? Number(body.weight_grams) : null,
      package_content: (body.package_content as string) || null,
      package_dimensions: parsePackageDimensionsInput(body.package_dimensions),
      hsn_code: (body.hsn_code as string) || null,
      dispatch_timeline: (body.dispatch_timeline as string) || null,
      dimensions: parseDimensionsInput(body.dimensions),
      specifications: body.specifications
        ? typeof body.specifications === 'string'
          ? (() => {
              try {
                return JSON.parse(body.specifications as string);
              } catch {
                return { raw: body.specifications };
              }
            })()
          : body.specifications
        : null,
      availability_type: ((body.availability_type as string | undefined) ??
        'ready_to_ship') as never,
      preparation_time: (body.preparation_time as string) || null,
      status: ((body.status as string | undefined) ?? 'draft') as never,
      is_featured: body.is_featured === true,
      is_signature: body.is_signature === true,
      is_bestseller: body.is_bestseller === true,
      is_new_arrival: body.is_new_arrival === true,
      seo_title: (body.seo_title as string) || null,
      seo_description: (body.seo_description as string) || null,
      seo_slug: (body.seo_slug as string) || null,
      og_image_url: (body.og_image_url as string) || null,
    })
    .select('id, slug')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // For ready_to_ship products, create an inventory row immediately so the
  // product shows up in /admin/inventory and the storefront doesn't treat it
  // as out-of-stock solely due to a missing row.
  const availabilityType = (body.availability_type as string | undefined) ?? 'ready_to_ship';
  if (availabilityType === 'ready_to_ship') {
    await admin.from('inventory').insert({
      product_id: product.id,
      variant_id: null,
      reserved_stock: 0,
      total_stock: 0,
      tracking_enabled: true,
      low_stock_threshold: 5,
    });
  }

  // Assign category if provided
  const categoryId = (body.category_id as string | undefined)?.trim() || null;
  if (categoryId) {
    await admin
      .from('product_category_map')
      .insert({ product_id: product.id, category_id: categoryId });
  }

  // Audit log
  await admin.from('audit_logs').insert({
    actor_id: auth.user.id,
    action: 'product.create',
    table_name: 'products',
    record_id: product.id,
  });

  return NextResponse.json({ product }, { status: 201 });
}
