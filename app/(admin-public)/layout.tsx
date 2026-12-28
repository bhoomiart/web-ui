/**
 * Public admin auth layout — no sidebar, no topbar.
 *
 * Pages that live here (login, forgot-password, reset-password)
 * are served at /admin/login, /admin/forgot-password, and
 * /admin/reset-password because the route group name "(admin-public)"
 * is ignored by Next.js when building URLs.
 *
 * This layout intentionally renders nothing but the page itself so
 * the AdminShell (from the sibling (admin) route group) is never mounted.
 */

import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminPublicLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
