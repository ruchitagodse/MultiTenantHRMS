'use client';

import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';
import { SprintReportHeader } from './sprint-report-header';

type SprintHealthReportProps = ScrumReportWorkspaceData;

type HealthSignal = {
  message: string;
  tone: 'good' | 'warning' | 'critical';
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const startOfDayUtc = (value: string) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Number.NaN);
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const formatSignedPoints = (value: number) =>
  `${value > 0 ? '+' : ''}${String(Number(value.toFixed(1)))} pts`;

const getHealthTone = (
  completionPercent: number,
  gap: number,
  blockedCount: number
): 'success' | 'warning' | 'neutral' => {
  if (gap > 0 || blockedCount > 0 || completionPercent < 50) {
    return 'warning';
  }

  if (completionPercent >= 80) {
    return 'success';
  }

  return 'neutral';
};

const getBadge = (
  gap: number,
  blockedCount: number,
  completionPercent: number
) => {
  if (gap > 0 || blockedCount >= 3 || completionPercent < 25) {
    return {
      label: 'Critical',
      className: 'bg-rose-50 text-rose-700'
    };
  }

  if (blockedCount > 0 || completionPercent < 60) {
    return {
      label: 'At risk',
      className: 'bg-amber-50 text-amber-700'
    };
  }

  return {
    label: 'Healthy',
    className: 'bg-emerald-50 text-emerald-700'
  };
};

export function SprintHealthReport({
  workspace,
  burndownReport,
  selectedSprint
}: SprintHealthReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Sprint Health"
        description="Current sprint commitment, progress, and blockers."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review sprint health.
        </p>
      </SectionCard>
    );
  }

  const sprintStories = workspace.stories.filter((story) => story.sprintId === sprint.id);
  const sprintStoryKeys = new Set(sprintStories.map((story) => story.storyKey));
  const sprintTasks = workspace.tasks.filter((task) => {
    const storyKey = task.story?.storyKey ?? '';
    return Boolean(storyKey && sprintStoryKeys.has(storyKey));
  });
  const blockedTasks = sprintTasks.filter((task) => task.isBlocked || task.status === 'blocked');
  const remainingHours = sprintTasks.reduce((total, task) => total + task.remainingEstimateHours, 0);
  const completionPercent =
    sprint.committedPoints > 0
      ? Number(((sprint.completedPoints / sprint.committedPoints) * 100).toFixed(1))
      : 0;

  const sprintStart = startOfDayUtc(sprint.startDate);
  const sprintEnd = startOfDayUtc(sprint.endDate);
  const today = startOfDayUtc(new Date().toISOString().slice(0, 10));
  const hasValidSprintDates =
    !Number.isNaN(sprintStart.getTime()) && !Number.isNaN(sprintEnd.getTime());
  const totalDays = hasValidSprintDates
    ? Math.max(1, Math.floor((sprintEnd.getTime() - sprintStart.getTime()) / MS_PER_DAY) + 1)
    : 1;
  const effectiveToday = sprint.status === 'completed' ? sprintEnd : today;
  const elapsedDays = clamp(
    Math.floor((effectiveToday.getTime() - sprintStart.getTime()) / MS_PER_DAY) + 1,
    0,
    totalDays
  );
  const daysLeft = sprint.status === 'completed' ? 0 : Math.max(0, totalDays - elapsedDays);
  const expectedByNow =
    sprint.committedPoints > 0
      ? Number(((sprint.committedPoints * elapsedDays) / totalDays).toFixed(1))
      : 0;
  const burndownPoints =
    burndownReport?.sprint.id === sprint.id ? burndownReport.burndown.points : [];
  const latestPoint = burndownPoints.at(-1);
  const gap = latestPoint
    ? Number((latestPoint.actualRemaining - latestPoint.idealRemaining).toFixed(1))
    : Number(
        (
          sprint.committedPoints -
          expectedByNow -
          (sprint.committedPoints - sprint.completedPoints)
        ).toFixed(1)
      );
  const remainingPoints = latestPoint
    ? latestPoint.actualRemaining
    : Math.max(0, sprint.committedPoints - sprint.completedPoints);
  const recentDeviation = burndownPoints.slice(-5);
  const memberLoad = workspace.members.map((member) => {
    const memberTasks = sprintTasks.filter((task) => task.assigneeProjectMemberId === member.id);

    return {
      id: member.id,
      displayName: member.employee.displayName,
      taskCount: memberTasks.length,
      remainingHours: memberTasks.reduce((total, task) => total + task.remainingEstimateHours, 0),
      blockedTasks: memberTasks.filter((task) => task.isBlocked || task.status === 'blocked').length
    };
  });
  const activeMembers = memberLoad.filter((member) => member.taskCount > 0);
  const badge = getBadge(gap, blockedTasks.length, completionPercent);

  const signals: HealthSignal[] = [];

  if (sprint.completedPoints === 0 && elapsedDays > 1) {
    signals.push({
      message: 'Zero velocity — no points completed since sprint start.',
      tone: 'critical'
    });
  }

  if (recentDeviation.length >= 2) {
    const firstGap = Number(
      (recentDeviation[0].actualRemaining - recentDeviation[0].idealRemaining).toFixed(1)
    );
    const lastGap = Number(
      (
        recentDeviation[recentDeviation.length - 1].actualRemaining -
        recentDeviation[recentDeviation.length - 1].idealRemaining
      ).toFixed(1)
    );

    if (lastGap > firstGap) {
      signals.push({
        message: 'Burndown gap is widening across recent sprint days.',
        tone: 'critical'
      });
    }
  }

  if (remainingHours > sprint.capacityHours) {
    signals.push({
      message: `${String(remainingHours)}h task effort remaining vs ${String(Math.round(sprint.capacityHours))}h sprint capacity.`,
      tone: 'warning'
    });
  } else {
    signals.push({
      message: 'Capacity headroom exists for the remaining sprint effort.',
      tone: 'good'
    });
  }

  if (activeMembers.length === 1) {
    signals.push({
      message: `Only 1 member has sprint tasks (${activeMembers[0].displayName}).`,
      tone: 'warning'
    });
  }

  if (blockedTasks.length > 0) {
    signals.push({
      message: `${String(blockedTasks.length)} blocked task${blockedTasks.length === 1 ? '' : 's'} need follow-up.`,
      tone: blockedTasks.length >= 3 ? 'critical' : 'warning'
    });
  } else {
    signals.push({
      message: 'No blockers reported.',
      tone: 'good'
    });
  }

  const signalClass = (tone: HealthSignal['tone']) =>
    tone === 'critical'
      ? 'bg-rose-50 text-rose-700'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-emerald-50 text-emerald-700';

  return (
    <div className="space-y-6">
      <SprintReportHeader
        reportLabel="Health Report"
        sprint={sprint}
        description={sprint.goal || 'No sprint goal recorded yet.'}
        badge={{ label: badge.label, className: badge.className }}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Completion"
          value={`${String(completionPercent)}%`}
          hint={`${String(sprint.completedPoints)} of ${String(sprint.committedPoints)} pts done`}
          tone={getHealthTone(completionPercent, gap, blockedTasks.length)}
        />
        <StatCard
          label="Days Left"
          value={daysLeft}
          hint={`${String(totalDays)} sprint days total`}
          tone="neutral"
        />
        <StatCard
          label="Burndown Gap"
          value={formatSignedPoints(gap)}
          hint="Actual remaining vs ideal remaining"
          tone={gap > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Blocked Tasks"
          value={blockedTasks.length}
          hint={blockedTasks.length ? 'Needs team follow-up' : 'No blockers reported'}
          tone={blockedTasks.length ? 'warning' : 'success'}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="Completion health"
          description="Committed scope versus actual progress at this point in the sprint."
          actions={
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
              {badge.label}
            </span>
          }
        >
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-medium text-slate-900">Completed</p>
                <p className="text-rose-600">{sprint.completedPoints} pts</p>
              </div>
              <div className="h-3 rounded-full bg-slate-100">
                <div
                  className="h-3 rounded-full bg-rose-500"
                  style={{
                    width: `${String(sprint.committedPoints > 0 ? Math.max((sprint.completedPoints / sprint.committedPoints) * 100, sprint.completedPoints > 0 ? 6 : 0) : 0)}%`
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-medium text-slate-900">
                  Expected by now (day {elapsedDays} of {totalDays})
                </p>
                <p className="text-sky-600">{expectedByNow} pts</p>
              </div>
              <div className="h-3 rounded-full bg-slate-100">
                <div
                  className="h-3 rounded-full bg-sky-400"
                  style={{
                    width: `${String(sprint.committedPoints > 0 ? Math.max((expectedByNow / sprint.committedPoints) * 100, expectedByNow > 0 ? 6 : 0) : 0)}%`
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-medium text-slate-900">Total committed</p>
                <p className="text-emerald-600">{sprint.committedPoints} pts</p>
              </div>
              <div className="h-3 rounded-full bg-slate-100">
                <div className="h-3 w-full rounded-full bg-emerald-500" />
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Health signals"
          description="Auto-generated sprint signals to help the Scrum team focus attention."
          actions={
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.className}`}>
              {badge.label}
            </span>
          }
        >
          <div className="flex flex-wrap gap-3">
            {signals.map((signal) => (
              <span
                key={signal.message}
                className={`inline-flex rounded-full px-4 py-2 text-sm ${signalClass(signal.tone)}`}
              >
                {signal.message}
              </span>
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Burndown deviation"
        description="Recent sprint days showing ideal remaining, actual remaining, and current gap."
        actions={
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              gap > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {gap > 0 ? 'Needs recovery' : 'On track'}
          </span>
        }
      >
        {recentDeviation.length ? (
          <div className="space-y-3">
            {recentDeviation.map((point) => {
              const pointGap = Number((point.actualRemaining - point.idealRemaining).toFixed(1));
              const idealWidth =
                sprint.committedPoints > 0
                  ? Math.max((point.idealRemaining / sprint.committedPoints) * 100, point.idealRemaining > 0 ? 3 : 0)
                  : 0;
              const actualWidth =
                sprint.committedPoints > 0
                  ? Math.max((point.actualRemaining / sprint.committedPoints) * 100, point.actualRemaining > 0 ? 3 : 0)
                  : 0;

              return (
                <div
                  key={point.date}
                  className="grid gap-4 rounded-2xl border border-slate-100 p-4 md:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_7rem]"
                >
                  <div className="text-sm text-slate-900">{formatDisplayDate(point.date)}</div>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-600">
                      Ideal
                    </p>
                    <div className="h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-sky-400"
                        style={{ width: `${String(idealWidth)}%` }}
                      />
                    </div>
                    <p className="text-sm text-sky-600">{point.idealRemaining}</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-600">
                      Actual
                    </p>
                    <div className="h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-rose-500"
                        style={{ width: `${String(actualWidth)}%` }}
                      />
                    </div>
                    <p className="text-sm text-rose-600">{point.actualRemaining}</p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="text-[color:var(--text-muted)]">Gap</p>
                    <p className={pointGap > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                      {formatSignedPoints(pointGap)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-[color:var(--text-muted)]">
            Burndown data is not available for this sprint yet.
          </p>
        )}
      </SectionCard>

      <SectionCard
        title="Sprint distribution"
        description="Who currently carries the sprint workload."
      >
        <div className="grid gap-3 md:grid-cols-2">
          {memberLoad.map((member) => (
            <div key={member.id} className="rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-slate-900">{member.displayName}</p>
                <p className="text-[color:var(--text-muted)]">{String(member.remainingHours)}h left</p>
              </div>
              <p className="mt-2 text-[color:var(--text-muted)]">
                {String(member.taskCount)} sprint tasks / {String(member.blockedTasks)} blocked
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-[color:var(--text-muted)]">
          {String(sprintStories.length)} stories / {String(sprintTasks.length)} tasks in scope · {String(remainingPoints)} pts remaining
        </p>
      </SectionCard>
    </div>
  );
}
