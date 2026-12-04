/**
 * POST /api/admin/push-subscription  — save a new Web Push subscription
 * DELETE /api/admin/push-subscription — remove it on sign-out / permission revoke
 *
 * Admin-only. The subscription is scoped to the authenticated admin's user_id.
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerApi } from '@/lib/auth/customer';
import { createAdminClient } from '@/lib/supabase/admin';

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: NextRequest) {
  const actor = await requireCustomerApi();
  if (actor instanceof NextResponse) return actor;

  let body: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  const { endpoint, keys } = body;
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return fail(400, 'endpoint, keys.p256dh, and keys.auth are required.');
  }

  const admin = createAdminClient();

  // Upsert by endpoint so re-subscribing the same browser is idempotent.
  const { error } = await admin.from('push_subscriptions').upsert(
    {
      user_id: actor.id,
      endpoint,
      p256dh: keys.p256dh,
      auth_key: keys.auth,
    },
    { onConflict: 'endpoint' }
  );

  if (error) {
    console.error('push-subscription: upsert failed', error.message);
    return fail(500, 'Could not save subscription.');
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const actor = await requireCustomerApi();
  if (actor instanceof NextResponse) return actor;

  let body: { endpoint?: string };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  if (!body.endpoint) return fail(400, 'endpoint is required.');

  const admin = createAdminClient();
  await admin
    .from('push_subscriptions')
    .delete()
    .eq('user_id', actor.id)
    .eq('endpoint', body.endpoint);

  return NextResponse.json({ ok: true });
}
