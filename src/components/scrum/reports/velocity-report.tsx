'use client';

import { SectionCard, SplitPanel, StatCard } from '@/components/ui/workspace-primitives';
import type { ScrumReportWorkspaceData } from './report-types';
import { average, completedBeforeSprint, completedThroughSprint, rollingPredictability } from './metrics';

type VelocityReportViewProps = ScrumReportWorkspaceData;

type VelocityHistoryEntry = NonNullable<VelocityReportViewProps['velocityReport']>['velocity']['history'][number];

type TrendStatus = 'stable' | 'warning' | 'risk';

const formatPercent = (value: number) => `${String(value)}%`;

const getAccuracy = (entry: { committedPoints: number; completedPoints: number }) =>
  entry.committedPoints > 0 ? Math.round((entry.completedPoints / entry.committedPoints) * 100) : 0;

const getAccuracyTone = (accuracy: number): 'healthy' | 'drifting' | 'unreliable' => {
  if (accuracy >= 80 && accuracy <= 110) {
    return 'healthy';
  }
  if ((accuracy >= 60 && accuracy < 80) || (accuracy > 110 && accuracy <= 130)) {
    return 'drifting';
  }
  return 'unreliable';
};

const getToneClasses = (status: TrendStatus) =>
  status === 'stable'
    ? {
        panel: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        badge: 'bg-emerald-700 text-white'
      }
    : status === 'warning'
      ? {
          panel: 'border-amber-200 bg-amber-50 text-amber-800',
          badge: 'bg-amber-700 text-white'
        }
      : {
          panel: 'border-rose-200 bg-rose-50 text-rose-800',
          badge: 'bg-rose-700 text-white'
        };

function VelocityTrendChart({
  entries
}: {
  entries: VelocityHistoryEntry[];
}) {
  if (!entries.length) {
    return (
      <p className="text-sm text-[color:var(--text-muted)]">
        Velocity history will appear after sprint commitments start forming.
      </p>
    );
  }

  const maxPoints = Math.max(
    1,
    ...entries.flatMap((entry) => [entry.committedPoints, entry.completedPoints])
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">Committed vs completed</p>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
            Committed
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-lime-100 bg-lime-50 px-3 py-1 text-lime-700">
            <span className="h-2.5 w-2.5 rounded-full bg-lime-500" />
            Completed
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {entries.map((entry) => {
          const committedWidth = Math.max((entry.committedPoints / maxPoints) * 100, entry.committedPoints > 0 ? 6 : 0);
          const completedWidth = Math.max((entry.completedPoints / maxPoints) * 100, entry.completedPoints > 0 ? 6 : 0);
          const sprintLabel = entry.completedAt ? entry.name : `${entry.name} (active)`;

          return (
            <div key={entry.sprintId} className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-semibold text-slate-900">{sprintLabel}</p>
                <p className="text-[color:var(--text-muted)]">
                  {entry.completedPoints}/{entry.committedPoints} pts
                </p>
              </div>
              <div className="grid gap-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    <span>Committed</span>
                    <span>{entry.committedPoints}</span>
                  </div>
          <div className="h-3 rounded-full bg-slate-100">
                    <div className="h-3 rounded-full bg-slate-400" style={{ width: `${String(committedWidth)}%` }} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                    <span>Completed</span>
                    <span>{entry.completedPoints}</span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100">
                    <div className="h-3 rounded-full bg-lime-500" style={{ width: `${String(completedWidth)}%` }} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PredictabilityBand({ entries }: { entries: VelocityHistoryEntry[] }) {
  if (!entries.length) {
    return (
      <p className="text-sm text-[color:var(--text-muted)]">
        Accuracy history will appear once sprint commitments and delivery are available.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <p className="text-sm font-semibold text-slate-900">Target band 80-110%</p>
        <div className="flex flex-wrap items-center gap-3 text-[color:var(--text-muted)]">
          <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-emerald-500" />80-110% healthy</span>
          <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-amber-500" />60-80 / 110-130 drifting</span>
          <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-rose-500" />&lt;60 / &gt;130 unreliable</span>
        </div>
      </div>

      <div className="space-y-3">
        {entries.map((entry) => {
          const accuracy = getAccuracy(entry);
          const tone = getAccuracyTone(accuracy);
          const width = Math.min(Math.max(accuracy, accuracy > 0 ? 6 : 0), 130);
          const barClass =
            tone === 'healthy' ? 'bg-emerald-500' : tone === 'drifting' ? 'bg-amber-500' : 'bg-rose-500';

          return (
            <div key={entry.sprintId} className="space-y-2 rounded-2xl border border-slate-100 p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-semibold text-slate-900">
                  {entry.completedAt ? entry.name : `${entry.name} (active)`}
                </p>
                <p className="text-[color:var(--text-muted)]">{formatPercent(accuracy)}</p>
              </div>
              <div className="relative h-4 rounded-full bg-slate-100">
                <div className="absolute inset-y-0 left-[61.5%] w-[23%] rounded-full bg-emerald-100" />
                <div className={`relative h-4 rounded-full ${barClass}`} style={{ width: `${String(width)}%` }} />
              </div>
              <p className="text-sm text-[color:var(--text-muted)]">
                {entry.completedPoints}/{entry.committedPoints} pts completed against commitment.
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function VelocityReportView({
  velocityReport,
  selectedSprint,
  workspace
}: VelocityReportViewProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Velocity"
        description="Completed sprint trend and average completed points."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review velocity.
        </p>
      </SectionCard>
    );
  }

  const allHistory = [...(velocityReport?.velocity.history ?? [])].sort(
    (left, right) => left.sprintNumber - right.sprintNumber
  );
  const historyThroughSprint = allHistory.filter((entry) => entry.sprintNumber <= sprint.sprintNumber);
  const completedBaseline = completedBeforeSprint(allHistory, sprint.sprintNumber);
  const sprintEntry =
    historyThroughSprint.find((entry) => entry.sprintId === sprint.id) ??
    {
      sprintId: sprint.id,
      name: sprint.name,
      sprintNumber: sprint.sprintNumber,
      committedPoints: sprint.committedPoints,
      completedPoints: sprint.completedPoints,
      completionRate: sprint.committedPoints > 0 ? Math.round((sprint.completedPoints / sprint.committedPoints) * 100) : 0,
      completedAt: sprint.status === 'completed' ? sprint.endDate : null
    };
  const chartEntries = [...historyThroughSprint.filter((entry) => entry.sprintId !== sprintEntry.sprintId), sprintEntry]
    .slice(-4);
  const baselineCommitted = average(completedBaseline.map((entry) => entry.committedPoints));
  const baselineCompleted = average(completedBaseline.map((entry) => entry.completedPoints));
  const contextualPredictability = rollingPredictability(
    completedThroughSprint(allHistory, sprint.sprintNumber)
  );
  const totalCompletedSprints = historyThroughSprint.filter((entry) => entry.completedAt).length;
  const bestSprint = historyThroughSprint.reduce<VelocityHistoryEntry | null>((best, entry) => {
    if (!best || entry.completedPoints > best.completedPoints) {
      return entry;
    }
    return best;
  }, null);
  const commitmentRatio =
    baselineCompleted > 0 ? Number((sprint.committedPoints / baselineCompleted).toFixed(1)) : 0;
  const activeSprintTasks = workspace.tasks.filter((task) => {
    const storyKey = task.story?.storyKey ?? '';
    return Boolean(
      storyKey &&
      workspace.stories.some((story) => story.sprintId === sprint.id && story.storyKey === storyKey)
    );
  });
  const remainingHours = activeSprintTasks.reduce((sum, task) => sum + task.remainingEstimateHours, 0);

  const confidenceStatus: TrendStatus =
    totalCompletedSprints >= 3 && commitmentRatio <= 1.2
      ? 'stable'
      : totalCompletedSprints >= 2 && commitmentRatio <= 1.8
        ? 'warning'
        : 'risk';
  const confidenceLabel =
    confidenceStatus === 'stable'
      ? 'High confidence'
      : confidenceStatus === 'warning'
        ? 'Moderate confidence'
        : 'Low confidence';
  const verdictTitle =
    confidenceStatus === 'stable'
      ? 'Velocity is stable — plan with confidence'
      : confidenceStatus === 'warning'
        ? 'Velocity needs caution — scale deliberately'
        : 'Unstable velocity — plan conservatively';
  const verdictBody =
      totalCompletedSprints === 0
      ? 'No completed sprint baseline exists yet. Use the current commitment as a draft only and avoid forecasting from it.'
      : totalCompletedSprints === 1
        ? `Only one proven data point (${String(baselineCompleted || sprintEntry.completedPoints)} pts) exists before this sprint. Keep commitments close to ${String(baselineCompleted || sprintEntry.completedPoints)} pts until a real baseline forms.`
        : sprint.committedPoints > baselineCompleted && baselineCompleted > 0
          ? `This sprint commits ${String(sprint.committedPoints)} pts against a proven average of ${String(baselineCompleted)} pts. Increase capacity gradually rather than in a single jump.`
          : `Completed sprint history is forming a workable baseline. Keep using recent average delivery of ${String(baselineCompleted)} pts as the planning anchor.`;
  const trendLabel =
    sprint.status === 'completed'
      ? sprintEntry.completionRate >= 90
        ? 'healthy'
        : sprintEntry.completionRate >= 60
          ? 'mixed'
          : 'at risk'
      : sprint.committedPoints > baselineCompleted && baselineCompleted > 0
        ? 'at risk'
        : 'watching';
  const trendTone: 'success' | 'warning' | 'neutral' =
    trendLabel === 'healthy' ? 'success' : trendLabel === 'mixed' ? 'warning' : 'neutral';
  const recommendedCommitment =
    baselineCompleted > 0
      ? `${String(Math.max(1, Math.floor(baselineCompleted)))}-${String(Math.max(1, Math.ceil(baselineCompleted * 1.2)))} pts`
      : `${String(Math.max(1, sprintEntry.completedPoints || sprintEntry.committedPoints || 1))} pts`;
  const recommendationText =
    totalCompletedSprints >= 3
      ? `Use the last ${String(totalCompletedSprints)} completed sprints as the baseline. A realistic next commitment is ${recommendedCommitment} if scope remains similar.`
      : `Baseline is still thin. Use ${recommendedCommitment} as a cautious next commitment until more completed sprint history accumulates.`;
  const toneClasses = getToneClasses(confidenceStatus);

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${toneClasses.panel}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-lg font-semibold">{verdictTitle}</p>
            <p className="max-w-4xl text-sm leading-6">{verdictBody}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneClasses.badge}`}>
            {confidenceLabel}
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Avg velocity"
          value={baselineCompleted || sprintEntry.completedPoints}
          hint="Average completed points from proven sprints"
          tone="brand"
        />
        <StatCard
          label="This commitment"
          value={sprint.committedPoints}
          hint={
            baselineCompleted > 0
              ? `${String(commitmentRatio)}x the proven average`
              : 'Baseline still forming'
          }
          tone={baselineCompleted > 0 && sprint.committedPoints > baselineCompleted ? 'warning' : 'neutral'}
        />
        <StatCard
          label="Reliability"
          value={totalCompletedSprints >= 3 ? formatPercent(contextualPredictability) : 'N/A'}
          hint={
            totalCompletedSprints >= 3
              ? `${String(totalCompletedSprints)} completed sprints in scope`
              : 'Needs 3+ completed sprints'
          }
          tone={totalCompletedSprints >= 3 ? 'success' : 'warning'}
        />
        <StatCard
          label="Trend"
          value={trendLabel}
          hint={
            sprint.status === 'completed'
              ? `${String(sprintEntry.completionRate)}% delivered`
              : `${String(sprint.completedPoints)} pts done on active sprint`
          }
          tone={trendTone}
        />
      </div>

      <SplitPanel
        main={(
          <SectionCard
            title="Velocity trend"
            description="Recent sprint commitments versus completed delivery up to the selected sprint."
          >
            <VelocityTrendChart entries={chartEntries} />
          </SectionCard>
        )}
        aside={(
          <SectionCard
            title="Commitment reliability"
            description="How trustworthy the current planning baseline is."
          >
            <div className="space-y-5">
              <div className="rounded-2xl bg-slate-50 px-4 py-5 text-center">
                <p className="text-5xl font-semibold tracking-tight text-slate-900">
                  {totalCompletedSprints >= 3 ? formatPercent(contextualPredictability) : 'N/A'}
                </p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {totalCompletedSprints >= 3 ? 'Commitment hit rate' : 'Needs 3+ completed sprints to compute'}
                </p>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[color:var(--text-muted)]">Sprints completed</span>
                  <span className="font-semibold text-slate-900">{totalCompletedSprints}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[color:var(--text-muted)]">Best sprint</span>
                  <span className="font-semibold text-slate-900">
                    {bestSprint ? `${String(bestSprint.completedPoints)} pts (${bestSprint.name})` : 'N/A'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[color:var(--text-muted)]">Avg committed</span>
                  <span className="font-semibold text-slate-900">{baselineCommitted || sprintEntry.committedPoints} pts</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[color:var(--text-muted)]">Avg completed</span>
                  <span className="font-semibold text-slate-900">{baselineCompleted || sprintEntry.completedPoints} pts</span>
                </div>
              </div>
            </div>
          </SectionCard>
        )}
      />

      <SectionCard
        title="Predictability — accuracy vs healthy band"
        description="How close each recent sprint landed to its commitment, measured against the 80-110% reliability band."
        actions={
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {totalCompletedSprints >= 3 ? `${formatPercent(contextualPredictability)} rolling` : 'Needs 3+ sprints'}
          </span>
        }
      >
        <PredictabilityBand entries={chartEntries} />
      </SectionCard>

      <SectionCard
        title="Sprint-by-sprint history"
        description="Compare sprint commitments, delivery, and hit rate through the selected sprint."
        actions={
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {historyThroughSprint.filter((entry) => !entry.completedAt).length} active
          </span>
        }
      >
        <div className="space-y-4">
          {historyThroughSprint.length ? (
            historyThroughSprint.map((entry) => {
              const hitRate = entry.committedPoints > 0 ? Math.round((entry.completedPoints / entry.committedPoints) * 100) : 0;
              const committedWidth = Math.max((entry.committedPoints / Math.max(sprint.committedPoints, baselineCommitted || 1, ...historyThroughSprint.map((item) => item.committedPoints))) * 100, entry.committedPoints > 0 ? 6 : 0);
              const completedWidth = Math.max((entry.completedPoints / Math.max(sprint.committedPoints, baselineCommitted || 1, ...historyThroughSprint.map((item) => item.committedPoints))) * 100, entry.completedPoints > 0 ? 6 : 0);

              return (
                <div key={entry.sprintId} className="rounded-2xl border border-slate-100 px-4 py-4">
                  <div className="grid gap-4 md:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_5rem] md:items-center">
                    <p className="font-semibold text-slate-900">
                      {entry.completedAt ? entry.name : `${entry.name} (active)`}
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        <span>Committed</span>
                        <span>{entry.committedPoints}</span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100">
                        <div className="h-3 rounded-full bg-slate-400" style={{ width: `${String(committedWidth)}%` }} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        <span>Completed</span>
                        <span>{entry.completedPoints}</span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100">
                        <div className="h-3 rounded-full bg-lime-500" style={{ width: `${String(completedWidth)}%` }} />
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-[color:var(--text-muted)]">Hit rate</p>
                      <p className={hitRate >= 90 ? 'text-emerald-700' : hitRate >= 60 ? 'text-amber-700' : 'text-rose-700'}>
                        {formatPercent(hitRate)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Sprint history will appear once commitments have been recorded.
            </p>
          )}

          <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
            {baselineCompleted > 0
              ? `Planning baseline is ${String(baselineCompleted)} pts completed per sprint. ${sprint.name} is carrying ${String(remainingHours)}h of remaining task effort against that delivery pattern.`
              : `Baseline is not reliable yet. Use ${sprint.name} as an observation sprint rather than a forecasting anchor.`}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Forecast & recommended capacity"
        description="A planning aid based on completed sprint history and the selected sprint’s load."
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            Planning aid
          </span>
        }
      >
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 text-sm leading-6 text-sky-900">
          {recommendationText}{' '}
          {remainingHours > sprint.capacityHours
            ? `Current remaining effort is ${String(remainingHours)}h against ${String(Math.round(sprint.capacityHours))}h capacity, so treat this sprint as over-committed.`
            : `Current remaining effort is ${String(remainingHours)}h against ${String(Math.round(sprint.capacityHours))}h capacity, so the sprint still has room to close cleanly.`}
        </div>
      </SectionCard>

    </div>
  );
}
