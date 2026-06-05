'use client';

import Link from 'next/link';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';
import { formatPercent } from './report-helpers';

type ExecutiveReportProps = ScrumReportWorkspaceData;

export function ExecutiveReport({
  projectId,
  workspace,
  velocityReport,
  burndownReport
}: ExecutiveReportProps) {
  const activeSprint = workspace.activeSprint;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Backlog" value={workspace.dashboard.backlogStories} hint="Stories not yet completed" tone="neutral" />
        <StatCard label="Done stories" value={workspace.dashboard.doneStories} hint="Completed project stories" tone="success" />
        <StatCard label="Blocked tasks" value={workspace.dashboard.blockedTasks} hint="Current blocker count" tone="warning" />
        <StatCard
          label="Predictability"
          value={velocityReport ? formatPercent(velocityReport.velocity.predictability) : '0%'}
          hint="Completed points vs committed points"
          tone="brand"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <SectionCard title="Current sprint" description="Health snapshot for the active sprint commitment.">
          {activeSprint ? (
            <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
              <p className="text-base font-semibold text-slate-900">{activeSprint.name}</p>
              <p>{activeSprint.goal || 'No sprint goal recorded yet.'}</p>
              <p>
                {formatDisplayDate(activeSprint.startDate)} to {formatDisplayDate(activeSprint.endDate)}
              </p>
              <p>
                {activeSprint.completedPoints}/{activeSprint.committedPoints} points completed
              </p>
              <p>{Math.round(activeSprint.capacityHours)} capacity hours</p>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">No active sprint is running for this project yet.</p>
          )}
        </SectionCard>

        <SectionCard title="Quick actions" description="Jump from reporting to the most common project workspaces.">
          <div className="grid gap-3 md:grid-cols-3">
            <Link className="btn-secondary w-full" href={`/ess/projects/${projectId}`}>
              Open workspace
            </Link>
            <Link className="btn-secondary w-full" href={`/ess/projects/${projectId}/board`}>
              Open board
            </Link>
            <Link className="btn-secondary w-full" href={`/ess/projects/${projectId}/sprints`}>
              Open sprints
            </Link>
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <SectionCard title="Velocity snapshot" description="Recent completed sprint delivery trend.">
          {velocityReport?.velocity.history.length ? (
            <div className="space-y-3">
              {velocityReport.velocity.history.map((entry) => (
                <div key={entry.sprintId} className="rounded-2xl bg-slate-50 p-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-900">{entry.name}</p>
                    <p className="text-[color:var(--text-muted)]">{entry.completionRate}% delivered</p>
                  </div>
                  <p className="mt-2 text-[color:var(--text-muted)]">
                    {entry.completedPoints}/{entry.committedPoints} points
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Velocity appears after completed sprints are available.
            </p>
          )}
        </SectionCard>

        <SectionCard title="Burndown snapshot" description="Active sprint remaining scope trend.">
          {burndownReport ? (
            <div className="space-y-3">
              {burndownReport.burndown.points.map((point) => (
                <div key={point.date} className="grid grid-cols-[8rem_1fr_1fr] gap-3 text-sm">
                  <span className="text-[color:var(--text-muted)]">{point.date}</span>
                  <div className="rounded-full bg-slate-100 px-3 py-2">Ideal: {point.idealRemaining}</div>
                  <div className="rounded-full bg-[color:var(--brand-soft)] px-3 py-2 text-[color:var(--brand-deep)]">
                    Actual: {point.actualRemaining}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Burndown becomes available when the project has an active or selected sprint report context.
            </p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
