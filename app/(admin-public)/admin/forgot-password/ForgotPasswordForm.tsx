'use client';

/**
 * ForgotPasswordForm — calls POST /api/auth/forgot-password.
 * Shows a success state once the email is sent so the user knows to check
 * their inbox without revealing whether the account exists (security best practice).
 */

import * as React from 'react';
import Link from 'next/link';

type State = 'idle' | 'pending' | 'sent' | 'error';

export function ForgotPasswordForm() {
  const [state, setState] = React.useState<State>('idle');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setState('pending');

    const fd = new FormData(e.currentTarget);
    const email = fd.get('email') as string;

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json()) as { error?: string };

      if (!res.ok || json.error) {
        setErrorMsg(json.error ?? 'Something went wrong. Please try again.');
        setState('error');
        return;
      }

      setState('sent');
    } catch {
      setErrorMsg('Network error. Please check your connection and try again.');
      setState('error');
    }
  }

  if (state === 'sent') {
    return (
      <div className="flex flex-col gap-[var(--spacing-5)]">
        {/* Success illustration */}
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

        <div className="text-center">
          <p className="text-sm font-semibold text-[var(--color-earth-800)] mb-[var(--spacing-2)]">
            Check your email
          </p>
          <p className="text-sm text-[var(--color-earth-500)]">
            If that email address is registered as an admin account, you&apos;ll receive a password
            reset link shortly.
          </p>
        </div>

        <Link
          href="/admin/login"
          className="w-full flex items-center justify-center px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-button)] border border-[var(--color-earth-200)] text-sm font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:ring-offset-2"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-[var(--spacing-5)]">
      <div className="flex flex-col gap-[var(--spacing-1-5)]">
        <label htmlFor="email" className="text-sm font-semibold text-[var(--color-earth-700)]">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="admin@example.com"
          disabled={state === 'pending'}
          className="w-full px-[var(--spacing-3)] py-[var(--spacing-2-5)] rounded-[var(--radius-input)] border border-[var(--color-earth-200)] text-sm text-[var(--color-earth-900)] placeholder:text-[var(--color-earth-300)] bg-white focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)] focus:border-transparent transition-shadow disabled:opacity-60"
        />
      </div>

      {state === 'error' && errorMsg && (
        <div
          role="alert"
          className="px-[var(--spacing-3)] py-[var(--spacing-2-5)] rounded-[var(--radius-md)] bg-[var(--color-error-light)] border border-[var(--color-error)]/20"
        >
          <p className="text-sm text-[var(--color-error)]">{errorMsg}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={state === 'pending'}
        aria-busy={state === 'pending'}
        className="w-full flex items-center justify-center gap-[var(--spacing-2)] px-[var(--spacing-4)] py-[var(--spacing-3)] rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)] focus-visible:ring-offset-2"
      >
        {state === 'pending' ? (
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
            Sending…
          </>
        ) : (
          'Send reset link'
        )}
      </button>

      <Link
        href="/admin/login"
        className="text-center text-sm text-[var(--color-earth-500)] hover:text-[var(--color-earth-800)] transition-colors"
      >
        ← Back to sign in
      </Link>
    </form>
  );
}
