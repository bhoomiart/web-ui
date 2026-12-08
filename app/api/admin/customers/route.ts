/**
 * POST /api/admin/customers
 *
 * Staff/admin only. Creates a new customer account.
 *
 * Body: {
 *   email:            string  (required)
 *   full_name?:       string
 *   whatsapp_number?: string
 *   password?:        string  (min 8 chars — if omitted a random one is generated;
 *                             the customer can reset via "Forgot password")
 * }
 *
 * Returns: 201 { customerId }
 *
 * Uses supabase.auth.admin.createUser so the account is created without
 * sending a confirmation email (email_confirm: true marks it confirmed immediately).
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireStaffApi } from '@/lib/api/auth';
import { createAdminClient } from '@/lib/supabase/admin';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{10,15}$/;

function randomPassword(): string {
  // 16-char alphanumeric — customer will reset via email anyway
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
}

function fail(status: number, error: string, field?: string) {
  return NextResponse.json({ error, ...(field ? { field } : {}) }, { status });
}

export async function POST(request: NextRequest) {
  const auth = await requireStaffApi(request);
  if (auth instanceof NextResponse) return auth;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim().slice(0, 120) : '';
  const whatsapp =
    typeof body.whatsapp_number === 'string'
      ? body.whatsapp_number.trim().replace(/\s/g, '').slice(0, 20)
      : '';
  const password =
    typeof body.password === 'string' && body.password.trim().length >= 8
      ? body.password.trim()
      : randomPassword();

  if (!email) return fail(400, 'Email is required.', 'email');
  if (!EMAIL_RE.test(email)) return fail(400, 'Enter a valid email address.', 'email');
  if (whatsapp && !PHONE_RE.test(whatsapp))
    return fail(400, 'Enter a valid WhatsApp number (10–15 digits).', 'whatsapp_number');

  const admin = createAdminClient();

  // Check for duplicate email in profiles (auth.admin.createUser already checks auth.users,
  // but catching it here gives a friendlier message)
  const { data: existing } = await admin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existing) {
    return fail(409, 'A customer with this email already exists.', 'email');
  }

  // Create the auth user — email_confirm: true so the account is active immediately
  const { data: authData, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName || null,
    },
  });

  if (authError || !authData.user) {
    // Supabase returns "User already registered" for duplicate emails
    if (authError?.message?.toLowerCase().includes('already')) {
      return fail(409, 'A customer with this email already exists.', 'email');
    }
    console.error('createUser failed:', authError);
    return fail(500, 'Could not create customer account. Please try again.');
  }

  const userId = authData.user.id;

  // Upsert the profile row (the DB trigger creates it, but may race — upsert is safe)
  const { error: profileError } = await admin.from('profiles').upsert(
    {
      id: userId,
      email,
      full_name: fullName || null,
      whatsapp_number: whatsapp || null,
      role: 'customer',
    },
    { onConflict: 'id' }
  );

  if (profileError) {
    // Auth user was created — still return success so the caller can redirect.
    // The profile will be populated on first login via the DB trigger.
    console.error('profile upsert failed:', profileError);
  }

  return NextResponse.json({ customerId: userId }, { status: 201 });
}
