import { apiFetch, apiFetchBlob } from '@/lib/api';
import type {
  AnalysisOut,
  ApplicationCreate,
  ApplicationDetail,
  ApplicationStatus,
  ApplicationSummary,
  ApprovalTypeDetail,
  ApprovalTypeSummary,
  AuthorityOut,
  DocumentVersionOut,
  FindingGroup,
  FindingOut,
  FindingStatus,
  PageResponse,
  Severity,
} from '@/types/api';

export interface ListApplicationsParams {
  q?: string;
  authority_id?: string;
  approval_type_id?: string;
  status?: ApplicationStatus;
  sort?: 'last_activity' | 'readiness' | 'target_submission_date';
  order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function listAuthorities(page = 1, pageSize = 100) {
  return apiFetch<PageResponse<AuthorityOut>>(
    `/authorities${buildQuery({ page, page_size: pageSize })}`
  );
}

export function listApprovalTypes(authorityId: string, page = 1, pageSize = 100) {
  return apiFetch<PageResponse<ApprovalTypeSummary>>(
    `/authorities/${authorityId}/approval-types${buildQuery({ page, page_size: pageSize })}`
  );
}

export function getApprovalTypeDetail(approvalTypeId: string) {
  return apiFetch<ApprovalTypeDetail>(`/approval-types/${approvalTypeId}`);
}

export function listApplications(params: ListApplicationsParams = {}) {
  return apiFetch<PageResponse<ApplicationSummary>>(
    `/applications${buildQuery({
      q: params.q,
      authority_id: params.authority_id,
      approval_type_id: params.approval_type_id,
      status: params.status,
      sort: params.sort,
      order: params.order,
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    })}`
  );
}

export function createApplication(payload: ApplicationCreate) {
  return apiFetch<ApplicationDetail>('/applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getApplicationDetail(applicationId: string) {
  return apiFetch<ApplicationDetail>(`/applications/${applicationId}`);
}

export function uploadChecklistDocument(
  applicationId: string,
  itemId: string,
  options: {
    file: File;
    replace_ready?: boolean;
    allow_duplicate?: boolean;
  }
) {
  const form = new FormData();
  form.append('file', options.file);
  if (options.replace_ready) {
    form.append('replace_ready', 'true');
  }
  if (options.allow_duplicate) {
    form.append('allow_duplicate', 'true');
  }

  return apiFetch<DocumentVersionOut>(
    `/applications/${applicationId}/items/${itemId}/documents`,
    {
      method: 'POST',
      body: form,
    }
  );
}

export function fetchDocumentFileBlob(versionId: string) {
  return apiFetchBlob(`/document-versions/${versionId}/file`);
}

export function startDocumentAnalysis(versionId: string) {
  return apiFetch<AnalysisOut>(`/document-versions/${versionId}/analyses`, {
    method: 'POST',
  });
}

export function getAnalysis(analysisId: string) {
  return apiFetch<AnalysisOut>(`/analyses/${analysisId}`);
}

export interface ListFindingsParams {
  group?: FindingGroup;
  severity?: Severity;
  status?: FindingStatus;
  sort?: 'severity' | 'page';
  page?: number;
  page_size?: number;
}

export function listAnalysisFindings(
  analysisId: string,
  params: ListFindingsParams = {}
) {
  return apiFetch<PageResponse<FindingOut>>(
    `/analyses/${analysisId}/findings${buildQuery({
      group: params.group,
      severity: params.severity,
      status: params.status,
      sort: params.sort ?? 'severity',
      page: params.page ?? 1,
      page_size: params.page_size ?? 20,
    })}`
  );
}
