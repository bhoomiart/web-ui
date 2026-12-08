'use client';

/**
 * CreateCustomerForm
 *
 * Form for admin/staff to create a new customer account.
 * POSTs to /api/admin/customers, then redirects to the new customer's detail page.
 */

import React from 'react';
import { useRouter } from 'next/navigation';

const inputCls =
  'w-full px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-earth-200)] bg-white text-sm text-[var(--color-earth-800)] focus:outline-none focus:border-[var(--color-brand-primary)] focus:ring-1 focus:ring-[var(--color-brand-primary)]/20';
const inputErrCls =
  'w-full px-3 py-2 rounded-[var(--radius-md)] border border-[var(--color-error)] bg-white text-sm text-[var(--color-earth-800)] focus:outline-none focus:border-[var(--color-error)] focus:ring-1 focus:ring-[var(--color-error)]/20';
const labelCls =
  'block text-xs font-semibold text-[var(--color-earth-600)] uppercase tracking-wide mb-1';

type FieldErrors = Partial<
  Record<'email' | 'full_name' | 'whatsapp_number' | 'password' | '_', string>
>;

export function CreateCustomerForm() {
  const router = useRouter();

  const [email, setEmail] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [whatsapp, setWhatsapp] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);

  const [submitting, setSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch('/api/admin/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          full_name: fullName || undefined,
          whatsapp_number: whatsapp || undefined,
          password: password || undefined,
        }),
      });

      const data = (await res.json()) as {
        customerId?: string;
        error?: string;
        field?: string;
      };

      if (!res.ok) {
        const field = (data.field as keyof FieldErrors) ?? '_';
        setFieldErrors({ [field]: data.error ?? 'Something went wrong.' });
        return;
      }

      router.push(`/admin/customers/${data.customerId}`);
    } catch {
      setFieldErrors({ _: 'Network error. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  }

  const err = (f: keyof FieldErrors) => fieldErrors[f];

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-white rounded-[var(--radius-lg)] shadow-[var(--shadow-card)] p-6 flex flex-col gap-5"
    >
      {/* Email */}
      <div>
        <label htmlFor="email" className={labelCls}>
          Email <span className="text-[var(--color-error)]">*</span>
        </label>
        <input
          id="email"
          type="email"
          autoComplete="off"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="customer@example.com"
          className={err('email') ? inputErrCls : inputCls}
        />
        {err('email') && <p className="mt-1 text-xs text-[var(--color-error)]">{err('email')}</p>}
      </div>

      {/* Full name */}
      <div>
        <label htmlFor="full_name" className={labelCls}>
          Full Name
        </label>
        <input
          id="full_name"
          type="text"
          autoComplete="off"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Jaya Paul"
          className={err('full_name') ? inputErrCls : inputCls}
        />
        {err('full_name') && (
          <p className="mt-1 text-xs text-[var(--color-error)]">{err('full_name')}</p>
        )}
      </div>

      {/* WhatsApp */}
      <div>
        <label htmlFor="whatsapp" className={labelCls}>
          WhatsApp Number
        </label>
        <input
          id="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="+91 98765 43210"
          className={err('whatsapp_number') ? inputErrCls : inputCls}
        />
        {err('whatsapp_number') && (
          <p className="mt-1 text-xs text-[var(--color-error)]">{err('whatsapp_number')}</p>
        )}
      </div>

      {/* Password */}
      <div>
        <label htmlFor="password" className={labelCls}>
          Password{' '}
          <span className="text-[var(--color-earth-400)] font-normal normal-case tracking-normal">
            (leave blank to auto-generate — customer can reset via email)
          </span>
        </label>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 8 characters"
            className={`${err('password') ? inputErrCls : inputCls} pr-10`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-earth-400)] hover:text-[var(--color-earth-700)]"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                />
              </svg>
            ) : (
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                />
              </svg>
            )}
          </button>
        </div>
        {err('password') && (
          <p className="mt-1 text-xs text-[var(--color-error)]">{err('password')}</p>
        )}
        {!err('password') && (
          <p className="mt-1 text-xs text-[var(--color-earth-400)]">
            The customer can sign in and reset their password via &ldquo;Forgot password&rdquo; on
            the login page.
          </p>
        )}
      </div>

      {/* Form-level error */}
      {err('_') && (
        <div className="bg-[var(--color-error)]/10 text-[var(--color-error)] text-sm rounded-[var(--radius-md)] px-4 py-3">
          {err('_')}
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-1">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-5 py-2 rounded-[var(--radius-button)] border border-[var(--color-earth-200)] text-sm font-semibold text-[var(--color-earth-700)] hover:bg-[var(--color-earth-50)] transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-2 px-6 py-2 rounded-[var(--radius-button)] bg-[var(--color-brand-primary)] text-white text-sm font-semibold hover:bg-[var(--color-earth-700)] transition-colors disabled:opacity-50"
        >
          {submitting ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              Creating…
            </>
          ) : (
            <>
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                />
              </svg>
              Create Customer
            </>
          )}
        </button>
      </div>
    </form>
  );
}
