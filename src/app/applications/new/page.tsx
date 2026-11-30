'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/ToastProvider';
import { FieldError, inputBorderStyle } from '@/components/ui/FieldError';
import { RequirementBadge } from '@/components/ui/StatusBadges';
import { ApiError, extractFieldErrors } from '@/lib/api';
import {
  createApplication,
  getApprovalTypeDetail,
  listApprovalTypes,
  listAuthorities,
} from '@/lib/trialoApi';
import {
  DETAIL_FIELD_LABELS,
  type ApprovalTypeDetail,
  type ApprovalTypeSummary,
  type AuthorityOut,
  type DetailField,
} from '@/types/api';

const ALL_DETAIL_FIELDS: DetailField[] = [
  'product_name',
  'sponsor_name',
  'protocol_number',
  'protocol_version_and_date',
  'trial_phase',
  'target_submission_date',
];

const FIELD_MAX_LENGTH: Partial<Record<DetailField, number>> = {
  product_name: 200,
  sponsor_name: 200,
  protocol_number: 100,
  protocol_version_and_date: 100,
  trial_phase: 50,
};

export default function CreateApplicationPage() {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [authorities, setAuthorities] = useState<AuthorityOut[]>([]);
  const [loadingAuths, setLoadingAuths] = useState(true);
  const [selectedAuthority, setSelectedAuthority] = useState<AuthorityOut | null>(null);

  const [approvalTypes, setApprovalTypes] = useState<ApprovalTypeSummary[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [selectedType, setSelectedType] = useState<ApprovalTypeSummary | null>(null);
  const [typeDetail, setTypeDetail] = useState<ApprovalTypeDetail | null>(null);
  const [loadingTypeDetail, setLoadingTypeDetail] = useState(false);
  const [showChecklistPreview, setShowChecklistPreview] = useState(false);

  // Preserved across Back/Next steps (FR-CRO-02)
  const [appName, setAppName] = useState('');
  const [details, setDetails] = useState<Record<DetailField, string>>({
    product_name: '',
    sponsor_name: '',
    protocol_number: '',
    protocol_version_and_date: '',
    trial_phase: '',
    target_submission_date: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);

  const canCreate = user?.role === 'cro_user' || user?.role === 'administrator';

  useEffect(() => {
    if (!user || !canCreate) return;
    let active = true;
    listAuthorities(1, 100)
      .then((res) => {
        if (active) setAuthorities(res.items.filter((a) => a.status === 'active'));
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof ApiError ? err.message : 'Unable to load authorities.';
        toast.error(msg, 'Load Failed');
      })
      .finally(() => {
        if (active) setLoadingAuths(false);
      });
    return () => {
      active = false;
    };
  }, [user, canCreate, toast]);

  async function handleSelectAuthority(auth: AuthorityOut) {
    setSelectedAuthority(auth);
    setSelectedType(null);
    setTypeDetail(null);
    setShowChecklistPreview(false);
    setStep(2);
    setLoadingTypes(true);
    try {
      const res = await listApprovalTypes(auth.id, 1, 100);
      setApprovalTypes(res.items);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to load approval types.';
      toast.error(msg, 'Load Failed');
    } finally {
      setLoadingTypes(false);
    }
  }

  async function handleSelectApprovalType(typeSummary: ApprovalTypeSummary) {
    setSelectedType(typeSummary);
    setLoadingTypeDetail(true);
    try {
      const detail = await getApprovalTypeDetail(typeSummary.id);
      setTypeDetail(detail);
      setStep(3);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to load approval type configuration.';
      toast.error(msg, 'Load Failed');
    } finally {
      setLoadingTypeDetail(false);
    }
  }

  const requiredFields = new Set<DetailField>(typeDetail?.required_detail_fields || []);

  function validateStep3(): boolean {
    const errors: Record<string, string | null> = {};
    const trimmedName = appName.trim();
    if (!trimmedName) {
      errors.name = 'Please enter an application name.';
    } else if (trimmedName.length > 200) {
      errors.name = 'Application name must be 200 characters or fewer.';
    }

    for (const field of ALL_DETAIL_FIELDS) {
      const val = details[field].trim();
      if (requiredFields.has(field) && !val) {
        errors[field] = `Please enter ${DETAIL_FIELD_LABELS[field].toLowerCase()}.`;
      } else {
        const max = FIELD_MAX_LENGTH[field];
        if (max && val.length > max) {
          errors[field] = `${DETAIL_FIELD_LABELS[field]} must be ${max} characters or fewer.`;
        }
      }
    }

    setFieldErrors(errors);
    return Object.values(errors).every((v) => !v);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedType) return;
    if (!validateStep3()) return;

    setSubmitting(true);
    try {
      const created = await createApplication({
        name: appName.trim(),
        approval_type_id: selectedType.id,
        product_name: details.product_name.trim() || null,
        sponsor_name: details.sponsor_name.trim() || null,
        protocol_number: details.protocol_number.trim() || null,
        protocol_version_and_date: details.protocol_version_and_date.trim() || null,
        trial_phase: details.trial_phase.trim() || null,
        target_submission_date: details.target_submission_date.trim() || null,
      });
      toast.success('Application and document checklist created.', 'Application Created');
      router.push(`/applications/${created.id}`);
    } catch (err) {
      const apiFields = extractFieldErrors(err);
      if (Object.keys(apiFields).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiFields }));
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to create application. Please check your details and try again.';
      toast.error(msg, 'Creation Failed');
    } finally {
      setSubmitting(false);
    }
  }

  if (user && !canCreate) {
    return (
      <AppShell title="Create Application">
        <div
          className="rounded-lg border p-8 max-w-lg space-y-3"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-bold">Access Restricted</h2>
          <p className="text-xs" style={{ color: 'var(--text-2)' }}>
            Only CRO Users and Administrators can create new regulatory applications.
          </p>
          <Link
            href="/dashboard"
            className="inline-block text-xs font-semibold hover:underline"
            style={{ color: 'var(--brand-primary)' }}
          >
            Back to Dashboard
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Create Application"
      actions={
        <Link
          href="/dashboard"
          className="rounded-md border px-3 py-1.5 text-xs font-medium"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          Cancel
        </Link>
      }
    >
      <div className="max-w-4xl space-y-6">
        {/* 3-Step Indicator */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { num: 1, label: 'Select Authority' },
            { num: 2, label: 'Select Approval Type' },
            { num: 3, label: 'Application Details' },
          ].map((s) => {
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            return (
              <div
                key={s.num}
                className="rounded-lg border px-4 py-3 flex items-center gap-3 text-xs"
                style={
                  isCurrent
                    ? {
                        backgroundColor: 'var(--brand-soft)',
                        borderColor: 'var(--brand-primary)',
                        fontWeight: 600,
                      }
                    : isDone
                    ? {
                        backgroundColor: 'var(--ok-bg)',
                        borderColor: 'var(--ok-bd)',
                      }
                    : {
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-muted)',
                      }
                }
              >
                <span
                  className="h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{
                    backgroundColor: isDone
                      ? 'var(--ok)'
                      : isCurrent
                      ? 'var(--brand-primary)'
                      : '#94A3B8',
                  }}
                >
                  {s.num}
                </span>
                <span>{s.label}</span>
              </div>
            );
          })}
        </div>

        {/* Step 1: Select Authority */}
        {step === 1 && (
          <section
            className="rounded-lg border p-6 space-y-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <h2 className="text-base font-bold">Step 1: Choose a Regulatory Authority</h2>
              <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
                Select the regulatory body this application will be prepared for.
              </p>
            </div>

            {loadingAuths ? (
              <div className="text-xs py-6" style={{ color: 'var(--text-muted)' }}>
                Loading authorities...
              </div>
            ) : authorities.length === 0 ? (
              <div className="text-xs py-6" style={{ color: 'var(--text-muted)' }}>
                No active regulatory authorities found. Contact your Administrator.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {authorities.map((auth) => {
                  const isSelected = selectedAuthority?.id === auth.id;
                  return (
                    <button
                      key={auth.id}
                      type="button"
                      onClick={() => void handleSelectAuthority(auth)}
                      className="text-left rounded-lg border p-4 transition-colors cursor-pointer"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--brand-soft)',
                              borderColor: 'var(--brand-primary)',
                            }
                          : {
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border-strong)',
                            }
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">{auth.short_code}</span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold border"
                          style={{
                            backgroundColor: 'var(--ok-bg)',
                            color: 'var(--ok-text)',
                            borderColor: 'var(--ok-bd)',
                          }}
                        >
                          Active
                        </span>
                      </div>
                      <div className="font-medium text-xs mt-1.5">{auth.name}</div>
                      <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                        Region: {auth.country}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Step 2: Select Approval Type */}
        {step === 2 && (
          <section
            className="rounded-lg border p-6 space-y-4"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold">
                  Step 2: Choose Approval Type ({selectedAuthority?.short_code})
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
                  Only active approval types with a published rule pack are listed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                Back to Authority
              </button>
            </div>

            {loadingTypes || loadingTypeDetail ? (
              <div className="text-xs py-6" style={{ color: 'var(--text-muted)' }}>
                {loadingTypeDetail ? 'Loading checklist configuration...' : 'Loading approval types...'}
              </div>
            ) : approvalTypes.length === 0 ? (
              <div className="text-xs py-6" style={{ color: 'var(--text-muted)' }}>
                No published approval types are available under {selectedAuthority?.short_code}.
              </div>
            ) : (
              <div className="space-y-3">
                {approvalTypes.map((t) => {
                  const isSelected = selectedType?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void handleSelectApprovalType(t)}
                      className="w-full text-left rounded-lg border p-4 transition-colors cursor-pointer"
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--brand-soft)',
                              borderColor: 'var(--brand-primary)',
                            }
                          : {
                              backgroundColor: 'var(--surface)',
                              borderColor: 'var(--border-strong)',
                            }
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sm">
                          {t.name} <span className="font-mono text-xs">({t.code})</span>
                        </div>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold border"
                          style={{
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand-primary)',
                            borderColor: 'var(--brand-tint)',
                          }}
                        >
                          {t.checklist_item_count} documents • Rule Pack v{t.rule_pack_version}
                        </span>
                      </div>
                      <p className="text-xs mt-1.5" style={{ color: 'var(--text-2)' }}>
                        {t.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Step 3: Application Details */}
        {step === 3 && typeDetail && (
          <section
            className="rounded-lg border p-6 space-y-5"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold">Step 3: Application Details</h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-2)' }}>
                  {typeDetail.authority.short_code} • {typeDetail.name} ({typeDetail.code}) • Rule Pack v
                  {typeDetail.rule_pack_version} ({typeDetail.checklist_item_count} documents)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowChecklistPreview((v) => !v)}
                  className="rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  {showChecklistPreview ? 'Hide Checklist Preview' : 'Preview Checklist'}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Back
                </button>
              </div>
            </div>

            {showChecklistPreview && (
              <div
                className="rounded-lg border p-4 max-h-64 overflow-y-auto space-y-2"
                style={{ backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }}
              >
                <div className="text-xs font-bold">
                  Checklist Preview ({typeDetail.checklist.length} items)
                </div>
                {typeDetail.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="rounded border px-3 py-2 text-xs flex items-center justify-between gap-3"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <div>
                      <span className="font-mono mr-2" style={{ color: 'var(--text-muted)' }}>
                        {item.display_order}.
                      </span>
                      <span className="font-medium">{item.document_name}</span>
                      {item.condition && (
                        <span className="ml-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          ({item.condition})
                        </span>
                      )}
                    </div>
                    <RequirementBadge level={item.requirement_level} />
                  </div>
                ))}
              </div>
            )}

            <form noValidate onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label htmlFor="app-name" className="block text-xs font-semibold mb-1.5">
                  Application name <span style={{ color: 'var(--crit)' }}>*</span>
                </label>
                <input
                  id="app-name"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'app-name-error' : undefined}
                  value={appName}
                  onChange={(e) => {
                    setAppName(e.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        name: e.target.value.trim() ? null : 'Please enter an application name.',
                      }));
                    }
                  }}
                  placeholder="For example, TRL-2026-CT04 OncoVax"
                  className="w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
                  style={inputBorderStyle(Boolean(fieldErrors.name))}
                />
                <FieldError id="app-name-error" message={fieldErrors.name} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ALL_DETAIL_FIELDS.map((field) => {
                  const isReq = requiredFields.has(field);
                  const err = fieldErrors[field];
                  const isDate = field === 'target_submission_date';
                  return (
                    <div key={field}>
                      <label htmlFor={`detail-${field}`} className="block text-xs font-semibold mb-1.5">
                        {DETAIL_FIELD_LABELS[field]}
                        {isReq && <span style={{ color: 'var(--crit)' }}> *</span>}
                      </label>
                      <input
                        id={`detail-${field}`}
                        type={isDate ? 'date' : 'text'}
                        aria-invalid={Boolean(err)}
                        aria-describedby={err ? `detail-${field}-error` : undefined}
                        value={details[field]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDetails((prev) => ({ ...prev, [field]: val }));
                          if (err) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              [field]:
                                isReq && !val.trim()
                                  ? `Please enter ${DETAIL_FIELD_LABELS[field].toLowerCase()}.`
                                  : null,
                            }));
                          }
                        }}
                        className="w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
                        style={inputBorderStyle(Boolean(err))}
                      />
                      <FieldError id={`detail-${field}-error`} message={err} />
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 flex items-center justify-between gap-4">
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Authority and approval type cannot be changed after creation.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {submitting ? 'Creating Application...' : 'Create Application'}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </AppShell>
  );
}
