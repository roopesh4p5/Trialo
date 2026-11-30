export type UserRole = 'administrator' | 'cro_user' | 'reviewer' | 'viewer';
export type ActiveStatus = 'active' | 'inactive';
export type ApplicationStatus = 'in_progress' | 'ready' | 'archived';
export type RequirementLevel = 'mandatory' | 'conditional';
export type AnalysisStatus = 'queued' | 'running' | 'completed' | 'failed';
export type FindingGroup = 'missing_part' | 'issue';
export type FindingStatus = 'open' | 'resolved' | 'not_applicable' | 'dismissed';
export type Severity = 'critical' | 'major' | 'minor';
export type GapRuleKind = 'expected_content' | 'quality_check';
export type RuleOutcome = 'met' | 'not_met' | 'could_not_assess';

export type ItemStatus =
  | 'not_uploaded'
  | 'uploaded'
  | 'analysing'
  | 'gaps_found'
  | 'no_gaps_found'
  | 'in_review'
  | 'ready'
  | 'not_applicable'
  | 'analysis_failed';

export type DetailField =
  | 'product_name'
  | 'sponsor_name'
  | 'protocol_number'
  | 'protocol_version_and_date'
  | 'trial_phase'
  | 'target_submission_date';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface UserRef {
  id: string;
  full_name: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export interface ValidationFieldError {
  field: string;
  message: string;
  type: string;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: {
      fields?: ValidationFieldError[];
      [key: string]: unknown;
    };
  };
}

export interface PageResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AuthorityOut {
  id: string;
  name: string;
  short_code: string;
  country: string;
  status: ActiveStatus;
}

export interface AuthorityRef {
  id: string;
  name: string;
  short_code: string;
}

export interface ApprovalTypeSummary {
  id: string;
  authority_id: string;
  name: string;
  code: string;
  description: string;
  rule_pack_version: number;
  checklist_item_count: number;
}

export interface ApprovalTypeRef {
  id: string;
  name: string;
  code: string;
}

export interface ChecklistItemPreview {
  id: string;
  display_order: number;
  document_name: string;
  requirement_level: RequirementLevel;
  condition: string | null;
  allows_multiple: boolean;
  guidance: string;
  document_description: string;
}

export interface ApprovalTypeDetail extends ApprovalTypeSummary {
  authority: AuthorityOut;
  required_detail_fields: DetailField[];
  checklist: ChecklistItemPreview[];
}

export interface SeverityCounts {
  critical: number;
  major: number;
  minor: number;
}

export interface RulePackRef {
  id: string;
  version: number;
}

export interface CurrentVersion {
  id: string;
  version_number: number;
  file_name: string;
  uploaded_at: string;
}

export interface ApplicationSummary {
  id: string;
  name: string;
  status: ApplicationStatus;
  authority: AuthorityRef;
  approval_type: ApprovalTypeRef;
  readiness: number;
  open_findings: SeverityCounts;
  created_at: string;
  last_activity_at: string;
  product_name: string | null;
  sponsor_name: string | null;
  protocol_number: string | null;
  protocol_version_and_date: string | null;
  trial_phase: string | null;
  target_submission_date: string | null;
}

export interface ApplicationItemOut {
  id: string;
  checklist_item_id: string;
  display_order: number;
  document_name: string;
  requirement_level: RequirementLevel;
  condition: string | null;
  allows_multiple: boolean;
  guidance: string;
  label: string | null;
  status: ItemStatus;
  not_applicable_reason: string | null;
  current_version: CurrentVersion | null;
  latest_analysis_id: string | null;
  last_analysed_at: string | null;
  open_findings: SeverityCounts;
}

export interface ActivityOut {
  at: string;
  actor: UserRef | null;
  action: string;
  object_type: string;
  object_id: string | null;
}

export interface ApplicationDetail extends ApplicationSummary {
  rule_pack_version: RulePackRef;
  newer_rule_pack_version: number | null;
  created_by: UserRef;
  items: ApplicationItemOut[];
  recent_activity: ActivityOut[];
}

export interface ApplicationCreate {
  name: string;
  approval_type_id: string;
  product_name?: string | null;
  sponsor_name?: string | null;
  protocol_number?: string | null;
  protocol_version_and_date?: string | null;
  trial_phase?: string | null;
  target_submission_date?: string | null;
}

export interface DocumentVersionOut {
  id: string;
  application_item_id: string;
  version_number: number;
  file_name: string;
  size_bytes: number;
  page_count: number;
  sha256: string;
  uploader: UserRef;
  uploaded_at: string;
}

export interface RuleRef {
  id: string;
  name: string;
  kind: GapRuleKind;
  severity: Severity;
  citation: string | null;
}

export interface RuleAssessmentOut {
  rule: RuleRef;
  outcome: RuleOutcome;
  reason: string;
}

export interface AnalysisOut {
  id: string;
  status: AnalysisStatus;
  application_id: string;
  application_item_id: string;
  document_version_id: string;
  version_number: number;
  requested_at: string;
  started_at: string | null;
  finished_at: string | null;
  expected_document_type: string;
  detected_document_type: string | null;
  document_type_confidence: number | null;
  matches_expected_type: boolean | null;
  confidence_threshold: number;
  wrong_document_warning: boolean;
  findings_by_severity: SeverityCounts;
  rule_assessments: RuleAssessmentOut[];
  model_id: string;
  prompt_version: string;
  input_tokens: number | null;
  output_tokens: number | null;
  error_code: string | null;
  error_message: string | null;
  source: 'ai';
}

export interface FindingOut {
  id: string;
  analysis_id: string;
  document_version_id: string;
  application_id: string;
  rule: RuleRef;
  group: FindingGroup;
  title: string;
  severity: Severity;
  explanation: string;
  pages: number[];
  suggested_action: string;
  citation: string | null;
  status: FindingStatus;
  is_new: boolean;
  created_at: string;
  source: 'ai';
}

export const ROLE_LABELS: Record<UserRole, string> = {
  administrator: 'Administrator',
  cro_user: 'CRO User',
  reviewer: 'Reviewer',
  viewer: 'Viewer',
};

export const DETAIL_FIELD_LABELS: Record<DetailField, string> = {
  product_name: 'Product name',
  sponsor_name: 'Sponsor name',
  protocol_number: 'Protocol number',
  protocol_version_and_date: 'Protocol version and date',
  trial_phase: 'Trial phase',
  target_submission_date: 'Target submission date',
};
