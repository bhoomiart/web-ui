'use client';

/**
 * PushNotificationSetup
 *
 * Mounts in the admin layout. On first render it registers the service worker
 * and requests push permission, then posts the subscription to
 * POST /api/admin/push-subscription.
 *
 * Shows a subtle button if permission has been denied so the admin knows
 * they can enable it in browser settings.
 */

import React from 'react';

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

type Status = 'idle' | 'subscribed' | 'denied' | 'unsupported';

export function PushNotificationSetup() {
  const [status, setStatus] = React.useState<Status>('idle');

  const subscribe = React.useCallback(async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setStatus('denied');
        return;
      }

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY).buffer as ArrayBuffer,
      });

      const json = sub.toJSON();
      await fetch('/api/admin/push-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: sub.endpoint,
          keys: json.keys,
        }),
      });

      setStatus('subscribed');
    } catch (err) {
      console.warn('push: subscription failed', err);
    }
  }, []);

  React.useEffect(() => {
    if (!VAPID_PUBLIC_KEY) return;

    // Run all checks inside an async callback so no setState is called
    // synchronously in the effect body — the check runs after the microtask queue.
    const run = async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        setStatus('unsupported');
        return;
      }
      if (Notification.permission === 'denied') {
        setStatus('denied');
        return;
      }
      if (Notification.permission === 'granted') {
        await subscribe();
        return;
      }
      // Auto-prompt once after a short delay so it doesn't interrupt page load
      await new Promise<void>((resolve) => setTimeout(resolve, 3000));
      await subscribe();
    };

    void run();
  }, [subscribe]);

  if (status === 'denied') {
    return (
      <div
        title="Desktop notifications are blocked. Enable them in your browser settings."
        className="inline-flex items-center gap-1 text-xs text-[var(--color-earth-400)] cursor-help"
      >
        <svg
          className="w-3.5 h-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        Notifications blocked
      </div>
    );
  }

  if (
    status === 'idle' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'default' &&
    VAPID_PUBLIC_KEY
  ) {
    return (
      <button
        type="button"
        onClick={() => void subscribe()}
        className="inline-flex items-center gap-1 text-xs text-[var(--color-earth-500)] hover:text-[var(--color-earth-800)] transition-colors"
        title="Enable desktop notifications for new enquiries"
      >
        <svg
          className="w-3.5 h-3.5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        Enable notifications
      </button>
    );
  }

  return null;
}
