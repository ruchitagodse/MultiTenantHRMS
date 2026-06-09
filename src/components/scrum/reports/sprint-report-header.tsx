'use client';

import { formatDisplayDate } from '@/shared/config/date-display';
import type { Sprint } from '../workspace/scrum-workspace.types';

type SprintReportHeaderProps = {
  reportLabel: string;
  sprint: Sprint;
  badge?: {
    label: string;
    className: string;
  } | null;
  description?: string | null;
};

export function SprintReportHeader({
  reportLabel,
  sprint,
  badge,
  description
}: SprintReportHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 rounded-[28px] border border-slate-200 bg-white px-6 py-5">
      <div className="space-y-2">
        <p className="section-label">
          Sprint {sprint.sprintNumber} · {reportLabel}
        </p>
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            {sprint.name}
          </h2>
          <p className="text-sm text-[color:var(--text-muted)]">
            {formatDisplayDate(sprint.startDate)} to {formatDisplayDate(sprint.endDate)}
          </p>
          {description ? (
            <p className="text-sm text-[color:var(--text-muted)]">{description}</p>
          ) : null}
        </div>
      </div>

      {badge ? (
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
          {badge.label}
        </span>
      ) : null}
    </div>
  );
}
