import Image from 'next/image';
import type { Metadata } from 'next';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export const metadata: Metadata = {
  title: 'Forgot Password · Bhoomi Art Admin',
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--color-earth-50)] px-[var(--spacing-4)]">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-[var(--spacing-8)]">
          <Image
            src="/logo-icon.png"
            alt="Bhoomi Art"
            width={48}
            height={48}
            className="w-12 h-12 object-contain mb-[var(--spacing-3)]"
            priority
          />
          <h1
            className="text-xl font-bold text-[var(--color-earth-900)]"
            style={{ fontFamily: 'var(--font-playfair)' }}
          >
            Bhoomi Art
          </h1>
          <p className="text-sm text-[var(--color-earth-500)] mt-1">Admin Dashboard</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-[var(--radius-xl)] shadow-[var(--shadow-card)] p-[var(--spacing-8)]">
          <h2 className="heading-5 mb-[var(--spacing-2)]">Reset your password</h2>
          <p className="text-sm text-[var(--color-earth-500)] mb-[var(--spacing-6)]">
            Enter your admin email address and we&apos;ll send you a link to reset your password.
          </p>
          <ForgotPasswordForm />
        </div>

        <p className="text-center text-xs text-[var(--color-earth-400)] mt-[var(--spacing-6)]">
          Rooted in Earth · Shaped by Hand · Born with Love
        </p>
      </div>
    </div>
  );
}
