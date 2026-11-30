'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import {
  ApplicationStatusBadge,
  SeveritySummaryPills,
  formatUtcDateTime,
} from '@/components/ui/StatusBadges';
import { Pagination } from '@/components/ui/Pagination';
import { ApiError } from '@/lib/api';
import {
  listApplications,
  listApprovalTypes,
  listAuthorities,
} from '@/lib/trialoApi';
import type {
  ApplicationStatus,
  ApplicationSummary,
  ApprovalTypeSummary,
  AuthorityOut,
} from '@/types/api';

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [authorityId, setAuthorityId] = useState('');
  const [approvalTypeId, setApprovalTypeId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | ApplicationStatus>('active');
  const [sortBy, setSortBy] = useState<'last_activity' | 'readiness' | 'target_submission_date'>('last_activity');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [authorities, setAuthorities] = useState<AuthorityOut[]>([]);
  const [approvalTypes, setApprovalTypes] = useState<ApprovalTypeSummary[]>([]);
  const [applications, setApplications] = useState<ApplicationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const canCreate = user?.role === 'cro_user' || user?.role === 'administrator';

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!user) return;
    listAuthorities(1, 100)
      .then((res) => setAuthorities(res.items))
      .catch(() => {
        // Non-blocking filter metadata load
      });
  }, [user]);

  useEffect(() => {
    if (!authorityId) return;
    let active = true;
    listApprovalTypes(authorityId, 1, 100)
      .then((res) => {
        if (active) setApprovalTypes(res.items);
      })
      .catch(() => {
        if (active) setApprovalTypes([]);
      });
    return () => {
      active = false;
    };
  }, [authorityId]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    listApplications({
      q: debouncedQuery || undefined,
      authority_id: authorityId || undefined,
      approval_type_id: approvalTypeId || undefined,
      status: statusFilter === 'active' ? undefined : statusFilter,
      sort: sortBy,
      order: sortOrder,
      page,
      page_size: pageSize,
    })
      .then((res) => {
        if (!active) return;
        setApplications(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to load applications. Please try again.';
        toast.error(msg, 'Load Failed');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, debouncedQuery, authorityId, approvalTypeId, statusFilter, sortBy, sortOrder, page, pageSize, toast]);

  const inProgressCount = applications.filter((a) => a.status === 'in_progress').length;
  const readyCount = applications.filter((a) => a.status === 'ready').length;
  const criticalCount = applications.filter((a) => a.open_findings.critical > 0).length;

  return (
    <AppShell
      title="Applications Dashboard"
      actions={
        canCreate ? (
          <Link
            href="/applications/new"
            className="rounded-md px-3.5 py-1.5 text-xs font-semibold text-white"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            + New Application
          </Link>
        ) : undefined
      }
    >
      <div className="space-y-5">
        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            className="rounded-lg border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Total Matching Applications
            </div>
            <div className="text-2xl font-bold font-mono mt-1">{total}</div>
          </div>
          <div
            className="rounded-lg border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              In Progress (This Page)
            </div>
            <div className="text-2xl font-bold font-mono mt-1" style={{ color: 'var(--min-text)' }}>
              {inProgressCount}
            </div>
          </div>
          <div
            className="rounded-lg border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Ready (100%)
            </div>
            <div className="text-2xl font-bold font-mono mt-1" style={{ color: 'var(--ok-text)' }}>
              {readyCount}
            </div>
          </div>
          <div
            className="rounded-lg border p-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Apps w/ Critical Findings
            </div>
            <div className="text-2xl font-bold font-mono mt-1" style={{ color: 'var(--crit-text)' }}>
              {criticalCount}
            </div>
          </div>
        </div>

        {/* Search, Filter & Sort Toolbar */}
        <div
          className="rounded-lg border p-3.5 flex flex-wrap items-center gap-2.5"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search application, product, or protocol #..."
            aria-label="Search applications"
            className="rounded-md border px-3 py-1.5 text-xs min-w-[230px] flex-1 outline-none"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          />

          <select
            value={authorityId}
            onChange={(e) => {
              const nextAuth = e.target.value;
              setAuthorityId(nextAuth);
              if (!nextAuth) setApprovalTypes([]);
              setApprovalTypeId('');
              setLoading(true);
              setPage(1);
            }}
            aria-label="Filter by authority"
            className="rounded-md border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          >
            <option value="">All Authorities</option>
            {authorities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.short_code} — {a.country}
              </option>
            ))}
          </select>

          <select
            value={approvalTypeId}
            disabled={!authorityId || approvalTypes.length === 0}
            onChange={(e) => {
              setApprovalTypeId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by approval type"
            className="rounded-md border px-2.5 py-1.5 text-xs disabled:opacity-50"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          >
            <option value="">All Approval Types</option>
            {approvalTypes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'active' | ApplicationStatus);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="rounded-md border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          >
            <option value="active">Active (In progress &amp; Ready)</option>
            <option value="in_progress">In progress only</option>
            <option value="ready">Ready only</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as 'last_activity' | 'readiness' | 'target_submission_date');
              setPage(1);
            }}
            aria-label="Sort by"
            className="rounded-md border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          >
            <option value="last_activity">Sort: Last activity</option>
            <option value="readiness">Sort: Readiness %</option>
            <option value="target_submission_date">Sort: Target submission</option>
          </select>

          <button
            type="button"
            onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
            className="rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text)',
            }}
          >
            {sortOrder === 'desc' ? 'Desc' : 'Asc'}
          </button>
        </div>

        {/* Applications Table or Empty State */}
        {loading ? (
          <div
            className="rounded-lg border p-12 text-center text-sm"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            Loading applications...
          </div>
        ) : applications.length === 0 ? (
          <div
            className="rounded-lg border p-12 text-center space-y-3"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-base font-bold">No applications found</h2>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-2)' }}>
              {debouncedQuery || authorityId || statusFilter !== 'active'
                ? 'No applications match your current search or filter criteria. Try clearing filters.'
                : 'Start by selecting a regulatory authority and approval type to generate your first document checklist.'}
            </p>
            {canCreate && !debouncedQuery && !authorityId && statusFilter === 'active' && (
              <div className="pt-2">
                <Link
                  href="/applications/new"
                  className="inline-block rounded-md px-4 py-2 text-xs font-semibold text-white"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Create Your First Application
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div
            className="rounded-lg border overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-2)',
                    }}
                  >
                    <th className="py-3 px-4 font-semibold">Application</th>
                    <th className="py-3 px-4 font-semibold">Authority &amp; Type</th>
                    <th className="py-3 px-4 font-semibold">Product</th>
                    <th className="py-3 px-4 font-semibold">Readiness</th>
                    <th className="py-3 px-4 font-semibold">Open Findings</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Last Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {applications.map((app) => (
                    <tr
                      key={app.id}
                      onClick={() => router.push(`/applications/${app.id}`)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[13px]">{app.name}</div>
                        {app.protocol_number && (
                          <div className="font-mono text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            Protocol: {app.protocol_number}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium">{app.authority.short_code}</div>
                        <div style={{ color: 'var(--text-muted)' }}>
                          {app.approval_type.name} ({app.approval_type.code})
                        </div>
                      </td>
                      <td className="py-3 px-4">{app.product_name || '—'}</td>
                      <td className="py-3 px-4 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div
                            className="flex-1 h-2 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--surface-2)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${app.readiness}%`,
                                backgroundColor:
                                  app.readiness === 100
                                    ? 'var(--ok)'
                                    : 'var(--brand-primary)',
                              }}
                            />
                          </div>
                          <span className="font-mono font-semibold w-9 text-right">
                            {app.readiness}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <SeveritySummaryPills counts={app.open_findings} />
                      </td>
                      <td className="py-3 px-4">
                        <ApplicationStatusBadge status={app.status} />
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {formatUtcDateTime(app.last_activity_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="applications"
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
