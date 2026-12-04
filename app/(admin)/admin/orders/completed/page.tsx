export const instant = false;

import { redirect } from 'next/navigation';

export default function CompletedOrdersPage() {
  redirect('/admin/orders?status=delivered');
}
