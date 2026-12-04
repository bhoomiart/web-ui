export const instant = false;

import { redirect } from 'next/navigation';

export default function CancelledOrdersPage() {
  redirect('/admin/orders?status=cancelled');
}
