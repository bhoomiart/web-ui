export const instant = false;

/**
 * /admin/orders/new — Manual order creation.
 * Accessible by admin and staff roles.
 */

import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { CreateOrderForm } from '@/components/admin/CreateOrderForm';

export const metadata = { title: 'New Order — Bhoomi Art Admin' };

export default async function NewOrderPage() {
  await requireStaff();

  return (
    <div>
      <AdminPageHeader
        title="New Order"
        description="Manually create an order on behalf of a customer."
        breadcrumbs={[
          { label: 'Dashboard', href: '/admin/dashboard' },
          { label: 'Orders', href: '/admin/orders' },
          { label: 'New Order' },
        ]}
      />
      <div className="max-w-2xl">
        <CreateOrderForm />
      </div>
    </div>
  );
}
