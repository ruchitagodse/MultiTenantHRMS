'use client';

import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';

type BurndownReportViewProps = ScrumReportWorkspaceData;

export function BurndownReportView({ workspace, burndownReport }: BurndownReportViewProps) {
  const activeSprint = workspace.activeSprint;

  if (!activeSprint || !burndownReport) {
    return (
      <SectionCard title="Burndown" description="Ideal versus actual remaining scope through the sprint.">
        <p className="text-sm text-[color:var(--text-muted)]">
          Burndown data is available only when the project has an active sprint report context.
        </p>
      </SectionCard>
    );
  }

  const points = burndownReport.burndown.points;

  if (points.length === 0) {
    return (
      <SectionCard title="Burndown" description="Ideal versus actual remaining scope through the sprint.">
        <p className="text-sm text-[color:var(--text-muted)]">
          Burndown checkpoints have not been recorded yet for this sprint.
        </p>
      </SectionCard>
    );
  }

  const latestPoint = points[points.length - 1];
  const initialPoint = points[0];
  const scopeDelta = Number((latestPoint.actualRemaining - latestPoint.idealRemaining).toFixed(2));
  const deliveryPercent =
    burndownReport.burndown.committedPoints > 0
      ? Number(
          (
            (burndownReport.burndown.completedPoints / burndownReport.burndown.committedPoints) *
            100
          ).toFixed(1)
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Planned"
          value={burndownReport.burndown.committedPoints}
          hint="Committed sprint points at start"
          tone="brand"
        />
        <StatCard
          label="Completed"
          value={burndownReport.burndown.completedPoints}
          hint="Points completed so far"
          tone="success"
        />
        <StatCard
          label="Remaining"
          value={latestPoint.actualRemaining}
          hint="Actual remaining points in the latest burndown point"
          tone="neutral"
        />
        <StatCard
          label="Delivered"
          value={`${String(deliveryPercent)}%`}
          hint="Completed points vs committed sprint scope"
          tone="warning"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <SectionCard
          title="Sprint burndown summary"
          description="Dates, goal, and current burndown position for the active sprint."
        >
          <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
            <p className="text-base font-semibold text-slate-900">{burndownReport.sprint.name}</p>
            <p>{burndownReport.sprint.goal || 'No sprint goal recorded yet.'}</p>
            <p>
              {formatDisplayDate(burndownReport.sprint.startDate)} to{' '}
              {formatDisplayDate(burndownReport.sprint.endDate)}
            </p>
            <p>
              Started at {initialPoint.actualRemaining} points and is now at {latestPoint.actualRemaining} points remaining.
            </p>
            <p>
              Variance from ideal today: {scopeDelta > 0 ? '+' : ''}
              {scopeDelta} points
            </p>
          </div>
        </SectionCard>

        <SectionCard title="Latest signal" description="Most recent daily burndown checkpoint.">
          <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
            <p>
              <span className="font-semibold text-slate-900">Date:</span> {latestPoint.date}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Ideal remaining:</span>{' '}
              {latestPoint.idealRemaining}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Actual remaining:</span>{' '}
              {latestPoint.actualRemaining}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Interpretation:</span>{' '}
              {scopeDelta <= 0
                ? 'Current actual line is at or ahead of the ideal trend.'
                : 'Current actual line is behind the ideal trend and needs recovery.'}
            </p>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Daily burndown points"
        description="Ideal versus actual remaining scope for each sprint day."
      >
        <div className="space-y-3">
          {burndownReport.burndown.points.map((point) => {
            const variance = Number((point.actualRemaining - point.idealRemaining).toFixed(2));
            return (
              <div
                key={point.date}
                className="grid gap-3 rounded-2xl bg-slate-50 p-3 text-sm md:grid-cols-[8rem_1fr_1fr_1fr]"
              >
                <span className="text-[color:var(--text-muted)]">{point.date}</span>
                <div className="rounded-full bg-white px-3 py-2">Ideal: {point.idealRemaining}</div>
                <div className="rounded-full bg-white px-3 py-2">Actual: {point.actualRemaining}</div>
                <div className="rounded-full bg-[color:var(--brand-soft)] px-3 py-2 text-[color:var(--brand-deep)]">
                  Variance: {variance > 0 ? '+' : ''}
                  {variance}
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
