'use client';

import Link from 'next/link';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';
import { BurndownChart } from './burndown-chart';
import { formatPercent } from './report-helpers';
import { average, completedBeforeSprint, completedThroughSprint, rollingPredictability } from './metrics';

type ExecutiveReportProps = ScrumReportWorkspaceData;

type WorkStatusSegment = {
  label: string;
  value: number;
  tone: string;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const isDoneTask = (status: string) => status === 'done' || status === 'completed';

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

const getStoryBoardLabel = (status: string, boardColumnHint?: string | null) => {
  if (status === 'done') {
    return 'Done';
  }

  if (boardColumnHint === 'in_review') {
    return 'In Review';
  }

  if (status === 'in_sprint') {
    return 'In Progress';
  }

  return 'To Do';
};

function ProgressMeter({
  label,
  value,
  total,
  unitLabel,
  tone = 'bg-[color:var(--brand-500)]'
}: {
  label: string;
  value: number;
  total: number;
  unitLabel: string;
  tone?: string;
}) {
  const safeTotal = Math.max(total, 1);
  const percent = Math.min(100, Number(((value / safeTotal) * 100).toFixed(1)));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="font-medium text-slate-900">{label}</p>
        <p className="text-[color:var(--text-muted)]">
          {value} of {total} {unitLabel} <span className="text-slate-900">{percent}%</span>
        </p>
      </div>
      <div className="h-3 rounded-full bg-slate-100">
        <div
          className={`h-3 rounded-full ${tone}`}
          style={{ width: `${String(Math.max(percent, value > 0 ? 6 : 0))}%` }}
        />
      </div>
    </div>
  );
}

function WorkStatusDonut({ segments }: { segments: WorkStatusSegment[] }) {
  const size = 220;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(
    segments.reduce((sum, segment) => sum + segment.value, 0),
    1
  );

  const arcs = segments.map((segment, index) => {
    const fraction = segment.value / total;
    const dash = fraction * circumference;
    const strokeDasharray = `${String(dash)} ${String(circumference - dash)}`;
    const strokeDashoffset =
      -segments.slice(0, index).reduce((sum, previousSegment) => {
        return sum + (previousSegment.value / total) * circumference;
      }, 0);

    return {
      ...segment,
      percent: Math.round(fraction * 100),
      strokeDasharray,
      strokeDashoffset
    };
  });

  return (
    <div className="space-y-6">
      <div className="mx-auto relative h-[220px] w-[220px]">
        <svg viewBox={`0 0 ${String(size)} ${String(size)}`} className="h-full w-full -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          {arcs.map((segment) => (
            <circle
              key={segment.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={segment.tone}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={segment.strokeDasharray}
              strokeDashoffset={segment.strokeDashoffset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-3xl font-semibold tracking-tight text-slate-900">{total}</p>
          <p className="text-sm text-[color:var(--text-muted)]">items in flow</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {arcs.map((segment) => (
          <div key={segment.label} className="space-y-2">
            <div className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: segment.tone }}
                />
                <p className="font-medium text-slate-900">{segment.label}</p>
              </div>
              <p className="text-slate-900">
                {segment.value} <span className="text-[color:var(--text-muted)]">{segment.percent}%</span>
              </p>
            </div>
            <div className="h-2 rounded-full bg-slate-100">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${String(Math.max(segment.percent, segment.value > 0 ? 6 : 0))}%`,
                  backgroundColor: segment.tone
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExecutiveReport({
  projectId,
  workspace,
  velocityReport,
  burndownReport,
  selectedSprint
}: ExecutiveReportProps) {
  const activeSprint = selectedSprint ?? workspace.activeSprint;
  const sprintScopeLabel = activeSprint?.status === 'completed' ? 'selected sprint' : 'active sprint';
  const activeSprintStories = activeSprint
    ? workspace.stories.filter((story) => story.sprintId === activeSprint.id)
    : [];
  const activeSprintStoryKeys = new Set(activeSprintStories.map((story) => story.storyKey));
  const activeSprintTasks = activeSprint
    ? workspace.tasks.filter((task) => {
        const storyKey = task.story?.storyKey ?? '';
        return Boolean(storyKey && activeSprintStoryKeys.has(storyKey));
      })
    : [];
  const blockedTasks = activeSprint
    ? activeSprintTasks.filter((task) => task.isBlocked || task.status === 'blocked')
    : workspace.tasks.filter((task) => task.isBlocked || task.status === 'blocked');
  const overdueTasks = activeSprintTasks.filter(
    (task) => task.dueDate && !isDoneTask(task.status) && new Date(task.dueDate) < new Date()
  );
  const completionPercent = activeSprint
    ? activeSprint.committedPoints > 0
      ? Number(((activeSprint.completedPoints / activeSprint.committedPoints) * 100).toFixed(1))
      : 0
    : workspace.dashboard.committedPoints > 0
      ? Number(((workspace.dashboard.completedPoints / workspace.dashboard.committedPoints) * 100).toFixed(1))
      : 0;

  const workStatusCounts = activeSprintStories.reduce<Record<string, number>>((totals, story) => {
    const label = getStoryBoardLabel(story.status, story.boardColumnHint);
    totals[label] = (totals[label] ?? 0) + 1;
    return totals;
  }, {});
  const workStatusSegments: WorkStatusSegment[] = [
    { label: 'To Do', value: workStatusCounts['To Do'], tone: '#94a3b8' },
    { label: 'In Progress', value: workStatusCounts['In Progress'], tone: '#38bdf8' },
    { label: 'In Review', value: workStatusCounts['In Review'], tone: '#f59e0b' },
    { label: 'Done', value: workStatusCounts.Done, tone: '#22c55e' }
  ];

  const completedStories = activeSprintStories.filter((story) => story.status === 'done').length;
  const completedTasks = activeSprintTasks.filter((task) => isDoneTask(task.status)).length;
  const totalRemainingHours = activeSprintTasks.reduce(
    (sum, task) => sum + task.remainingEstimateHours,
    0
  );
  const sprintStart = activeSprint ? startOfDayUtc(activeSprint.startDate) : null;
  const sprintEnd = activeSprint ? startOfDayUtc(activeSprint.endDate) : null;
  const today = startOfDayUtc(new Date().toISOString().slice(0, 10));
  const hasValidSprintDates = Boolean(
    sprintStart &&
      sprintEnd &&
      !Number.isNaN(sprintStart.getTime()) &&
      !Number.isNaN(sprintEnd.getTime())
  );
  const totalDays =
    activeSprint && sprintStart && sprintEnd && hasValidSprintDates
      ? Math.max(1, Math.floor((sprintEnd.getTime() - sprintStart.getTime()) / MS_PER_DAY) + 1)
      : 0;
  const elapsedDays =
    activeSprint && sprintStart && hasValidSprintDates
      ? clamp(
          Math.floor((today.getTime() - sprintStart.getTime()) / MS_PER_DAY) + 1,
          0,
          totalDays
        )
      : 0;

  const allVelocityHistory = [...(velocityReport?.velocity.history ?? [])].sort(
    (left, right) => right.sprintNumber - left.sprintNumber
  );
  const contextualVelocityHistory = activeSprint
    ? allVelocityHistory.filter((entry) => entry.sprintNumber <= activeSprint.sprintNumber)
    : allVelocityHistory;
  const velocityHistory = contextualVelocityHistory.slice(0, 5);
  const averageCommitted = average(contextualVelocityHistory.map((entry) => entry.committedPoints));
  const averageCompleted = average(contextualVelocityHistory.map((entry) => entry.completedPoints));
  const predictability = activeSprint
    ? rollingPredictability(completedThroughSprint(allVelocityHistory, activeSprint.sprintNumber))
    : rollingPredictability(allVelocityHistory.filter((entry) => entry.completedAt));
  const completedSprintCount = activeSprint
    ? completedThroughSprint(allVelocityHistory, activeSprint.sprintNumber).length
    : allVelocityHistory.filter((entry) => entry.completedAt).length;
  const predictabilityDisplay = completedSprintCount >= 3 ? formatPercent(predictability) : 'N/A';
  const maxVelocity = Math.max(
    1,
    ...velocityHistory.map((entry) => Math.max(entry.committedPoints, entry.completedPoints))
  );
  const provenVelocity = activeSprint
    ? average(completedBeforeSprint(allVelocityHistory, activeSprint.sprintNumber).map((entry) => entry.completedPoints))
    : average(allVelocityHistory.filter((entry) => entry.completedAt).map((entry) => entry.completedPoints));

  const memberLoad = workspace.members.map((member) => {
    const memberTasks = activeSprintTasks.filter(
      (task) => task.assigneeProjectMemberId === member.id
    );
    const remainingHours = memberTasks.reduce(
      (sum, task) => sum + task.remainingEstimateHours,
      0
    );
    const blockedCount = memberTasks.filter(
      (task) => task.isBlocked || task.status === 'blocked'
    ).length;
    const capacityHours = activeSprint
      ? Number((activeSprint.capacityHours * (member.allocationPercent / 100)).toFixed(1))
      : 0;
    const utilization = capacityHours > 0
      ? Number(((remainingHours / capacityHours) * 100).toFixed(1))
      : 0;

    return {
      id: member.id,
      name: member.employee.displayName,
      taskCount: memberTasks.length,
      remainingHours,
      blockedCount,
      utilization,
      status:
        memberTasks.length === 0
          ? 'Idle'
          : blockedCount > 0
            ? 'Blocked'
            : utilization > 100
              ? 'Overloaded'
              : 'Active'
    };
  });
  const activeMembers = memberLoad.filter((member) => member.taskCount > 0);
  const idleMembers = memberLoad.filter((member) => member.taskCount === 0);

  const matchingBurndownReport =
    burndownReport && burndownReport.sprint.id === activeSprint?.id ? burndownReport : null;
  const latestPoint = matchingBurndownReport?.burndown.points.at(-1);
  const burndownPoints = matchingBurndownReport?.burndown.points ?? null;
  const burndownVariance = latestPoint
    ? Number((latestPoint.actualRemaining - latestPoint.idealRemaining).toFixed(1))
    : 0;

  const healthSummary = [
    {
      label: 'Completion',
      value: `${String(completionPercent)}% delivered so far.`,
      tone: completionPercent === 0 ? 'bg-rose-500' : completionPercent < 60 ? 'bg-amber-500' : 'bg-emerald-500'
    },
    {
      label: 'Burndown status',
      value:
        latestPoint && burndownVariance > 0
          ? `${String(burndownVariance)} pts behind the ideal line.`
          : latestPoint
            ? `${String(Math.abs(burndownVariance))} pts at or ahead of ideal.`
            : 'Waiting for burndown signal.',
      tone: latestPoint && burndownVariance > 0 ? 'bg-rose-500' : 'bg-sky-500'
    },
    {
      label: 'Blockers',
      value: `${String(blockedTasks.length)} blocked task${blockedTasks.length === 1 ? '' : 's'} need review.`,
      tone: blockedTasks.length > 0 ? 'bg-amber-500' : 'bg-emerald-500'
    },
    {
      label: 'Overdue',
      value: `${String(overdueTasks.length)} ${sprintScopeLabel} task${overdueTasks.length === 1 ? '' : 's'} overdue.`,
      tone: overdueTasks.length > 0 ? 'bg-rose-500' : 'bg-emerald-500'
    }
  ];

  const recoveryToday =
    activeSprint && totalDays > 0 && activeSprint.committedPoints > 0 && elapsedDays > 0
      ? Number(
          (
            activeSprint.completedPoints /
            Math.max((activeSprint.committedPoints * elapsedDays) / totalDays, 1)
          ).toFixed(2)
        ) >= 0.8
      : false;

  const executiveAlert = !activeSprint
    ? {
        title: 'No active sprint',
        headline: 'No active sprint',
        icon: 'ℹ️',
        body: 'Executive delivery signals will populate when a sprint is active.',
        badge: 'No sprint',
        classes: 'border-slate-200 bg-slate-50 text-slate-700'
      }
    : blockedTasks.length > 0 || burndownVariance > 0 || completionPercent < 50 || overdueTasks.length > 0
      ? {
          title: 'At risk',
          headline: 'At risk - intervention needed',
          icon: '⚠️',
          body:
            `${String(completionPercent)}% delivered with ${String(elapsedDays)} day${elapsedDays === 1 ? '' : 's'} elapsed. ` +
            (overdueTasks.length > 0
              ? `${String(overdueTasks.length)} overdue task${overdueTasks.length === 1 ? '' : 's'} need pickup. `
              : blockedTasks.length > 0
                ? `${String(blockedTasks.length)} blocker${blockedTasks.length === 1 ? '' : 's'} need attention. `
                : 'Work is committed but not closing. ') +
            (recoveryToday
              ? 'Recovery is still possible if flow improves today.'
              : 'Recovery will require scope or flow correction.'),
          badge: recoveryToday ? 'Act today' : 'Needs action',
          classes: 'border-rose-200 bg-rose-50 text-rose-800'
        }
      : {
          title: 'On track',
          headline: 'On track',
          icon: '✅',
          body: `Delivery is tracking close to plan with ${String(blockedTasks.length)} blockers and ${String(overdueTasks.length)} overdue tasks reported.`,
          badge: 'Healthy',
          classes: 'border-emerald-200 bg-emerald-50 text-emerald-800'
        };

  const inFlowCount =
    workStatusCounts['In Progress'] + workStatusCounts['In Review'];
  const workStatusNarrative =
    workStatusCounts.Done > 0
      ? `${String(workStatusCounts.Done)} stor${workStatusCounts.Done === 1 ? 'y has' : 'ies have'} reached Done.`
      : inFlowCount > 0
        ? 'Nothing has reached Done yet. Work is circulating in progress/review but not closing.'
        : 'Sprint work has not been picked up yet.';

  const stallReasons: string[] = [];
  if (activeSprint && activeMembers.length <= 1 && activeSprintTasks.length > 0) {
    stallReasons.push(
      `Work is concentrated — ${String(idleMembers.length)} of ${String(workspace.members.length)} members have no active sprint tasks.`
    );
  }
  if (activeSprint && provenVelocity > 0 && activeSprint.committedPoints > provenVelocity) {
    stallReasons.push(
      `Sprint commitment exceeds proven velocity — ${String(activeSprint.committedPoints)} pts committed vs ${String(provenVelocity)} pts average delivered.`
    );
  }
  if (burndownVariance > 0) {
    stallReasons.push(`Burndown is behind the ideal line by ${String(burndownVariance)} points.`);
  }
  if (blockedTasks.length === 0 && activeSprintTasks.length > 0) {
    stallReasons.push('This is not a blocker-driven slowdown — flow and pickup need attention.');
  }
  if (!stallReasons.length) {
    stallReasons.push('No major executive risk signal is currently standing out.');
  }

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${executiveAlert.classes}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="text-lg">{executiveAlert.icon}</span>
              <p className="text-lg font-semibold">{executiveAlert.headline}</p>
            </div>
            <p className="max-w-4xl text-sm leading-6">{executiveAlert.body}</p>
          </div>
          <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold">
            {executiveAlert.badge}
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Stories"
          value={activeSprint ? activeSprintStories.length : workspace.dashboard.totalStories}
          hint={activeSprint ? `Stories in the ${sprintScopeLabel}` : 'Total project stories'}
          tone="brand"
        />
        <StatCard
          label="Tasks"
          value={activeSprint ? activeSprintTasks.length : workspace.dashboard.totalTasks}
          hint={activeSprint ? `Tasks in the ${sprintScopeLabel}` : 'Total project tasks'}
          tone="neutral"
        />
        <StatCard label="Blocked" value={blockedTasks.length} hint="Execution blockers needing follow-up" tone="warning" />
        <StatCard
          label="Historical Predictability"
          value={predictabilityDisplay}
          hint={
            completedSprintCount >= 3
              ? activeSprint
                ? `Completed sprint reliability through Sprint ${String(activeSprint.sprintNumber)}`
                : 'Recent completed sprint reliability'
              : 'Needs 3+ completed sprints'
          }
          tone={completedSprintCount >= 3 ? 'success' : 'warning'}
        />
      </div>

      <div className="grid gap-6 2xl:grid-cols-3">
        <SectionCard
          title="Health"
          description="Fast executive read on sprint health and delivery risk."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link className="btn-secondary px-4 py-2 text-sm" href={`/ess/projects/${projectId}`}>
                Open workspace
              </Link>
              <Link className="btn-secondary px-4 py-2 text-sm" href={`/ess/projects/${projectId}/board`}>
                Open board
              </Link>
            </div>
          }
        >
          <div className="space-y-3">
            {healthSummary.map((item) => (
              <div
                key={item.label}
                className="flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3"
              >
                <span className={`mt-1 h-2.5 w-2.5 rounded-full ${item.tone}`} />
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                  </div>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">{item.value}</p>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Work Status"
          description="Current sprint stories grouped by board flow."
          actions={
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
              {inFlowCount} in flow
            </span>
          }
        >
          {activeSprintStories.length ? (
            <div className="space-y-4">
              <WorkStatusDonut segments={workStatusSegments} />
              <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                <p className="font-semibold text-slate-900">{workStatusNarrative}</p>
                <p className="mt-2">
                  To Do {String(workStatusCounts['To Do'])} · In Progress {String(workStatusCounts['In Progress'])} · In Review {String(workStatusCounts['In Review'])} · Done {String(workStatusCounts.Done)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Start a sprint to see work status distribution here.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Sprint Progress"
          description="Meaningful progress against the selected sprint commitment."
        >
          {activeSprint ? (
            <div className="space-y-5">
              <div className="space-y-2 text-sm text-[color:var(--text-muted)]">
                <p className="text-base font-semibold text-slate-900">{activeSprint.name}</p>
                <p>{activeSprint.goal || 'No sprint goal recorded yet.'}</p>
                <p>
                  {formatDisplayDate(activeSprint.startDate)} to {formatDisplayDate(activeSprint.endDate)}
                </p>
              </div>

              <div className="space-y-4">
                <ProgressMeter
                  label="Story points"
                  value={activeSprint.completedPoints}
                  total={activeSprint.committedPoints}
                  unitLabel="pts"
                  tone="bg-emerald-500"
                />
                <ProgressMeter
                  label="Stories done"
                  value={completedStories}
                  total={activeSprintStories.length}
                  unitLabel="stories"
                  tone="bg-sky-500"
                />
                <ProgressMeter
                  label="Tasks done"
                  value={completedTasks}
                  total={activeSprintTasks.length}
                  unitLabel="tasks"
                  tone="bg-[color:var(--brand-500)]"
                />
                <ProgressMeter
                  label="Blocked ratio"
                  value={blockedTasks.length}
                  total={activeSprintTasks.length}
                  unitLabel="tasks"
                  tone={blockedTasks.length > 0 ? 'bg-rose-500' : 'bg-amber-500'}
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              No sprint is available for this project yet.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Burndown Pulse"
          description="Compact signal showing whether the sprint is tracking above or below ideal."
          actions={
            latestPoint ? (
              <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                {burndownVariance > 0
                  ? `+${String(burndownVariance)} variance`
                  : `${String(Math.abs(burndownVariance))} ahead`}
              </span>
            ) : null
          }
        >
          {burndownPoints ? (
            <div className="space-y-4">
              <BurndownChart points={burndownPoints} />
              <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                <p className="font-semibold text-slate-900">
                  {burndownVariance <= 0
                    ? `On track or ahead by ${String(Math.abs(burndownVariance))} points`
                    : `Behind the ideal line by ${String(burndownVariance)} points`}
                </p>
                <p className="mt-2">
                  Remaining scope is {latestPoint?.actualRemaining ?? 0} points against an ideal of{' '}
                  {latestPoint?.idealRemaining ?? 0}.
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Burndown becomes available when the project has sprint history to plot.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Commitment vs Proven Velocity"
          description="Current sprint commitment compared with what recent delivery history has proven."
          actions={
            activeSprint && provenVelocity > 0 ? (
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  activeSprint.committedPoints > provenVelocity
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {activeSprint.committedPoints > provenVelocity
                  ? `${String(Number((activeSprint.committedPoints / provenVelocity).toFixed(1)))}x over`
                  : 'Within range'}
              </span>
            ) : null
          }
        >
          {activeSprint ? (
            <div className="space-y-4">
              <ProgressMeter
                label="Recent average delivered"
                value={provenVelocity}
                total={Math.max(activeSprint.committedPoints, provenVelocity)}
                unitLabel="pts"
                tone="bg-emerald-500"
              />
              <ProgressMeter
                label="Current sprint committed"
                value={activeSprint.committedPoints}
                total={Math.max(activeSprint.committedPoints, provenVelocity)}
                unitLabel="pts"
                tone="bg-rose-500"
              />
              <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                <p className="font-semibold text-slate-900">
                  {provenVelocity > 0
                    ? activeSprint.committedPoints > provenVelocity
                      ? `The team committed ${String(activeSprint.committedPoints - provenVelocity)} more points than its proven average.`
                      : 'Current commitment is aligned with recent delivery history.'
                    : 'Prior sprint history is still building.'}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Start a sprint to compare commitment with recent delivery history.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Why It Is Stalling"
          description="Auto-generated diagnosis from current sprint flow, scope, and team pickup."
          actions={
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
              Diagnosis
            </span>
          }
        >
          <div className="space-y-3">
            {stallReasons.map((reason) => (
              <div key={reason} className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-900">
                {reason}
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Workload"
          description="How selected sprint effort is distributed across the team."
          actions={
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {activeMembers.length} of {workspace.members.length} active
            </span>
          }
        >
          {activeSprint ? (
            <div className="space-y-4">
              {memberLoad.map((member) => (
                <div key={member.id} className="space-y-2 rounded-2xl border border-slate-100 p-4">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{member.name}</p>
                      <p className="text-[color:var(--text-muted)]">
                        {member.taskCount} task{member.taskCount === 1 ? '' : 's'} · {member.blockedCount} blocked
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          member.status === 'Blocked'
                            ? 'bg-rose-50 text-rose-700'
                            : member.status === 'Overloaded'
                              ? 'bg-amber-50 text-amber-700'
                              : member.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {member.status}
                      </span>
                      <p className="mt-2 text-[color:var(--text-muted)]">
                        {member.remainingHours}h left
                      </p>
                    </div>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100">
                    <div
                      className={`h-3 rounded-full ${
                        member.utilization > 100
                          ? 'bg-rose-500'
                          : member.utilization > 75
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                        style={{ width: `${String(Math.min(member.utilization || 0, 100))}%` }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-sm text-[color:var(--text-muted)]">
                {totalRemainingHours}h total remaining effort in the {sprintScopeLabel}, with {idleMembers.length} members currently idle.
              </p>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Workload becomes meaningful once sprint scope is active.
            </p>
          )}
        </SectionCard>

        <SectionCard
          title="Velocity Snapshot"
          description="Recent delivery trend from completed sprints."
        >
          {velocityHistory.length ? (
            <div className="space-y-4">
              {velocityHistory.map((entry) => (
                <div key={entry.sprintId} className="space-y-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{entry.name}</p>
                      <p className="text-[color:var(--text-muted)]">
                        {formatDisplayDate(entry.completedAt, 'Completed sprint')}
                      </p>
                    </div>
                    <p className="text-[color:var(--text-muted)]">
                      {entry.completedPoints}/{entry.committedPoints} pts
                    </p>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100">
                    <div
                      className="h-3 rounded-full bg-[color:var(--brand-500)]"
                      style={{
                        width: `${String(
                          Math.max((entry.completedPoints / maxVelocity) * 100, entry.completedPoints > 0 ? 6 : 0)
                        )}%`
                      }}
                    />
                  </div>
                </div>
              ))}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-[color:var(--text-muted)]">Average committed</p>
                  <p className="mt-2 font-semibold text-slate-900">
                    {averageCommitted} pts
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-[color:var(--text-muted)]">Average completed</p>
                  <p className="mt-2 font-semibold text-slate-900">
                    {averageCompleted} pts
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm">
                  <p className="text-[color:var(--text-muted)]">Predictability</p>
                  <p className="mt-2 font-semibold text-slate-900">
                    {formatPercent(predictability)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Velocity appears once the project has completed sprint history.
            </p>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
