'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { FieldError } from '@/components/ui/FieldError';
import {
  ApplicationStatusBadge,
  ItemStatusBadge,
  RequirementBadge,
  SeveritySummaryPills,
  formatUtcDateTime,
} from '@/components/ui/StatusBadges';
import { Pagination } from '@/components/ui/Pagination';
import {
  AlertCircleIcon,
  ClipboardListIcon,
  ClockIcon,
  EyeIcon,
  LoaderIcon,
  PlayIcon,
  RotateCcwIcon,
  UploadIcon,
  XIcon,
} from '@/components/ui/Icons';
import { ApiError } from '@/lib/api';
import {
  fetchDocumentFileBlob,
  getApplicationDetail,
  startDocumentAnalysis,
  uploadChecklistDocument,
} from '@/lib/trialoApi';
import type { ApplicationDetail, ApplicationItemOut } from '@/types/api';

const MAX_CLIENT_BYTES = 20 * 1024 * 1024;
const ACTIVITY_BATCH_SIZE = 8;

function formatActivityAction(action: string): string {
  const known: Record<string, string> = {
    'application.created': 'Created application',
    'application.updated': 'Updated application details',
    'application.archived': 'Archived application',
    'application.restored': 'Restored application',
    'document.uploaded': 'Uploaded document version',
    'document_version.uploaded': 'Uploaded document version',
    'analysis.started': 'Started gap analysis',
    'analysis.queued': 'Queued gap analysis',
    'analysis.completed': 'Completed gap analysis',
    'analysis.failed': 'Gap analysis failed',
  };
  if (known[action]) return known[action];
  return action.replace(/[._]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export default function ApplicationWorkspacePage() {
  const params = useParams<{ id: string }>();
  const applicationId = params.id;
  const { user } = useAuth();
  const toast = useToast();

  const [app, setApp] = useState<ApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals
  const [guidanceItem, setGuidanceItem] = useState<ApplicationItemOut | null>(null);
  const [uploadItem, setUploadItem] = useState<ApplicationItemOut | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [replaceReadyConfirmed, setReplaceReadyConfirmed] = useState(false);
  const [allowDuplicateConfirmed, setAllowDuplicateConfirmed] = useState(false);
  const [conflictPrompt, setConflictPrompt] = useState<{
    type: 'duplicate' | 'ready' | 'other';
    message: string;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [startingAnalysisItemId, setStartingAnalysisItemId] = useState<string | null>(null);
  const [checklistPage, setChecklistPage] = useState(1);
  const [checklistPageSize, setChecklistPageSize] = useState(10);
  const [showActivityModal, setShowActivityModal] = useState(false);
  const [visibleActivityCount, setVisibleActivityCount] = useState(ACTIVITY_BATCH_SIZE);
  const [loadingMoreActivity, setLoadingMoreActivity] = useState(false);

  // Authenticated PDF Viewer Modal
  const [pdfViewer, setPdfViewer] = useState<{
    title: string;
    fileName: string;
    versionNumber: number;
    blobUrl: string | null;
    loading: boolean;
  } | null>(null);

  const canUploadRole = user?.role === 'cro_user' || user?.role === 'administrator';

  const loadWorkspace = useCallback(async () => {
    if (!user || !applicationId) return;
    try {
      const data = await getApplicationDetail(applicationId);
      setApp(data);
      setLoadError(null);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to load this application workspace.';
      setLoadError(msg);
      toast.error(msg, 'Workspace Error');
    } finally {
      setLoading(false);
    }
  }, [user, applicationId, toast]);

  useEffect(() => {
    if (!user || !applicationId) return;
    let active = true;
    getApplicationDetail(applicationId)
      .then((data) => {
        if (!active) return;
        setApp(data);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Unable to load this application workspace.';
        setLoadError(msg);
        toast.error(msg, 'Workspace Error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, applicationId, toast]);

  // Poll every 3 seconds while any checklist item is analysing (FR-CRO-05: update <= 10s)
  const hasAnalysingItem = Boolean(app?.items.some((i) => i.status === 'analysing'));
  useEffect(() => {
    if (!user || !applicationId || !hasAnalysingItem) return;
    let active = true;
    const interval = setInterval(() => {
      getApplicationDetail(applicationId)
        .then((nextApp) => {
          if (!active) return;
          setApp((prev) => {
            if (prev) {
              for (const nextItem of nextApp.items) {
                const prevItem = prev.items.find((p) => p.id === nextItem.id);
                if (prevItem?.status === 'analysing' && nextItem.status !== 'analysing') {
                  if (nextItem.status === 'analysis_failed') {
                    toast.error(
                      `Analysis failed for ${nextItem.document_name}.`,
                      'Analysis Failed'
                    );
                  } else {
                    toast.success(
                      `Analysis complete for ${nextItem.document_name}.`,
                      'Analysis Finished'
                    );
                  }
                }
              }
            }
            return nextApp;
          });
        })
        .catch(() => {
          // Keep polling quietly on transient network hiccup
        });
    }, 3000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [user, applicationId, hasAnalysingItem, toast]);

  async function handleRunAnalysis(item: ApplicationItemOut) {
    if (!item.current_version) return;
    setStartingAnalysisItemId(item.id);
    try {
      await startDocumentAnalysis(item.current_version.id);
      toast.info(
        `Gap analysis started for ${item.document_name} (v${item.current_version.version_number}).`,
        'Analysis Queued'
      );
      await loadWorkspace();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to start gap analysis. Please try again.';
      toast.error(msg, 'Analysis Could Not Start');
    } finally {
      setStartingAnalysisItemId(null);
    }
  }

  // Cleanup Blob URL on unmount
  useEffect(() => {
    return () => {
      if (pdfViewer?.blobUrl) {
        URL.revokeObjectURL(pdfViewer.blobUrl);
      }
    };
  }, [pdfViewer]);

  function openUploadModal(item: ApplicationItemOut) {
    setUploadItem(item);
    setSelectedFile(null);
    setFileError(null);
    setReplaceReadyConfirmed(false);
    setAllowDuplicateConfirmed(false);
    setConflictPrompt(null);
  }

  function closeUploadModal() {
    if (uploading) return;
    setUploadItem(null);
    setSelectedFile(null);
    setFileError(null);
    setConflictPrompt(null);
  }

  function handleFilePicked(file: File | null) {
    setConflictPrompt(null);
    if (!file) {
      setSelectedFile(null);
      setFileError('Please select a PDF file to upload.');
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setFileError('The selected file is empty. Please choose a valid PDF.');
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setSelectedFile(null);
      setFileError('File exceeds the 20 MB upload limit. Please compress or split the PDF.');
      return;
    }
    setSelectedFile(file);
    setFileError(null);
  }

  async function submitUpload(overrideReplaceReady?: boolean, overrideAllowDup?: boolean) {
    if (!app || !uploadItem) return;
    if (!selectedFile) {
      setFileError('Please select a PDF file to upload.');
      return;
    }

    const replaceReady = overrideReplaceReady ?? replaceReadyConfirmed;
    const allowDuplicate = overrideAllowDup ?? allowDuplicateConfirmed;

    if (uploadItem.status === 'ready' && !replaceReady) {
      setFileError('Please confirm replacing this Ready document before uploading.');
      return;
    }

    setUploading(true);
    setConflictPrompt(null);
    try {
      const version = await uploadChecklistDocument(app.id, uploadItem.id, {
        file: selectedFile,
        replace_ready: replaceReady,
        allow_duplicate: allowDuplicate,
      });
      toast.success(
        `Uploaded v${version.version_number} (${version.page_count} pages) — ${version.file_name}`,
        'Document Uploaded'
      );
      setUploadItem(null);
      setSelectedFile(null);
      await loadWorkspace();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const upperCode = err.code.toUpperCase();
        const lowerMsg = err.message.toLowerCase();
        if (upperCode.includes('DUPLICATE') || lowerMsg.includes('duplicate') || lowerMsg.includes('identical')) {
          setConflictPrompt({ type: 'duplicate', message: err.message });
          return;
        }
        if (upperCode.includes('READY') || lowerMsg.includes('ready')) {
          setConflictPrompt({ type: 'ready', message: err.message });
          return;
        }
        setConflictPrompt({ type: 'other', message: err.message });
        return;
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to upload file. Please check your connection and try again.';
      toast.error(msg, 'Upload Failed');
    } finally {
      setUploading(false);
    }
  }

  async function openPdfViewer(item: ApplicationItemOut) {
    if (!item.current_version) return;
    if (pdfViewer?.blobUrl) {
      URL.revokeObjectURL(pdfViewer.blobUrl);
    }
    const ver = item.current_version;
    setPdfViewer({
      title: item.document_name,
      fileName: ver.file_name,
      versionNumber: ver.version_number,
      blobUrl: null,
      loading: true,
    });
    try {
      const blob = await fetchDocumentFileBlob(ver.id);
      const url = URL.createObjectURL(blob);
      setPdfViewer({
        title: item.document_name,
        fileName: ver.file_name,
        versionNumber: ver.version_number,
        blobUrl: url,
        loading: false,
      });
    } catch (err) {
      setPdfViewer(null);
      const msg = err instanceof ApiError ? err.message : 'Unable to load the PDF file.';
      toast.error(msg, 'Viewer Error');
    }
  }

  function closePdfViewer() {
    if (pdfViewer?.blobUrl) {
      URL.revokeObjectURL(pdfViewer.blobUrl);
    }
    setPdfViewer(null);
  }

  if (loading && !app) {
    return (
      <AppShell title="Application Workspace">
        <div
          className="rounded-lg border p-12 text-center text-sm"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
        >
          Loading application workspace...
        </div>
      </AppShell>
    );
  }

  if (loadError || !app) {
    return (
      <AppShell title="Application Workspace">
        <div
          className="rounded-lg border p-8 max-w-lg space-y-3"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-bold">Unable to open application</h2>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>
            {loadError || 'This application could not be found.'}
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

  const sortedItems = [...app.items].sort((a, b) => a.display_order - b.display_order);
  const checklistTotalPages = Math.max(1, Math.ceil(sortedItems.length / checklistPageSize));
  const safeChecklistPage = Math.min(checklistPage, checklistTotalPages);
  const pagedItems = sortedItems.slice(
    (safeChecklistPage - 1) * checklistPageSize,
    safeChecklistPage * checklistPageSize
  );

  const visibleActivities = app.recent_activity.slice(0, visibleActivityCount);
  const hasMoreActivities = visibleActivityCount < app.recent_activity.length;

  const openActivityModal = () => {
    setVisibleActivityCount(ACTIVITY_BATCH_SIZE);
    setLoadingMoreActivity(false);
    setShowActivityModal(true);
    void loadWorkspace();
  };

  const handleActivityScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (!hasMoreActivities || loadingMoreActivity) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
      setLoadingMoreActivity(true);
      setTimeout(() => {
        setVisibleActivityCount((prev) =>
          Math.min(app.recent_activity.length, prev + ACTIVITY_BATCH_SIZE)
        );
        setLoadingMoreActivity(false);
      }, 150);
    }
  };

  const isArchived = app.status === 'archived';

  return (
    <AppShell
      title={app.name}
      actions={
        <Link
          href="/dashboard"
          className="rounded-md border px-3 py-1.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          Back to Applications
        </Link>
      }
    >
      <div className="space-y-5">
        {/* Application Header Summary */}
        <section
          className="rounded-lg border p-5 space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-lg font-bold tracking-tight">{app.name}</h2>
                <ApplicationStatusBadge status={app.status} />
                <span
                  className="rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-semibold"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-2)',
                  }}
                >
                  Rule Pack v{app.rule_pack_version.version}
                </span>
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
                {app.authority.name} ({app.authority.short_code}) • {app.approval_type.name} (
                {app.approval_type.code}) • Created by {app.created_by.full_name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="text-right">
                <div className="text-[11px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Open Findings
                </div>
                <div className="mt-1">
                  <SeveritySummaryPills counts={app.open_findings} />
                </div>
              </div>

              <button
                type="button"
                onClick={openActivityModal}
                className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:bg-slate-50"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text)',
                }}
              >
                <ClockIcon className="w-3.5 h-3.5" />
                <span>Recent Activity</span>
                <span
                  className="rounded-full px-1.5 py-0.5 text-[10px] font-mono font-semibold"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--text-2)',
                  }}
                >
                  {app.recent_activity.length}
                </span>
              </button>
            </div>
          </div>

          {/* Application Detail Fields */}
          <dl
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t text-xs"
            style={{ borderColor: 'var(--border)' }}
          >
            <div>
              <dt style={{ color: 'var(--text-muted)' }}>Product</dt>
              <dd className="font-medium mt-0.5">{app.product_name || '—'}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)' }}>Sponsor</dt>
              <dd className="font-medium mt-0.5">{app.sponsor_name || '—'}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)' }}>Protocol #</dt>
              <dd className="font-medium font-mono mt-0.5">{app.protocol_number || '—'}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)' }}>Protocol Version</dt>
              <dd className="font-medium mt-0.5">{app.protocol_version_and_date || '—'}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)' }}>Trial Phase</dt>
              <dd className="font-medium mt-0.5">{app.trial_phase || '—'}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)' }}>Target Submission</dt>
              <dd className="font-medium font-mono mt-0.5">{app.target_submission_date || '—'}</dd>
            </div>
          </dl>

          {/* Readiness Progress Bar */}
          <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold">
                Application Readiness (applicable items in Ready / applicable items)
              </span>
              <span
                className="font-mono font-bold text-sm"
                style={{ color: app.readiness === 100 ? 'var(--ok-text)' : 'var(--brand-primary)' }}
              >
                {app.readiness}%
              </span>
            </div>
            <div
              className="w-full h-2.5 rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--surface-2)' }}
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${app.readiness}%`,
                  backgroundColor: app.readiness === 100 ? 'var(--ok)' : 'var(--brand-primary)',
                }}
              />
            </div>
          </div>
        </section>

        {/* Newer Rule Pack Banner */}
        {app.newer_rule_pack_version !== null && (
          <div
            className="rounded-lg border px-4 py-3 text-xs flex items-center justify-between gap-4"
            style={{
              backgroundColor: 'var(--brand-soft)',
              borderColor: 'var(--brand-tint)',
              color: 'var(--text)',
            }}
          >
            <span>
              <strong>Rule pack v{app.newer_rule_pack_version} is available.</strong> This application keeps its pinned v{app.rule_pack_version.version} checklist so work in progress is not altered.
            </span>
          </div>
        )}

        {isArchived && (
          <div
            className="rounded-lg border px-4 py-3 text-xs"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-2)',
            }}
          >
            This application is archived and read-only. Document uploads are disabled.
          </div>
        )}

        {/* Full-Width Document Checklist Table */}
        <section
          className="rounded-lg border overflow-hidden"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div
            className="px-4 py-3 border-b flex items-center justify-between"
            style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <h3 className="text-sm font-bold">Document Checklist ({sortedItems.length} items)</h3>
          </div>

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
                  <th className="py-2.5 px-3 font-semibold w-10">#</th>
                  <th className="py-2.5 px-3 font-semibold">Document</th>
                  <th className="py-2.5 px-3 font-semibold">Level</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Current Version</th>
                  <th className="py-2.5 px-3 font-semibold">Findings</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {pagedItems.map((item) => {
                  const uploadDisabled =
                    !canUploadRole || isArchived || item.status === 'in_review';
                  const isAnalysing =
                    item.status === 'analysing' || startingAnalysisItemId === item.id;
                  const analysisLabel =
                    item.status === 'analysing'
                      ? 'Analysing...'
                      : startingAnalysisItemId === item.id
                      ? 'Starting...'
                      : item.status === 'analysis_failed'
                      ? 'Retry Analysis'
                      : item.latest_analysis_id
                      ? 'Re-run Analysis'
                      : 'Run Analysis';
                  const uploadLabel = item.current_version
                    ? `Upload v${item.current_version.version_number + 1}`
                    : 'Upload PDF';
                  const uploadTitle =
                    item.status === 'in_review'
                      ? 'Upload is locked while the item is in review'
                      : isArchived
                      ? 'Archived applications are read-only'
                      : uploadLabel;

                  return (
                    <tr key={item.id}>
                      <td className="py-3 px-3 font-mono" style={{ color: 'var(--text-muted)' }}>
                        {item.display_order}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold">
                          {item.document_name}
                          {item.label && (
                            <span
                              className="ml-2 font-normal text-[11px]"
                              style={{ color: 'var(--text-2)' }}
                            >
                              ({item.label})
                            </span>
                          )}
                        </div>
                        {item.condition && (
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            Condition: {item.condition}
                          </div>
                        )}
                        {item.not_applicable_reason && (
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            N/A reason: {item.not_applicable_reason}
                          </div>
                        )}
                        {item.guidance && (
                          <button
                            type="button"
                            onClick={() => setGuidanceItem(item)}
                            className="mt-1 text-[11px] font-semibold hover:underline cursor-pointer"
                            style={{ color: 'var(--brand-primary)' }}
                          >
                            View guidance
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <RequirementBadge level={item.requirement_level} />
                      </td>
                      <td className="py-3 px-3">
                        <ItemStatusBadge status={item.status} />
                      </td>
                      <td className="py-3 px-3">
                        {item.current_version ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => void openPdfViewer(item)}
                              className="font-mono font-semibold hover:underline cursor-pointer"
                              style={{ color: 'var(--brand-primary)' }}
                            >
                              v{item.current_version.version_number}
                            </button>
                            <div
                              className="text-[11px] truncate max-w-[220px]"
                              title={item.current_version.file_name}
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {item.current_version.file_name}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <SeveritySummaryPills counts={item.open_findings} />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                          {item.latest_analysis_id && item.status !== 'analysing' && (
                            <Link
                              href={`/analyses/${item.latest_analysis_id}`}
                              title={
                                item.status === 'analysis_failed' ? 'View Error' : 'View Results'
                              }
                              aria-label={
                                item.status === 'analysis_failed' ? 'View Error' : 'View Results'
                              }
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md border transition-colors hover:opacity-90"
                              style={
                                item.status === 'analysis_failed'
                                  ? {
                                      backgroundColor: 'var(--crit-bg)',
                                      borderColor: 'var(--crit-bd)',
                                      color: 'var(--crit-text)',
                                    }
                                  : {
                                      backgroundColor: 'var(--brand-soft)',
                                      borderColor: 'var(--brand-tint)',
                                      color: 'var(--brand-primary)',
                                    }
                              }
                            >
                              {item.status === 'analysis_failed' ? (
                                <AlertCircleIcon className="w-4 h-4" />
                              ) : (
                                <ClipboardListIcon className="w-4 h-4" />
                              )}
                            </Link>
                          )}
                          {canUploadRole &&
                            item.current_version &&
                            !isArchived &&
                            item.status !== 'in_review' && (
                              <button
                                type="button"
                                disabled={isAnalysing}
                                onClick={() => void handleRunAnalysis(item)}
                                title={analysisLabel}
                                aria-label={analysisLabel}
                                className="inline-flex items-center justify-center h-8 w-8 rounded-md border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors hover:bg-slate-50"
                                style={
                                  item.status === 'analysis_failed'
                                    ? {
                                        backgroundColor: 'var(--crit-bg)',
                                        borderColor: 'var(--crit-bd)',
                                        color: 'var(--crit-text)',
                                      }
                                    : {
                                        backgroundColor: 'var(--surface)',
                                        borderColor: 'var(--brand-primary)',
                                        color: 'var(--brand-primary)',
                                      }
                                }
                              >
                                {isAnalysing ? (
                                  <LoaderIcon className="w-4 h-4 animate-spin" />
                                ) : item.status === 'analysis_failed' ||
                                  item.latest_analysis_id ? (
                                  <RotateCcwIcon className="w-4 h-4" />
                                ) : (
                                  <PlayIcon className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          {item.current_version && (
                            <button
                              type="button"
                              onClick={() => void openPdfViewer(item)}
                              title="View PDF"
                              aria-label="View PDF"
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md border cursor-pointer transition-colors hover:bg-slate-50"
                              style={{
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--border-strong)',
                                color: 'var(--text-2)',
                              }}
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                          )}
                          {canUploadRole && (
                            <button
                              type="button"
                              disabled={uploadDisabled}
                              onClick={() => openUploadModal(item)}
                              title={uploadTitle}
                              aria-label={uploadTitle}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-white disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed transition-opacity hover:opacity-90"
                              style={{ backgroundColor: 'var(--brand-primary)' }}
                            >
                              <UploadIcon className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            page={safeChecklistPage}
            pageSize={checklistPageSize}
            total={sortedItems.length}
            onPageChange={setChecklistPage}
            onPageSizeChange={(nextSize) => {
              setChecklistPageSize(nextSize);
              setChecklistPage(1);
            }}
            itemLabel="checklist items"
          />
        </section>
      </div>

      {/* Recent Activity Popup Modal (scroll-loaded over ApplicationDetail.recent_activity) */}
      {showActivityModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-modal-title"
            className="w-full max-w-2xl rounded-lg border shadow-xl overflow-hidden flex flex-col max-h-[80vh]"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2">
                <h3 id="activity-modal-title" className="text-sm font-bold">
                  Recent Activity
                </h3>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-mono font-semibold"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    color: 'var(--text-2)',
                  }}
                >
                  {app.recent_activity.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowActivityModal(false)}
                aria-label="Close recent activity"
                className="p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            {app.recent_activity.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                No activity recorded yet.
              </div>
            ) : (
              <div
                onScroll={handleActivityScroll}
                className="overflow-y-auto max-h-[340px]"
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr
                      className="border-b"
                      style={{
                        backgroundColor: 'var(--surface-2)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-2)',
                      }}
                    >
                      <th className="py-2.5 px-4 font-semibold">User</th>
                      <th className="py-2.5 px-4 font-semibold">Activity</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Time (UTC)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                    {visibleActivities.map((act, idx) => (
                      <tr key={`${act.at}-${idx}`}>
                        <td className="py-3 px-4 font-medium whitespace-nowrap">
                          {act.actor?.full_name || 'System'}
                        </td>
                        <td className="py-3 px-4" style={{ color: 'var(--text-2)' }}>
                          {formatActivityAction(act.action)}
                        </td>
                        <td
                          className="py-3 px-4 font-mono text-[11px] text-right whitespace-nowrap"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {formatUtcDateTime(act.at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div
                  className="px-4 py-2.5 border-t text-center text-[11px]"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {loadingMoreActivity
                    ? 'Loading more activity...'
                    : hasMoreActivities
                    ? `Showing ${visibleActivities.length} of ${app.recent_activity.length} — scroll down to load more`
                    : `Showing all ${app.recent_activity.length} recent activities`}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Guidance Modal */}
      {guidanceItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="guidance-title"
            className="w-full max-w-lg rounded-lg border shadow-xl overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h3 id="guidance-title" className="text-sm font-bold">
                Checklist Item Guidance
              </h3>
              <button
                type="button"
                onClick={() => setGuidanceItem(null)}
                aria-label="Close guidance"
                className="p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">{guidanceItem.document_name}</strong>
                <RequirementBadge level={guidanceItem.requirement_level} />
              </div>
              {guidanceItem.condition && (
                <div style={{ color: 'var(--text-2)' }}>
                  <strong>Condition:</strong> {guidanceItem.condition}
                </div>
              )}
              <p className="leading-relaxed" style={{ color: 'var(--text-2)' }}>
                {guidanceItem.guidance}
              </p>
            </div>
            <div
              className="px-5 py-3 border-t flex justify-end"
              style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setGuidanceItem(null)}
                className="rounded-md px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload PDF Modal */}
      {uploadItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-title"
            className="w-full max-w-lg rounded-lg border shadow-xl overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border)' }}
            >
              <h3 id="upload-title" className="text-sm font-bold">
                {uploadItem.current_version
                  ? `Upload Version ${uploadItem.current_version.version_number + 1}`
                  : 'Upload Document PDF'}
              </h3>
              <button
                type="button"
                onClick={closeUploadModal}
                aria-label="Close upload modal"
                className="p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void submitUpload();
              }}
              className="p-5 space-y-4 text-xs"
            >
              <div>
                <div className="font-semibold text-sm">{uploadItem.document_name}</div>
                <p className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  PDF files only, up to 20 MB. Earlier versions are preserved permanently.
                </p>
              </div>

              <label
                className="block rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--brand-soft)',
                  borderColor: fileError ? 'var(--crit)' : 'var(--brand-primary)',
                }}
              >
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                />
                {selectedFile ? (
                  <div>
                    <div className="font-semibold text-sm">{selectedFile.name}</div>
                    <div className="mt-1" style={{ color: 'var(--text-2)' }}>
                      {selectedFile.size < 1024 * 1024
                        ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`
                        : `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`}{' '}
                      • Click to change file
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="font-semibold text-sm">Click to select a PDF file</div>
                    <div className="mt-1" style={{ color: 'var(--text-2)' }}>
                      Validated on upload by PDF content, not file name
                    </div>
                  </div>
                )}
              </label>
              <FieldError message={fileError} />

              {uploadItem.status === 'ready' && (
                <label
                  className="flex items-start gap-2 rounded-md border p-3 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--maj-bg)',
                    borderColor: 'var(--maj-bd)',
                    color: 'var(--maj-text)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={replaceReadyConfirmed}
                    onChange={(e) => setReplaceReadyConfirmed(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    This item is currently marked <strong>Ready</strong>. Confirm replacing it, which will return the item status to Uploaded.
                  </span>
                </label>
              )}

              {conflictPrompt && (
                <div
                  role="alert"
                  className="rounded-md border p-3"
                  style={{
                    backgroundColor: 'var(--maj-bg)',
                    borderColor: 'var(--maj-bd)',
                    color: 'var(--maj-text)',
                  }}
                >
                  <p>{conflictPrompt.message}</p>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={closeUploadModal}
                  className="rounded-md border px-3.5 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Cancel
                </button>
                {conflictPrompt?.type === 'duplicate' ? (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setAllowDuplicateConfirmed(true);
                      void submitUpload(replaceReadyConfirmed, true);
                    }}
                    className="rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    {uploading ? 'Uploading...' : 'Continue and Upload Identical File'}
                  </button>
                ) : conflictPrompt?.type === 'ready' ? (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setReplaceReadyConfirmed(true);
                      void submitUpload(true, allowDuplicateConfirmed);
                    }}
                    className="rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    {uploading ? 'Uploading...' : 'Confirm Replace Ready Document'}
                  </button>
                ) : conflictPrompt?.type !== 'other' ? (
                  <button
                    type="submit"
                    disabled={uploading}
                    className="rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    {uploading ? 'Uploading...' : 'Upload PDF'}
                  </button>
                ) : null}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Authenticated PDF Viewer Modal */}
      {pdfViewer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-viewer-title"
            className="w-full max-w-5xl h-[86vh] rounded-lg border shadow-2xl flex flex-col overflow-hidden"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-strong)' }}
          >
            <div
              className="px-5 py-3 border-b flex items-center justify-between gap-4"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="min-w-0">
                <h3 id="pdf-viewer-title" className="text-sm font-bold truncate">
                  {pdfViewer.title} — v{pdfViewer.versionNumber}
                </h3>
                <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {pdfViewer.fileName}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {pdfViewer.blobUrl && (
                  <a
                    href={pdfViewer.blobUrl}
                    download={pdfViewer.fileName}
                    className="rounded border px-3 py-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    Download PDF
                  </a>
                )}
                <button
                  type="button"
                  onClick={closePdfViewer}
                  aria-label="Close PDF viewer"
                  className="rounded border p-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-2)' }}
                >
                  <XIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100">
              {pdfViewer.loading || !pdfViewer.blobUrl ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-600">
                  Loading protected PDF document...
                </div>
              ) : (
                <iframe
                  src={pdfViewer.blobUrl}
                  title={pdfViewer.fileName}
                  className="w-full h-full border-0"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
