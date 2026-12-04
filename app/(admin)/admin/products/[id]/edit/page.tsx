export const instant = false;

/**
 * /admin/products/[id]/edit — Edit an existing product.
 */

import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { createAdminClient } from '@/lib/supabase/admin';
import { ProductForm } from '../../ProductForm';

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;

  const admin = createAdminClient();
  const [productRes, categoriesRes, mediaRes, categoryMapRes] = await Promise.all([
    admin.from('products').select('*').eq('id', id).single(),
    admin.from('categories').select('id, name').order('display_order', { ascending: true }),
    admin
      .from('product_media')
      .select('id, url, media_type, alt_text, display_order, image_role')
      .eq('product_id', id)
      .order('display_order', { ascending: true }),
    admin.from('product_category_map').select('category_id').eq('product_id', id).maybeSingle(),
  ]);

  if (productRes.error || !productRes.data) notFound();

  const product = productRes.data;
  const categories = categoriesRes.data ?? [];
  const media = mediaRes.data ?? [];
  const currentCategoryId = categoryMapRes.data?.category_id ?? null;

  return (
    <div>
      <AdminPageHeader
        title={`Edit: ${product.name}`}
        description="Update product details, media, and SEO settings."
        breadcrumbs={[
          { label: 'Dashboard', href: '/admin/dashboard' },
          { label: 'Products', href: '/admin/products' },
          { label: product.name },
        ]}
      />

      <ProductForm
        product={product}
        categories={categories}
        media={media}
        currentCategoryId={currentCategoryId}
      />
    </div>
  );
}
