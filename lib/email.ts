/**
 * lib/email.ts
 *
 * Thin wrapper around Resend for transactional emails.
 *
 * Required env vars:
 *   RESEND_API_KEY     — from resend.com dashboard
 *   EMAIL_FROM         — verified sender, e.g. "Bhoomi Art <orders@bhoomiart.com>"
 *   ADMIN_EMAIL        — where to send new-enquiry notifications
 *
 * RULE: server-only. Never import from a 'use client' file.
 */

import { Resend } from 'resend';

// Instantiated lazily so the build never fails when env vars are absent.
let _resend: Resend | null = null;
function getResend(): Resend {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

const FROM = process.env.EMAIL_FROM ?? 'Bhoomi Art <notifications@bhoomiart.com>';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? '';

export interface EnquiryEmailData {
  enquiryRef: string;
  customerName: string | null;
  phone: string | null;
  whatsappNumber: string | null;
  email: string | null;
  estimatedTotal: number;
  note: string | null;
  items: Array<{
    name: string;
    variantName: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);

function enquiryAdminHtml(d: EnquiryEmailData): string {
  const rows = d.items
    .map(
      (i) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #f0ebe4;">${i.name}${i.variantName ? ` — ${i.variantName}` : ''}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0ebe4;text-align:center;">${i.quantity}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0ebe4;text-align:right;">${fmt(i.unitPrice)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0ebe4;text-align:right;">${fmt(i.lineTotal)}</td>
      </tr>`
    )
    .join('');

  const waLink = d.whatsappNumber
    ? `<a href="https://wa.me/${d.whatsappNumber.replace(/\D/g, '')}" style="color:#2d7a4f;">Open WhatsApp</a>`
    : '—';

  return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>New Enquiry ${d.enquiryRef}</title></head>
<body style="margin:0;padding:0;background:#faf8f5;font-family:Georgia,serif;color:#2c1a0e;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#faf8f5;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.08);">
        <!-- Header -->
        <tr><td style="background:#2c1a0e;padding:28px 32px;">
          <h1 style="margin:0;font-size:22px;color:#f5ede2;letter-spacing:.5px;">🏺 New WhatsApp Enquiry</h1>
          <p style="margin:6px 0 0;color:#c4a882;font-size:13px;">Ref: <strong>${d.enquiryRef}</strong></p>
        </td></tr>
        <!-- Customer -->
        <tr><td style="padding:24px 32px 0;">
          <h2 style="margin:0 0 12px;font-size:15px;color:#7a4f2d;text-transform:uppercase;letter-spacing:.5px;">Customer</h2>
          <table cellpadding="0" cellspacing="0" width="100%">
            <tr><td style="padding:4px 0;color:#5c3d1e;font-size:14px;width:120px;">Name</td><td style="padding:4px 0;font-size:14px;">${d.customerName ?? '—'}</td></tr>
            <tr><td style="padding:4px 0;color:#5c3d1e;font-size:14px;">Phone</td><td style="padding:4px 0;font-size:14px;">${d.phone ?? '—'}</td></tr>
            <tr><td style="padding:4px 0;color:#5c3d1e;font-size:14px;">WhatsApp</td><td style="padding:4px 0;font-size:14px;">${waLink}</td></tr>
            <tr><td style="padding:4px 0;color:#5c3d1e;font-size:14px;">Email</td><td style="padding:4px 0;font-size:14px;">${d.email ?? '—'}</td></tr>
          </table>
        </td></tr>
        <!-- Items -->
        <tr><td style="padding:24px 32px 0;">
          <h2 style="margin:0 0 12px;font-size:15px;color:#7a4f2d;text-transform:uppercase;letter-spacing:.5px;">Items</h2>
          <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #f0ebe4;border-radius:8px;overflow:hidden;">
            <thead><tr style="background:#faf8f5;">
              <th style="padding:8px 12px;text-align:left;font-size:12px;color:#7a4f2d;">Product</th>
              <th style="padding:8px 12px;text-align:center;font-size:12px;color:#7a4f2d;">Qty</th>
              <th style="padding:8px 12px;text-align:right;font-size:12px;color:#7a4f2d;">Unit</th>
              <th style="padding:8px 12px;text-align:right;font-size:12px;color:#7a4f2d;">Total</th>
            </tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr style="background:#faf8f5;">
              <td colspan="3" style="padding:10px 12px;font-size:14px;font-weight:600;color:#2c1a0e;">Estimated Total</td>
              <td style="padding:10px 12px;font-size:16px;font-weight:700;text-align:right;color:#2c1a0e;">${fmt(d.estimatedTotal)}</td>
            </tr></tfoot>
          </table>
        </td></tr>
        ${
          d.note
            ? `<tr><td style="padding:20px 32px 0;">
          <h2 style="margin:0 0 8px;font-size:15px;color:#7a4f2d;text-transform:uppercase;letter-spacing:.5px;">Customer Note</h2>
          <p style="margin:0;font-size:14px;line-height:1.6;background:#faf8f5;padding:12px 16px;border-radius:8px;border-left:3px solid #c4a882;">${d.note}</p>
        </td></tr>`
            : ''
        }
        <!-- CTA -->
        <tr><td style="padding:28px 32px;">
          <a href="${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://bhoomiart.com'}/admin/enquiries"
             style="display:inline-block;padding:12px 28px;background:#2c1a0e;color:#f5ede2;border-radius:8px;font-size:14px;font-weight:600;text-decoration:none;">
            View in Admin Panel →
          </a>
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding:16px 32px;border-top:1px solid #f0ebe4;text-align:center;">
          <p style="margin:0;font-size:12px;color:#a08060;">Bhoomi Art · bhoomiart.com</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/**
 * Send a new-enquiry notification email to the admin.
 * Never throws — logs errors and returns false on failure.
 */
export async function sendEnquiryNotificationEmail(data: EnquiryEmailData): Promise<boolean> {
  if (!ADMIN_EMAIL) {
    console.warn('email: ADMIN_EMAIL not set, skipping enquiry notification');
    return false;
  }
  if (!process.env.RESEND_API_KEY) {
    console.warn('email: RESEND_API_KEY not set, skipping enquiry notification');
    return false;
  }

  try {
    const { error } = await getResend().emails.send({
      from: FROM,
      to: ADMIN_EMAIL,
      subject: `New Enquiry ${data.enquiryRef} — ${data.customerName ?? 'Guest'} · ${fmt(data.estimatedTotal)}`,
      html: enquiryAdminHtml(data),
    });
    if (error) {
      console.error('email: resend error', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('email: unexpected error', err);
    return false;
  }
}
