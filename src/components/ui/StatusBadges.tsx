import React from 'react';
import type {
  AnalysisStatus,
  ApplicationStatus,
  FindingGroup,
  FindingStatus,
  ItemStatus,
  RequirementLevel,
  RuleOutcome,
  Severity,
  SeverityCounts,
} from '@/types/api';

const APP_STATUS_STYLES: Record<
  ApplicationStatus,
  { label: string; bg: string; color: string; border: string }
> = {
  in_progress: {
    label: 'In progress',
    bg: 'var(--min-bg)',
    color: 'var(--min-text)',
    border: 'var(--min-bd)',
  },
  ready: {
    label: 'Ready',
    bg: 'var(--ok-bg)',
    color: 'var(--ok-text)',
    border: 'var(--ok-bd)',
  },
  archived: {
    label: 'Archived',
    bg: 'var(--surface-2)',
    color: 'var(--text-2)',
    border: 'var(--border-strong)',
  },
};

const ITEM_STATUS_STYLES: Record<
  ItemStatus,
  { label: string; bg: string; color: string; border: string }
> = {
  not_uploaded: {
    label: 'Not uploaded',
    bg: 'var(--surface-2)',
    color: 'var(--text-2)',
    border: 'var(--border-strong)',
  },
  uploaded: {
    label: 'Uploaded',
    bg: 'var(--min-bg)',
    color: 'var(--min-text)',
    border: 'var(--min-bd)',
  },
  analysing: {
    label: 'Analysing',
    bg: 'var(--maj-bg)',
    color: 'var(--maj-text)',
    border: 'var(--maj-bd)',
  },
  gaps_found: {
    label: 'Gaps found',
    bg: 'var(--crit-bg)',
    color: 'var(--crit-text)',
    border: 'var(--crit-bd)',
  },
  no_gaps_found: {
    label: 'No gaps found',
    bg: 'var(--brand-soft)',
    color: 'var(--brand-primary)',
    border: 'var(--brand-tint)',
  },
  in_review: {
    label: 'In review',
    bg: 'var(--min-bg)',
    color: 'var(--min-text)',
    border: 'var(--min-bd)',
  },
  ready: {
    label: 'Ready',
    bg: 'var(--ok-bg)',
    color: 'var(--ok-text)',
    border: 'var(--ok-bd)',
  },
  not_applicable: {
    label: 'Not applicable',
    bg: 'var(--surface-2)',
    color: 'var(--text-muted)',
    border: 'var(--border-strong)',
  },
  analysis_failed: {
    label: 'Analysis failed',
    bg: 'var(--crit-bg)',
    color: 'var(--crit-text)',
    border: 'var(--crit-bd)',
  },
};

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const s = APP_STATUS_STYLES[status];
  return (
    <span
      className="inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  );
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const s = ITEM_STATUS_STYLES[status];
  return (
    <span
      className="inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  );
}

export function RequirementBadge({ level }: { level: RequirementLevel }) {
  if (level === 'conditional') {
    return (
      <span
        className="inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
        style={{
          backgroundColor: 'var(--min-bg)',
          color: 'var(--min-text)',
          borderColor: 'var(--min-bd)',
        }}
      >
        Conditional
      </span>
    );
  }
  return (
    <span
      className="inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
      style={{
        backgroundColor: 'var(--surface-2)',
        color: 'var(--text-2)',
        borderColor: 'var(--border-strong)',
      }}
    >
      Mandatory
    </span>
  );
}

export function SeveritySummaryPills({ counts }: { counts: SeverityCounts }) {
  const total = counts.critical + counts.major + counts.minor;
  if (total === 0) {
    return (
      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
        0 open
      </span>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      {counts.critical > 0 && (
        <span
          className="inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
          style={{
            backgroundColor: 'var(--crit-bg)',
            color: 'var(--crit-text)',
            borderColor: 'var(--crit-bd)',
          }}
        >
          {counts.critical} Critical
        </span>
      )}
      {counts.major > 0 && (
        <span
          className="inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
          style={{
            backgroundColor: 'var(--maj-bg)',
            color: 'var(--maj-text)',
            borderColor: 'var(--maj-bd)',
          }}
        >
          {counts.major} Major
        </span>
      )}
      {counts.minor > 0 && (
        <span
          className="inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap"
          style={{
            backgroundColor: 'var(--min-bg)',
            color: 'var(--min-text)',
            borderColor: 'var(--min-bd)',
          }}
        >
          {counts.minor} Minor
        </span>
      )}
    </div>
  );
}

export function formatUtcDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function AnalysisStatusBadge({ status }: { status: AnalysisStatus }) {
  const map: Record<AnalysisStatus, { label: string; bg: string; color: string; border: string }> = {
    queued: {
      label: 'Queued',
      bg: 'var(--surface-2)',
      color: 'var(--text-2)',
      border: 'var(--border-strong)',
    },
    running: {
      label: 'Running',
      bg: 'var(--maj-bg)',
      color: 'var(--maj-text)',
      border: 'var(--maj-bd)',
    },
    completed: {
      label: 'Completed',
      bg: 'var(--ok-bg)',
      color: 'var(--ok-text)',
      border: 'var(--ok-bd)',
    },
    failed: {
      label: 'Failed',
      bg: 'var(--crit-bg)',
      color: 'var(--crit-text)',
      border: 'var(--crit-bd)',
    },
  };
  const s = map[status];
  return (
    <span
      className="inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const map: Record<Severity, { label: string; bg: string; color: string; border: string }> = {
    critical: {
      label: 'Critical',
      bg: 'var(--crit-bg)',
      color: 'var(--crit-text)',
      border: 'var(--crit-bd)',
    },
    major: {
      label: 'Major',
      bg: 'var(--maj-bg)',
      color: 'var(--maj-text)',
      border: 'var(--maj-bd)',
    },
    minor: {
      label: 'Minor',
      bg: 'var(--min-bg)',
      color: 'var(--min-text)',
      border: 'var(--min-bd)',
    },
  };
  const s = map[severity];
  return (
    <span
      className="inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  );
}

export function FindingGroupBadge({ group }: { group: FindingGroup }) {
  return (
    <span
      className="inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap"
      style={{
        backgroundColor: 'var(--surface-2)',
        color: 'var(--text-2)',
        borderColor: 'var(--border-strong)',
      }}
    >
      {group === 'missing_part' ? 'Missing part' : 'Issue'}
    </span>
  );
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  const map: Record<FindingStatus, { label: string; bg: string; color: string; border: string }> = {
    open: {
      label: 'Open',
      bg: 'var(--min-bg)',
      color: 'var(--min-text)',
      border: 'var(--min-bd)',
    },
    resolved: {
      label: 'Resolved',
      bg: 'var(--ok-bg)',
      color: 'var(--ok-text)',
      border: 'var(--ok-bd)',
    },
    not_applicable: {
      label: 'Not applicable',
      bg: 'var(--surface-2)',
      color: 'var(--text-2)',
      border: 'var(--border-strong)',
    },
    dismissed: {
      label: 'Dismissed',
      bg: 'var(--surface-2)',
      color: 'var(--text-muted)',
      border: 'var(--border-strong)',
    },
  };
  const s = map[status];
  return (
    <span
      className="inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  );
}

export function RuleOutcomeBadge({ outcome }: { outcome: RuleOutcome }) {
  const map: Record<RuleOutcome, { label: string; bg: string; color: string; border: string }> = {
    met: {
      label: 'Met',
      bg: 'var(--ok-bg)',
      color: 'var(--ok-text)',
      border: 'var(--ok-bd)',
    },
    not_met: {
      label: 'Not met',
      bg: 'var(--crit-bg)',
      color: 'var(--crit-text)',
      border: 'var(--crit-bd)',
    },
    could_not_assess: {
      label: 'Could not assess',
      bg: 'var(--maj-bg)',
      color: 'var(--maj-text)',
      border: 'var(--maj-bd)',
    },
  };
  const s = map[outcome];
  return (
    <span
      className="inline-block rounded-full border px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: s.bg, color: s.color, borderColor: s.border }}
    >
      {s.label}
    </span>
  );
}
