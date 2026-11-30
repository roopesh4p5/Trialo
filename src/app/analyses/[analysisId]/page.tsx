'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import {
  AnalysisStatusBadge,
  FindingGroupBadge,
  FindingStatusBadge,
  RuleOutcomeBadge,
  SeverityBadge,
  SeveritySummaryPills,
  formatUtcDateTime,
} from '@/components/ui/StatusBadges';
import { Pagination } from '@/components/ui/Pagination';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon } from '@/components/ui/Icons';
import { ApiError } from '@/lib/api';
import {
  fetchDocumentFileBlob,
  getAnalysis,
  listAnalysisFindings,
  startDocumentAnalysis,
} from '@/lib/trialoApi';
import type {
  AnalysisOut,
  FindingGroup,
  FindingOut,
  FindingStatus,
  Severity,
} from '@/types/api';

const RULES_PAGE_SIZE = 10;

export default function AnalysisResultsPage() {
  const params = useParams<{ analysisId: string }>();
  const analysisId = params.analysisId;
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();

  const [analysis, setAnalysis] = useState<AnalysisOut | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Findings filters
  const [groupFilter, setGroupFilter] = useState<'all' | FindingGroup>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FindingStatus>('all');
  const [sortBy, setSortBy] = useState<'severity' | 'page'>('severity');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [findings, setFindings] = useState<FindingOut[]>([]);
  const [totalFindings, setTotalFindings] = useState(0);
  const [fetchedFindingsKey, setFetchedFindingsKey] = useState<string | null>(null);

  // Split-view PDF state
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [activePdfPage, setActivePdfPage] = useState<number | null>(null);

  const [restarting, setRestarting] = useState(false);
  const [showAllRules, setShowAllRules] = useState(false);
  const [rulesPage, setRulesPage] = useState(1);

  const canRunAnalysis = user?.role === 'cro_user' || user?.role === 'administrator';

  // Initial load of analysis metadata
  useEffect(() => {
    if (!user || !analysisId) return;
    let active = true;
    getAnalysis(analysisId)
      .then((data) => {
        if (!active) return;
        setAnalysis(data);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof ApiError ? err.message : 'Unable to load gap analysis.';
        setLoadError(msg);
        toast.error(msg, 'Analysis Error');
      })
      .finally(() => {
        if (active) setLoadingAnalysis(false);
      });

    return () => {
      active = false;
    };
  }, [user, analysisId, toast]);

  // Poll while analysis is queued or running
  const isPending =
    analysis?.status === 'queued' || analysis?.status === 'running';
  useEffect(() => {
    if (!user || !analysisId || !isPending) return;
    let active = true;
    const interval = setInterval(() => {
      getAnalysis(analysisId)
        .then((next) => {
          if (!active) return;
          setAnalysis(next);
          if (next.status === 'completed') {
            toast.success('Gap analysis finished.', 'Analysis Complete');
          } else if (next.status === 'failed') {
            toast.error(
              next.error_message || 'Gap analysis failed.',
              'Analysis Failed'
            );
          }
        })
        .catch(() => {
          // Keep polling on transient failures
        });
    }, 3000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [user, analysisId, isPending, toast]);

  // Load findings when analysis is completed and filters/sort/page change
  const analysisStatus = analysis?.status;
  const currentFindingsKey = `${analysisId}:${groupFilter}:${severityFilter}:${statusFilter}:${sortBy}:${page}:${pageSize}`;
  const isFindingsLoading =
    analysisStatus === 'completed' && fetchedFindingsKey !== currentFindingsKey;

  useEffect(() => {
    if (!user || !analysisId || analysisStatus !== 'completed') return;
    let active = true;
    listAnalysisFindings(analysisId, {
      group: groupFilter === 'all' ? undefined : groupFilter,
      severity: severityFilter === 'all' ? undefined : severityFilter,
      status: statusFilter === 'all' ? undefined : statusFilter,
      sort: sortBy,
      page,
      page_size: pageSize,
    })
      .then((res) => {
        if (!active) return;
        setFindings(res.items);
        setTotalFindings(res.total);
        setFetchedFindingsKey(currentFindingsKey);
      })
      .catch((err) => {
        if (!active) return;
        setFetchedFindingsKey(currentFindingsKey);
        const msg =
          err instanceof ApiError ? err.message : 'Unable to load findings.';
        toast.error(msg, 'Findings Error');
      });

    return () => {
      active = false;
    };
  }, [
    user,
    analysisId,
    analysisStatus,
    currentFindingsKey,
    groupFilter,
    severityFilter,
    statusFilter,
    sortBy,
    page,
    pageSize,
    toast,
  ]);

  // Load authenticated PDF stream once document_version_id is known
  const docVersionId = analysis?.document_version_id;
  const isPdfLoading = Boolean(docVersionId) && !pdfBlobUrl && !pdfError;

  useEffect(() => {
    if (!user || !docVersionId) return;
    let active = true;
    let createdUrl: string | null = null;
    fetchDocumentFileBlob(docVersionId)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(createdUrl);
        setPdfError(false);
      })
      .catch(() => {
        if (active) setPdfError(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [user, docVersionId]);

  async function handleRerunOrRetry() {
    if (!analysis) return;
    setRestarting(true);
    try {
      const next = await startDocumentAnalysis(analysis.document_version_id);
      toast.info('New gap analysis queued.', 'Analysis Started');
      router.push(`/analyses/${next.id}`);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to start a new analysis run.';
      toast.error(msg, 'Analysis Could Not Start');
    } finally {
      setRestarting(false);
    }
  }

  function handleJumpToPage(findingId: string, pageNumber: number) {
    setActiveFindingId(findingId);
    setActivePdfPage(pageNumber);
  }

  if (loadingAnalysis && !analysis) {
    return (
      <AppShell title="Gap Analysis Results">
        <div
          className="rounded-lg border p-12 text-center text-sm"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
        >
          Loading gap analysis...
        </div>
      </AppShell>
    );
  }

  if (loadError || !analysis) {
    return (
      <AppShell title="Gap Analysis Results">
        <div
          className="rounded-lg border p-8 max-w-lg space-y-3"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-bold">Analysis Unavailable</h2>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>
            {loadError || 'This analysis could not be found.'}
          </p>
          <Link
            href="/dashboard"
            className="inline-block text-xs font-semibold hover:underline"
            style={{ color: 'var(--brand-primary)' }}
          >
            Back to Applications
          </Link>
        </div>
      </AppShell>
    );
  }

  const unassessedRules = analysis.rule_assessments.filter(
    (r) => r.outcome === 'could_not_assess'
  );
  const rulesTotalPages = Math.max(1, Math.ceil(analysis.rule_assessments.length / RULES_PAGE_SIZE));
  const safeRulesPage = Math.min(rulesPage, rulesTotalPages);
  const pagedRules = analysis.rule_assessments.slice(
    (safeRulesPage - 1) * RULES_PAGE_SIZE,
    safeRulesPage * RULES_PAGE_SIZE
  );
  const hasActiveFilters =
    groupFilter !== 'all' || severityFilter !== 'all' || statusFilter !== 'all';
  const iframeSrc = pdfBlobUrl
    ? activePdfPage
      ? `${pdfBlobUrl}#page=${activePdfPage}`
      : pdfBlobUrl
    : null;

  return (
    <AppShell
      title={`${analysis.expected_document_type} — Gap Analysis`}
      actions={
        <div className="flex items-center gap-2">
          <Link
            href={`/applications/${analysis.application_id}`}
            className="rounded-md border px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            Back to Workspace
          </Link>
          {canRunAnalysis && !isPending && (
            <button
              type="button"
              disabled={restarting}
              onClick={() => void handleRerunOrRetry()}
              className="rounded-md px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {restarting
                ? 'Starting...'
                : analysis.status === 'failed'
                ? 'Retry Analysis'
                : 'Re-run Analysis'}
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Mandatory AI Advisory Banner (FR-CRO-06 / 3.2.6) */}
        <div
          className="rounded-lg border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--ai-bg)',
            borderColor: 'var(--ai-bd)',
            color: 'var(--ai-text)',
          }}
        >
          <div className="flex items-center gap-2">
            <InfoIcon className="w-4 h-4 shrink-0" />
            <span>
              <strong>AI-Generated &amp; Advisory:</strong> Findings are generated by{' '}
              <code className="font-mono">{analysis.model_id}</code> (prompt{' '}
              <code className="font-mono">{analysis.prompt_version}</code>) and are advisory only. A human Reviewer makes the final readiness decision.
            </span>
          </div>
          <span
            className="rounded-full border px-2 py-0.5 text-[10.5px] font-semibold"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--ai-bd)',
              color: 'var(--ai-text)',
            }}
          >
            source: ai
          </span>
        </div>

        {/* Wrong-Document Warning Banner (FR-CRO-06) */}
        {analysis.status === 'completed' && analysis.wrong_document_warning && (
          <div
            role="alert"
            className="rounded-lg border px-4 py-3 text-xs flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--maj-bg)',
              borderColor: 'var(--maj-bd)',
              color: 'var(--maj-text)',
            }}
          >
            <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Possible Wrong Document Warning:</strong> Detected document type{' '}
              <em>{analysis.detected_document_type || 'Unknown'}</em>
              {analysis.document_type_confidence !== null && (
                <>
                  {' '}
                  (confidence{' '}
                  <strong>{Math.round(analysis.document_type_confidence * 100)}%</strong>, threshold{' '}
                  {Math.round(analysis.confidence_threshold * 100)}%)
                </>
              )}{' '}
              may not match the expected document <strong>{analysis.expected_document_type}</strong>.
            </div>
          </div>
        )}

        {/* Analysis Summary Strip */}
        <section
          className="rounded-lg border p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Analysis Status</div>
            <div className="mt-1">
              <AnalysisStatusBadge status={analysis.status} />
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Expected Type</div>
            <div className="font-semibold mt-1">{analysis.expected_document_type}</div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Detected Type</div>
            <div className="font-semibold mt-1">
              {analysis.detected_document_type || 'Pending'}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Confidence</div>
            <div className="font-mono font-semibold mt-1">
              {analysis.document_type_confidence !== null
                ? `${Math.round(analysis.document_type_confidence * 100)}%`
                : '—'}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Findings Summary</div>
            <div className="mt-1">
              <SeveritySummaryPills counts={analysis.findings_by_severity} />
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)' }}>Document Version &amp; Time</div>
            <div className="font-mono text-[11px] mt-1">
              v{analysis.version_number} •{' '}
              {formatUtcDateTime(analysis.finished_at || analysis.requested_at)}
            </div>
          </div>
        </section>

        {/* Queued / Running State */}
        {isPending && (
          <div
            className="rounded-lg border p-6 text-xs space-y-2"
            style={{
              backgroundColor: 'var(--maj-bg)',
              borderColor: 'var(--maj-bd)',
              color: 'var(--maj-text)',
            }}
          >
            <div className="text-sm font-bold">
              {analysis.status === 'queued'
                ? 'Analysis queued...'
                : 'AI gap analysis in progress...'}
            </div>
            <p>
              This page checks automatically every 3 seconds and will display findings as soon as the run finishes. You may also return to the application workspace while it runs.
            </p>
          </div>
        )}

        {/* Failed State */}
        {analysis.status === 'failed' && (
          <div
            role="alert"
            className="rounded-lg border p-6 text-xs space-y-3"
            style={{
              backgroundColor: 'var(--crit-bg)',
              borderColor: 'var(--crit-bd)',
              color: 'var(--crit-text)',
            }}
          >
            <div className="text-sm font-bold">Gap analysis failed</div>
            <p>
              {analysis.error_message ||
                'The AI service could not complete this analysis. Please retry.'}
            </p>
            {analysis.error_code && (
              <div className="font-mono text-[11px]">Error code: {analysis.error_code}</div>
            )}
          </div>
        )}

        {/* Side-by-Side Findings & PDF Split View */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Pane: Findings & Rule Assessments */}
          <div className="lg:col-span-7 space-y-4">
            {analysis.status === 'completed' && (
              <>
                {/* Unified Filter & Findings Card */}
                <section
                  className="rounded-lg border overflow-hidden"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <div
                    className="px-4 py-3 border-b flex flex-wrap items-center gap-2"
                    style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { key: 'all', label: 'All' },
                          { key: 'missing_part', label: 'Missing parts' },
                          { key: 'issue', label: 'Issues' },
                        ] as const
                      ).map((tab) => {
                        const active = groupFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => {
                              setGroupFilter(tab.key);
                              setPage(1);
                            }}
                            className="rounded px-2.5 py-1 text-xs font-semibold cursor-pointer border"
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--brand-primary)',
                                    borderColor: 'var(--brand-primary)',
                                    color: '#FFFFFF',
                                  }
                                : {
                                    backgroundColor: 'var(--surface)',
                                    borderColor: 'var(--border-strong)',
                                    color: 'var(--text)',
                                  }
                            }
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    <select
                      value={severityFilter}
                      onChange={(e) => {
                        setSeverityFilter(e.target.value as 'all' | Severity);
                        setPage(1);
                      }}
                      aria-label="Filter by severity"
                      className="rounded border pl-2.5 pr-8 py-1 text-xs"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      <option value="all">All Severities</option>
                      <option value="critical">Critical</option>
                      <option value="major">Major</option>
                      <option value="minor">Minor</option>
                    </select>

                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value as 'all' | FindingStatus);
                        setPage(1);
                      }}
                      aria-label="Filter by finding status"
                      className="rounded border pl-2.5 pr-8 py-1 text-xs"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      <option value="all">All Statuses</option>
                      <option value="open">Open</option>
                      <option value="resolved">Resolved</option>
                      <option value="not_applicable">Not applicable</option>
                      <option value="dismissed">Dismissed</option>
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) => {
                        setSortBy(e.target.value as 'severity' | 'page');
                        setPage(1);
                      }}
                      aria-label="Sort findings"
                      className="rounded border pl-2.5 pr-8 py-1 text-xs ml-auto"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      <option value="severity">Sort: Severity</option>
                      <option value="page">Sort: Page</option>
                    </select>
                  </div>

                  {/* Findings List */}
                  {isFindingsLoading ? (
                    <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Loading findings...
                    </div>
                  ) : findings.length === 0 ? (
                    <div
                      className="p-6 text-xs space-y-2"
                      style={{
                        backgroundColor: hasActiveFilters ? 'var(--surface)' : 'var(--ok-bg)',
                        color: hasActiveFilters ? 'var(--text-2)' : 'var(--ok-text)',
                      }}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <CheckCircleIcon className="w-4 h-4 shrink-0" />
                        <span>
                          {hasActiveFilters
                            ? 'No findings match the selected filters.'
                            : 'No gaps were found against the rules applied.'}
                        </span>
                      </div>
                      {!hasActiveFilters && analysis.rule_assessments.length > 0 && (
                        <p>
                          All {analysis.rule_assessments.length} configured rule(s) were checked. Expand the rule assessment section below to review each rule outcome.
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                        {findings.map((f) => {
                          const isSelected = activeFindingId === f.id;
                          const citationText = f.citation || f.rule.citation;
                          return (
                            <article
                              key={f.id}
                              className="p-4 space-y-2.5 transition-colors"
                              style={{
                                backgroundColor: isSelected ? 'var(--brand-soft)' : 'var(--surface)',
                                boxShadow: isSelected ? 'inset 3px 0 0 var(--brand-primary)' : undefined,
                              }}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <SeverityBadge severity={f.severity} />
                                  <FindingGroupBadge group={f.group} />
                                  <FindingStatusBadge status={f.status} />
                                  {f.is_new && (
                                    <span
                                      className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                                      style={{ backgroundColor: 'var(--ai)' }}
                                    >
                                      New
                                    </span>
                                  )}
                                  <span
                                    className="inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                                    style={{
                                      backgroundColor: 'var(--ai-bg)',
                                      color: 'var(--ai-text)',
                                      borderColor: 'var(--ai-bd)',
                                    }}
                                  >
                                    AI Advisory
                                  </span>
                                </div>

                                {f.pages.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {f.pages.map((p) => (
                                      <button
                                        key={p}
                                        type="button"
                                        onClick={() => handleJumpToPage(f.id, p)}
                                        className="rounded border px-2 py-0.5 font-mono text-[11px] font-semibold cursor-pointer"
                                        style={{
                                          backgroundColor: 'var(--brand-soft)',
                                          borderColor: 'var(--brand-tint)',
                                          color: 'var(--brand-primary)',
                                        }}
                                      >
                                        p. {p}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <h3 className="text-sm font-bold">{f.title}</h3>
                              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>
                                {f.explanation}
                              </p>

                              <div
                                className="rounded border p-2.5 text-[11.5px] space-y-1"
                                style={{
                                  backgroundColor: 'var(--surface-2)',
                                  borderColor: 'var(--border)',
                                }}
                              >
                                <div>
                                  <strong>Rule:</strong> {f.rule.name}
                                  {citationText && (
                                    <>
                                      {' '}
                                      • <strong>Citation:</strong> {citationText}
                                    </>
                                  )}
                                </div>
                                <div>
                                  <strong>Suggested action:</strong> {f.suggested_action}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>

                      <Pagination
                        page={page}
                        pageSize={pageSize}
                        total={totalFindings}
                        onPageChange={setPage}
                        onPageSizeChange={(nextSize) => {
                          setPageSize(nextSize);
                          setPage(1);
                        }}
                        itemLabel="findings"
                      />
                    </>
                  )}
                </section>

                {/* Rules Not Assessed (highlighted per FR-CRO-06) */}
                {unassessedRules.length > 0 && (
                  <section
                    className="rounded-lg border p-4 space-y-2 text-xs"
                    style={{
                      backgroundColor: 'var(--maj-bg)',
                      borderColor: 'var(--maj-bd)',
                      color: 'var(--maj-text)',
                    }}
                  >
                    <h3 className="font-bold">
                      Rules Engine Could Not Assess ({unassessedRules.length})
                    </h3>
                    <ul className="space-y-1">
                      {unassessedRules.map((item) => (
                        <li key={item.rule.id}>
                          <strong>{item.rule.name}:</strong> {item.reason}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Full Rule Assessments Breakdown */}
                {analysis.rule_assessments.length > 0 && (
                  <section
                    className="rounded-lg border overflow-hidden"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setShowAllRules((v) => !v)}
                      className="w-full px-4 py-3 text-left text-xs font-bold flex items-center justify-between cursor-pointer"
                      style={{ backgroundColor: 'var(--surface-2)' }}
                    >
                      <span>
                        Rule Assessments ({analysis.rule_assessments.length} rules applied)
                      </span>
                      <span style={{ color: 'var(--brand-primary)' }}>
                        {showAllRules ? 'Hide' : 'Show details'}
                      </span>
                    </button>
                    {showAllRules && (
                      <>
                        <div className="divide-y text-xs" style={{ borderColor: 'var(--border)' }}>
                          {pagedRules.map((ra) => (
                            <div
                              key={ra.rule.id}
                              className="px-4 py-2.5 flex items-start justify-between gap-3"
                            >
                              <div>
                                <div className="font-semibold">{ra.rule.name}</div>
                                <div className="mt-0.5" style={{ color: 'var(--text-2)' }}>
                                  {ra.reason}
                                </div>
                              </div>
                              <RuleOutcomeBadge outcome={ra.outcome} />
                            </div>
                          ))}
                        </div>
                        <Pagination
                          page={safeRulesPage}
                          pageSize={RULES_PAGE_SIZE}
                          total={analysis.rule_assessments.length}
                          onPageChange={setRulesPage}
                          itemLabel="rules"
                        />
                      </>
                    )}
                  </section>
                )}
              </>
            )}
          </div>

          {/* Right Pane: Sticky Embedded PDF Viewer */}
          <aside className="lg:col-span-5 lg:sticky lg:top-0">
            <div
              className="rounded-lg border overflow-hidden flex flex-col h-[calc(100vh-11rem)]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
            >
              <div
                className="px-4 py-2.5 border-b flex items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <div className="font-semibold truncate">
                  Document v{analysis.version_number}
                  {activePdfPage ? ` • Page ${activePdfPage}` : ''}
                </div>
                {pdfBlobUrl && (
                  <a
                    href={pdfBlobUrl}
                    download={`document-v${analysis.version_number}.pdf`}
                    className="rounded border px-2.5 py-1 text-[11px] font-medium shrink-0"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    Download PDF
                  </a>
                )}
              </div>

              <div className="flex-1 bg-slate-100">
                {isPdfLoading ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-600 p-4 text-center">
                    Loading protected PDF...
                  </div>
                ) : pdfError || !iframeSrc ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-600 p-4 text-center">
                    Unable to preview PDF in browser.
                  </div>
                ) : (
                  <iframe
                    key={iframeSrc}
                    src={iframeSrc}
                    title={`Document version ${analysis.version_number}`}
                    className="w-full h-full border-0"
                  />
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
