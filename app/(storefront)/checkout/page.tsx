export const instant = false;

/**
 * /checkout — Review Order page (WhatsApp-first flow)
 *
 * Shows the customer a summary of their cart items, validates stock,
 * and lets them send the order to Bhoomi Art via WhatsApp.
 *
 * No login is required. No payment is collected. The order is only
 * confirmed once Bhoomi Art responds on WhatsApp.
 */
import type { Metadata } from 'next';
import { ReviewOrderClient } from './ReviewOrderClient';

export const metadata: Metadata = {
  title: 'Review Order',
  robots: { index: false },
};

export default function CheckoutPage() {
  return <ReviewOrderClient />;
}
