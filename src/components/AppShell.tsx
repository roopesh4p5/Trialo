'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';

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

  const initials = user.full_name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || user.email[0]?.toUpperCase() || 'U';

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
          className="rounded-xl border p-3.5 text-xs space-y-3 shrink-0 shadow-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="h-9 w-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-primary)',
                borderColor: 'var(--brand-tint)',
              }}
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-[13px] truncate" style={{ color: 'var(--text)' }}>
                {user.full_name}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {user.email}
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => void logout('signed_out')}
              className="w-full flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-slate-50"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-2)',
              }}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Sign out</span>
            </button>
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

          {actions && <div className="flex items-center gap-3">{actions}</div>}
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
