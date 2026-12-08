/**
 * lib/invoiceToken.ts
 *
 * Generates and verifies a short HMAC token for public invoice URLs.
 *
 * URL shape:  /invoice/BA-20261208-6042?t=<token>
 *
 * The token is HMAC-SHA256(orderId, INVOICE_SECRET) truncated to 16 hex chars.
 * This makes the URL unguessable without knowing the secret, so the invoice
 * is effectively private even though the route requires no authentication.
 *
 * INVOICE_SECRET falls back to SUPABASE_SERVICE_ROLE_KEY so no extra env var
 * is needed in development; set a dedicated INVOICE_SECRET in production for
 * better key separation.
 */

import { createHmac } from 'crypto';

function secret(): string {
  const s = process.env.INVOICE_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!s) throw new Error('INVOICE_SECRET or SUPABASE_SERVICE_ROLE_KEY must be set');
  return s;
}

/** Generate a 16-char hex token for a given orderId. */
export function generateInvoiceToken(orderId: string): string {
  return createHmac('sha256', secret()).update(orderId).digest('hex').slice(0, 16);
}

/** Returns true if the token matches the orderId. */
export function verifyInvoiceToken(orderId: string, token: string): boolean {
  if (!token || token.length < 8) return false;
  const expected = generateInvoiceToken(orderId);
  // Constant-time comparison
  if (expected.length !== token.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ token.charCodeAt(i);
  }
  return diff === 0;
}
