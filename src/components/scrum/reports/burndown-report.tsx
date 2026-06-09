'use client';

import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';
import { BurndownChart } from './burndown-chart';
import { SprintReportHeader } from './sprint-report-header';

type BurndownReportViewProps = ScrumReportWorkspaceData;

export function BurndownReportView({
  workspace,
  burndownReport,
  selectedSprint
}: BurndownReportViewProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Burndown"
        description="Ideal versus actual remaining scope through the sprint."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review burndown.
        </p>
      </SectionCard>
    );
  }

  if (!burndownReport || burndownReport.sprint.id !== sprint.id) {
    return (
      <div className="space-y-6">
        <SprintReportHeader
          reportLabel="Burndown"
          sprint={sprint}
          description={sprint.goal || 'No sprint goal recorded yet.'}
          badge={{ label: 'Waiting for data', className: 'bg-slate-100 text-slate-700' }}
        />
        <SectionCard
          title="Burndown unavailable"
          description="Ideal versus actual remaining scope through the sprint."
        >
          <p className="text-sm text-[color:var(--text-muted)]">
            Burndown data is not available for this sprint yet.
          </p>
        </SectionCard>
      </div>
    );
  }

  const sprintStories = workspace.stories.filter((story) => story.sprintId === sprint.id);
  const sprintStoryKeys = new Set(sprintStories.map((story) => story.storyKey));
  const sprintTasks = workspace.tasks.filter((task) => {
    const storyKey = task.story?.storyKey ?? '';
    return Boolean(storyKey && sprintStoryKeys.has(storyKey));
  });
  const points = burndownReport.burndown.points;
  const latestPoint = points.at(-1);
  const scopeDelta = latestPoint
    ? Number((latestPoint.actualRemaining - latestPoint.idealRemaining).toFixed(2))
    : 0;
  const deliveryPercent =
    burndownReport.burndown.committedPoints > 0
      ? Number(
          (
            (burndownReport.burndown.completedPoints /
              burndownReport.burndown.committedPoints) *
            100
          ).toFixed(1)
        )
      : 0;
  const totalBurned = Math.max(
    0,
    burndownReport.burndown.committedPoints - (latestPoint?.actualRemaining ?? 0)
  );
  const changeTrend =
    points.length >= 2
      ? Number(
          (
            (latestPoint?.actualRemaining ?? 0) -
            (points[points.length - 2]?.actualRemaining ?? 0)
          ).toFixed(2)
        )
      : 0;
  const gapToneClass =
    scopeDelta > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700';
  const tableBadgeClass =
    scopeDelta > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700';
  const gapWidening =
    points.length >= 2 &&
    latestPoint &&
    points[points.length - 2] &&
    latestPoint.actualRemaining - latestPoint.idealRemaining >
      points[points.length - 2].actualRemaining - points[points.length - 2].idealRemaining;
  const assignedRemainingHours = sprintTasks.reduce(
    (sum, task) => sum + task.remainingEstimateHours,
    0
  );
  const idleCapacityHours = Math.max(
    0,
    Math.round(sprint.capacityHours - assignedRemainingHours)
  );

  return (
    <div className="space-y-6">
      <SprintReportHeader
        reportLabel="Burndown"
        sprint={sprint}
        description={sprint.goal || 'No sprint goal recorded yet.'}
        badge={{
          label: `Variance ${scopeDelta > 0 ? '+' : ''}${String(scopeDelta)} pts`,
          className: gapToneClass
        }}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Planned"
          value={burndownReport.burndown.committedPoints}
          hint="Committed at start"
          tone="brand"
        />
        <StatCard
          label="Burned Down"
          value={totalBurned}
          hint="Points burned"
          tone={totalBurned > 0 ? 'success' : 'warning'}
        />
        <StatCard
          label="Remaining"
          value={latestPoint ? latestPoint.actualRemaining : 0}
          hint={changeTrend === 0 ? 'Unchanged' : changeTrend < 0 ? 'Burning down' : 'Scope increased'}
          tone={latestPoint?.actualRemaining === 0 ? 'success' : 'neutral'}
        />
        <StatCard
          label="Completion"
          value={`${String(deliveryPercent)}%`}
          hint="Vs committed"
          tone={deliveryPercent >= 80 ? 'success' : 'warning'}
        />
      </div>

      <SectionCard
        title="Burndown — ideal vs actual"
        description="Current sprint trend with plain-language interpretation below the chart."
        actions={
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${gapToneClass}`}>
            {scopeDelta > 0
              ? `+${String(scopeDelta)} variance`
              : `${String(Math.abs(scopeDelta))} ahead`}
          </span>
        }
        >
        <div className="space-y-4">
          <BurndownChart points={points} showHeaderCopy={false} />
          <div className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <p className="font-semibold">
              By {formatDisplayDate(latestPoint?.date ?? sprint.endDate)} the sprint should be at{' '}
              {latestPoint?.idealRemaining ?? 0} pts but sits at {latestPoint?.actualRemaining ?? 0}.
            </p>
            <p className="mt-2">
              {scopeDelta > 0
                ? `The gap widens daily${gapWidening ? '' : ' and remains elevated'}; recovery requires reassigning the idle ${String(idleCapacityHours)}h work capacity immediately.`
                : 'The sprint is holding at or ahead of the expected burndown pace.'}
            </p>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Daily burndown points"
        description="Per-day ideal versus actual remaining scope. The chart above is the at-a-glance view; expand for the day-by-day breakdown."
        actions={
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tableBadgeClass}`}>
            {gapWidening ? 'Widening gap' : scopeDelta > 0 ? 'Off track' : 'On track'}
          </span>
        }
      >
        <details className="group">
          <summary className="cursor-pointer select-none text-sm font-semibold text-slate-900 marker:text-[color:var(--text-soft)]">
            Show day-by-day breakdown ({points.length} day{points.length === 1 ? '' : 's'})
          </summary>
          <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-sky-700">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-300" />
              Ideal
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-rose-100 bg-rose-50 px-3 py-1 text-rose-700">
              <span className="h-2.5 w-2.5 rounded-full border border-rose-500" />
              Actual
            </span>
            <span className="text-[color:var(--text-muted)] normal-case tracking-normal">
              Blue shows the planned remaining scope for that day; the pink outline shows what actually remained.
            </span>
          </div>
          <div className="grid gap-3 px-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)] md:grid-cols-[7rem_minmax(0,1fr)_4rem_4.5rem]">
            <span>Date</span>
            <span>Ideal vs actual</span>
            <span className="text-right">Actual</span>
            <span className="text-right">Variance</span>
          </div>
          {points.map((point) => {
            const variance = Number((point.actualRemaining - point.idealRemaining).toFixed(2));
            const idealWidth =
              burndownReport.burndown.committedPoints > 0
                ? Math.max((point.idealRemaining / burndownReport.burndown.committedPoints) * 100, point.idealRemaining > 0 ? 3 : 0)
                : 0;
            const actualWidth =
              burndownReport.burndown.committedPoints > 0
                ? Math.max((point.actualRemaining / burndownReport.burndown.committedPoints) * 100, point.actualRemaining > 0 ? 3 : 0)
                : 0;

            return (
              <div
                key={point.date}
                className="grid items-center gap-3 rounded-2xl border border-slate-100 px-4 py-3 text-sm md:grid-cols-[7rem_minmax(0,1fr)_4rem_4.5rem]"
              >
                <span className="font-medium text-slate-900">
                  {formatDisplayDate(point.date)}
                </span>
                <div className="relative h-5">
                  <div className="absolute inset-y-1 left-0 right-0 rounded-full border border-rose-400/70 bg-white" />
                  <div
                    className="absolute inset-y-1 left-0 rounded-full bg-sky-300"
                    style={{ width: `${String(idealWidth)}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full border border-rose-500"
                    style={{ width: `${String(actualWidth)}%` }}
                  />
                </div>
                <span className="text-right font-medium text-slate-900">{point.actualRemaining}</span>
                <span className={`text-right font-semibold ${variance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {variance > 0 ? '+' : ''}
                  {variance.toFixed(2)}
                </span>
              </div>
            );
          })}
          </div>
        </details>
      </SectionCard>
    </div>
  );
}
