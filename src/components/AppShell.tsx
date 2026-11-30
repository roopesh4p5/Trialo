'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { ROLE_LABELS } from '@/types/api';

export function AppShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, isLoading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  if (isLoading || !user) {
    return (
      <div
        className="h-screen flex items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--app-bg)', color: 'var(--text-muted)' }}
      >
        Loading workspace...
      </div>
    );
  }

  const isCroOrAdmin = user.role === 'cro_user' || user.role === 'administrator';

  const isApplicationsNav =
    pathname === '/dashboard' ||
    pathname.startsWith('/analyses/') ||
    (pathname.startsWith('/applications/') && pathname !== '/applications/new');
  const isNewAppNav = pathname === '/applications/new';

  const navLinkClass = (active: boolean) =>
    `flex items-center justify-between px-3 py-2 rounded-md text-[13px] transition-colors border ${
      active ? 'font-semibold' : 'border-transparent hover:opacity-90'
    }`;

  const navLinkStyle = (active: boolean): React.CSSProperties =>
    active
      ? {
          backgroundColor: 'var(--rail-active-bg)',
          color: 'var(--rail-active-text)',
          borderColor: 'var(--brand-tint)',
        }
      : { color: 'var(--rail-text)' };

  return (
    <div
      className="h-screen w-full overflow-hidden flex"
      style={{ backgroundColor: 'var(--app-bg)', color: 'var(--text)' }}
    >
      {/* Fixed-Height Left Sidebar (does not scroll with main content) */}
      <aside
        className="w-60 h-screen shrink-0 border-r flex flex-col justify-between p-3 overflow-y-auto"
        style={{ backgroundColor: 'var(--rail-bg)', borderColor: 'var(--border)' }}
      >
        <div className="space-y-5">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 px-2 pb-3 border-b"
            style={{ borderColor: 'var(--border)' }}
          >
            <div
              className="h-7 w-7 rounded-md flex items-center justify-center font-mono text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              T
            </div>
            <div className="font-bold text-base tracking-tight">Trialo</div>
          </Link>

          <div>
            <div
              className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Workspace
            </div>
            <nav className="space-y-1">
              <Link
                href="/dashboard"
                className={navLinkClass(isApplicationsNav)}
                style={navLinkStyle(isApplicationsNav)}
              >
                <span>Applications</span>
              </Link>
              {isCroOrAdmin && (
                <Link
                  href="/applications/new"
                  className={navLinkClass(isNewAppNav)}
                  style={navLinkStyle(isNewAppNav)}
                >
                  <span>New Application</span>
                </Link>
              )}
            </nav>
          </div>

          <div>
            <div
              className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Account
            </div>
            <nav className="space-y-1">
              <Link
                href="/settings"
                className={navLinkClass(pathname === '/settings')}
                style={navLinkStyle(pathname === '/settings')}
              >
                <span>Profile &amp; Security</span>
              </Link>
            </nav>
          </div>
        </div>

        <div
          className="rounded-lg border p-3 text-xs space-y-1 shrink-0"
          style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <div className="font-semibold truncate">{user.full_name}</div>
          <div className="truncate" style={{ color: 'var(--text-muted)' }}>
            {user.email}
          </div>
          <div className="pt-1">
            <span
              className="inline-block rounded-full px-2 py-0.5 text-[10.5px] font-semibold border"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                borderColor: 'var(--brand-tint)',
              }}
            >
              {ROLE_LABELS[user.role]}
            </span>
          </div>
        </div>
      </aside>

      {/* Fixed Topbar + Independently Scrollable Main Content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header
          className="h-14 shrink-0 border-b px-6 flex items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h1 className="text-base font-semibold tracking-tight truncate">{title}</h1>

          <div className="flex items-center gap-3">
            {actions}
            <button
              type="button"
              onClick={() => void logout('signed_out')}
              className="rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text)',
              }}
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
