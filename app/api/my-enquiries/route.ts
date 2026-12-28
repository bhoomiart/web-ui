/**
 * GET /api/my-enquiries
 *
 * Returns the signed-in customer's enquiry history.
 * Returns 401 if not signed in.
 */
import { NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer';
import { listEnquiriesByCustomer } from '@/lib/db/enquiries';

export async function GET() {
  const customer = await requireCustomerApi();
  if (customer instanceof NextResponse) return customer;

  const enquiries = await listEnquiriesByCustomer(customer.id);
  return NextResponse.json({ enquiries });
}
