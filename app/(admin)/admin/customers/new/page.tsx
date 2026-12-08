export const instant = false;

/**
 * /admin/customers/new — Create a new customer account.
 * Accessible by admin and staff.
 */

import { requireStaff } from '@/lib/auth/admin';
import { AdminPageHeader } from '@/components/layout/AdminPageHeader';
import { CreateCustomerForm } from '@/components/admin/CreateCustomerForm';

export const metadata = { title: 'New Customer — Bhoomi Art Admin' };

export default async function NewCustomerPage() {
  await requireStaff();

  return (
    <div>
      <AdminPageHeader
        title="New Customer"
        description="Create a customer account manually."
        breadcrumbs={[
          { label: 'Dashboard', href: '/admin/dashboard' },
          { label: 'Customers', href: '/admin/customers' },
          { label: 'New Customer' },
        ]}
      />
      <div className="max-w-lg">
        <CreateCustomerForm />
      </div>
    </div>
  );
}
