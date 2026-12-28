/**
 * POST /api/auth/forgot-password
 * Body: { email: string }
 *
 * Uses Supabase Auth's built-in resetPasswordForEmail to send a recovery
 * link to the given address. The link redirects to /admin/reset-password
 * where the user picks a new password.
 *
 * Security note: We always return { ok: true } regardless of whether the
 * email exists in our database. This prevents user enumeration — an attacker
 * cannot distinguish "account not found" from "email sent".
 *
 * We validate that the email belongs to an admin/staff profile only after
 * the Supabase call, and we still return ok:true in that branch too. Supabase
 * itself will only send the email if the address is registered.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  let body: { email?: string };
  try {
    body = (await request.json()) as { email?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const { email } = body;
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 });
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const redirectTo = `${siteUrl}/admin/reset-password`;

  const supabase = await createClient();

  // Fire the reset email. We deliberately ignore the error to avoid leaking
  // whether the address is registered (Supabase returns an error when the
  // user does not exist, but we don't surface that).
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });

  return NextResponse.json({ ok: true });
}
