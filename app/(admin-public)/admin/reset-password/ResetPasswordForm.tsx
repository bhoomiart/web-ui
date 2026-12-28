'use client';

/**
 * ResetPasswordForm
 *
 * Supabase sends the user to /admin/reset-password with a URL fragment:
 *   #access_token=...&type=recovery
 *
 * The Supabase browser client picks up the fragment automatically when
 * onAuthStateChange fires with event "PASSWORD_RECOVERY". We detect that
 * event and then call updateUser({ password }) to set the new password.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type State = 'waiting' | 'ready' | 'pending' | 'done' | 'invalid';

export function ResetPasswordForm() {
  const router = useRouter();
  const supabase = React.useMemo(() => createClient(), []);
  const [formState, setFormState] = React.useState<State>('waiting');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Listen for the PASSWORD_RECOVERY event that Supabase emits when the
  // recovery token in the URL fragment is exchanged for a session.
  React.useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setFormState('ready');
      }
    });

    // If the user somehow lands here without a valid token, time out after 4 s.
    const timeout = setTimeout(() => {
      setFormState((prev) => (prev === 'waiting' ? 'invalid' : prev));
    }, 4000);

    return () => {
      listener.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, [supabase]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const fd = new FormData(e.currentTarget);
    const password = fd.get('password') as string;
    const confirm = fd.get('confirmPassword') as string;

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setFormState('pending');

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setErrorMsg(error.message ?? 'Failed to update password. Please try again.');
      setFormState('ready');
      return;
    }

    setFormState('done');
    // Give the user a moment to read the success message, then redirect.
    setTimeout(() => {
      router.push('/admin/login');
    }, 2000);
  }

  // ── Invalid / expired token ──────────────────────────────────────────────
  if (formState === 'invalid') {
    return (
      <div className="flex flex-col gap-[var(--spacing-5)] text-center">
        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-error-light)] mx-auto">
          <svg
            className="w-6 h-6 text-[var(--color-error)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <div>
          <p className="text-sm font-semibold text-[var(--color-earth-800)] mb-[var(--spacing-2)]">
            Link expired or invalid
          </p>
          <p className="text-sm text-[var(--color-earth-500)]">
            This reset link has expired or already been used. Please request a new one.
          </p>
        </div>
        <a
          href="/admin/forgot-password"
          className="w-full flex items-center justify-center px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:ring-offset-2"
        >
          Request a new link
        </a>
      </div>
    );
  }

  // ── Success ──────────────────────────────────────────────────────────────
  if (formState === 'done') {
    return (
      <div className="flex flex-col gap-[var(--spacing-5)] text-center">
        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-success-light)] mx-auto">
          <svg
            className="w-6 h-6 text-[var(--color-success)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <p className="text-sm font-semibold text-[var(--color-earth-800)] mb-[var(--spacing-2)]">
            Password updated
          </p>
          <p className="text-sm text-[var(--color-earth-500)]">
            Your password has been updated. Redirecting you to sign in…
          </p>
        </div>
      </div>
    );
  }

  // ── Waiting for token exchange ───────────────────────────────────────────
  if (formState === 'waiting') {
    return (
      <div className="flex justify-center py-[var(--spacing-6)]">
        <svg
          className="w-6 h-6 animate-spin text-[var(--color-brand-primary)]"
          viewBox="0 0 24 24"
          fill="none"
          aria-label="Loading"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      </div>
    );
  }

  // ── Ready / pending form ─────────────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-[var(--spacing-5)]">
      <div className="flex flex-col gap-[var(--spacing-1-5)]">
        <label htmlFor="password" className="text-sm font-semibold text-[var(--color-earth-700)]">
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Min. 8 characters"
          disabled={formState === 'pending'}
          className="w-full px-[var(--spacing-3)] py-[var(--spacing-2-5)] rounded-[var(--radius-input)] border border-[var(--color-earth-200)] text-sm text-[var(--color-earth-900)] placeholder:text-[var(--color-earth-300)] bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)] focus:border-transparent transition-shadow disabled:opacity-60"
        />
      </div>

      <div className="flex flex-col gap-[var(--spacing-1-5)]">
        <label
          htmlFor="confirmPassword"
          className="text-sm font-semibold text-[var(--color-earth-700)]"
        >
          Confirm new password
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          autoComplete="new-password"
          placeholder="••••••••"
          disabled={formState === 'pending'}
          className="w-full px-[var(--spacing-3)] py-[var(--spacing-2-5)] rounded-[var(--radius-input)] border border-[var(--color-earth-200)] text-sm text-[var(--color-earth-900)] placeholder:text-[var(--color-earth-300)] bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)] focus:border-transparent transition-shadow disabled:opacity-60"
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-[var(--spacing-3)] py-[var(--spacing-2-5)] rounded-[var(--radius-md)] bg-[var(--color-error-light)] border border-[var(--color-error)]/20"
        >
          <p className="text-sm text-[var(--color-error)]">{errorMsg}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={formState === 'pending'}
        aria-busy={formState === 'pending'}
        className="w-full flex items-center justify-center gap-[var(--spacing-2)] px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:ring-offset-2"
      >
        {formState === 'pending' ? (
          <>
            <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Updating…
          </>
        ) : (
          'Update password'
        )}
      </button>
    </form>
  );
}
