'use client';

import React from 'react';
import { ShieldCheckIcon } from '@/components/ui/Icons';

interface AuthSplitLayoutProps {
  children: React.ReactNode;
  sidebarTitle: string;
  sidebarDescription: string;
  policyCardTitle: string;
  policyItems: string[];
}

export function AuthSplitLayout({
  children,
  sidebarTitle,
  sidebarDescription,
  policyCardTitle,
  policyItems,
}: AuthSplitLayoutProps) {
  return (
    <div
      className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12"
      style={{ backgroundColor: 'var(--app-bg)', color: 'var(--text)' }}
    >
      {/* Left Brand Panel */}
      <aside
        className="lg:col-span-5 flex flex-col justify-between p-8 lg:p-12 text-white"
        style={{
          background: 'linear-gradient(155deg, #0F766E 0%, #115E59 60%, #0D3B3E 100%)',
        }}
      >
        <div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-white text-[#0F766E] flex items-center justify-center font-mono font-bold text-base shadow-sm">
              T
            </div>
            <div>
              <div className="text-lg font-bold tracking-tight leading-none">Trialo</div>
              <div className="text-[11px] text-teal-100/90 mt-0.5">
                Regulatory Document Gap Analysis
              </div>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight leading-snug">
              {sidebarTitle}
            </h1>
            <p className="mt-3 text-sm text-teal-50/90 leading-relaxed">
              {sidebarDescription}
            </p>
          </div>
        </div>

        <div
          className="mt-10 rounded-xl p-4 border text-xs leading-relaxed"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            borderColor: 'rgba(255, 255, 255, 0.22)',
          }}
        >
          <div className="flex items-center gap-2 font-semibold text-white mb-2">
            <ShieldCheckIcon className="w-4 h-4 text-teal-200" />
            <span>{policyCardTitle}</span>
          </div>
          <ul className="space-y-1 text-teal-50/90">
            {policyItems.map((item) => (
              <li key={item}>- {item}</li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Right Form Panel */}
      <main
        className="lg:col-span-7 flex flex-col justify-between p-6 sm:p-10 lg:p-14"
        style={{ backgroundColor: 'var(--surface)' }}
      >
        <div className="w-full max-w-md mx-auto my-auto py-8">{children}</div>

        <footer
          className="text-xs flex flex-wrap items-center justify-between gap-2 pt-6 border-t"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
        >
          <span>Trialo v1 — Decision-support tool (advisory AI findings)</span>
          <span>Single-CRO Deployment</span>
        </footer>
      </main>
    </div>
  );
}
