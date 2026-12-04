export const instant = false;

import { redirect } from 'next/navigation';

export default function PendingOrdersPage() {
  redirect('/admin/orders?status=pending');
}
