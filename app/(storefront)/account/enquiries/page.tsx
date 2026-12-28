export const instant = false;

/**
 * /account/enquiries — Customer's WhatsApp enquiry history.
 */
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { EnquiriesClient } from './EnquiriesClient';

export const metadata: Metadata = {
  title: 'My Enquiries',
  robots: { index: false },
};

export default function AccountEnquiriesPage() {
  return (
    <div>
      <h1 className="heading-2 mb-[var(--spacing-2)]">My Enquiries</h1>
      <p className="body-base text-[var(--color-earth-600)] mb-[var(--spacing-8)]">
        Track the status of your WhatsApp enquiries.
      </p>
      <Suspense>
        <EnquiriesClient />
      </Suspense>
    </div>
  );
}
