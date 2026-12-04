/**
 * lib/push.ts
 *
 * Web Push notification sender for admin desktop alerts.
 *
 * Required env vars:
 *   VAPID_PUBLIC_KEY   — from npx web-push generate-vapid-keys
 *   VAPID_PRIVATE_KEY  — from npx web-push generate-vapid-keys
 *   VAPID_SUBJECT      — mailto: or https: contact, e.g. "mailto:admin@bhoomiart.com"
 *
 * RULE: server-only. Never import from a 'use client' file.
 */

import * as webpush from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';

function configured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT
  );
}

if (configured()) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT!,
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/**
 * Send a push notification to every admin push subscription on file.
 * Stale/expired subscriptions are automatically removed.
 * Never throws — logs errors silently.
 */
export async function sendAdminPush(payload: PushPayload): Promise<void> {
  if (!configured()) {
    console.warn('push: VAPID keys not set, skipping desktop notification');
    return;
  }

  const admin = createAdminClient();
  const { data: subs, error } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth_key');

  if (error || !subs?.length) return;

  const json = JSON.stringify(payload);

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth_key },
          },
          json
        );
      } catch (err: unknown) {
        // 410 Gone = subscription expired; remove it
        const statusCode = (err as { statusCode?: number }).statusCode;
        if (statusCode === 410 || statusCode === 404) {
          await admin.from('push_subscriptions').delete().eq('id', sub.id);
        } else {
          console.error('push: sendNotification failed', statusCode);
        }
      }
    })
  );
}
