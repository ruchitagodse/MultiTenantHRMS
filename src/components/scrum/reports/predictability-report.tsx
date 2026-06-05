'use client';

import { SectionCard, SplitPanel, StatCard } from '@/components/ui/workspace-primitives';
import type { ScrumReportWorkspaceData } from './report-types';

type PredictabilityReportProps = ScrumReportWorkspaceData;

type VelocityHistoryEntry = NonNullable<PredictabilityReportProps['velocityReport']>['velocity']['history'][number];

type PredictabilityTone = 'healthy' | 'drifting' | 'unreliable';

const average = (values: number[]) =>
  values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1)) : 0;

const formatPercent = (value: number) => `${value}%`;

const getAccuracy = (entry: { committedPoints: number; completedPoints: number }) => {
  if (entry.committedPoints <= 0) {
    return 0;
  }

  return Math.round((entry.completedPoints / entry.committedPoints) * 100);
};

const getToneFromAccuracy = (accuracy: number): PredictabilityTone => {
  if (accuracy >= 80 && accuracy <= 110) {
    return 'healthy';
  }
  if ((accuracy >= 60 && accuracy < 80) || (accuracy > 110 && accuracy <= 130)) {
    return 'drifting';
  }
  return 'unreliable';
};

const getToneClasses = (tone: PredictabilityTone) =>
  tone === 'healthy'
    ? {
        panel: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        badge: 'bg-emerald-700 text-white'
      }
    : tone === 'drifting'
      ? {
          panel: 'border-amber-200 bg-amber-50 text-amber-800',
          badge: 'bg-amber-700 text-white'
        }
      : {
          panel: 'border-rose-200 bg-rose-50 text-rose-800',
          badge: 'bg-rose-700 text-white'
        };

function AccuracyTrend({
  entries
}: {
  entries: Array<VelocityHistoryEntry & { accuracy: number }>;
}) {
  if (!entries.length) {
    return (
      <p className="text-sm text-[color:var(--text-muted)]">
        Accuracy history will appear once sprint commitments and delivery are available.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900">Target band 80-110%</p>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-blue-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Accuracy
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-emerald-700">
            Healthy band
          </span>
        </div>
      </div>

      <div className="space-y-3">
        {entries.map((entry) => {
          const width = Math.min(Math.max(entry.accuracy, entry.accuracy > 0 ? 6 : 0), 130);
          const tone = getToneFromAccuracy(entry.accuracy);
          const barClass =
            tone === 'healthy'
              ? 'bg-emerald-500'
              : tone === 'drifting'
                ? 'bg-amber-500'
                : 'bg-rose-500';

          return (
            <div key={entry.sprintId} className="space-y-2 rounded-2xl border border-slate-100 p-4">
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="font-semibold text-slate-900">
                  {entry.completedAt ? entry.name : `${entry.name} (active)`}
                </p>
                <p className="text-[color:var(--text-muted)]">{formatPercent(entry.accuracy)}</p>
              </div>
              <div className="relative h-4 rounded-full bg-slate-100">
                <div className="absolute inset-y-0 left-[61.5%] w-[23%] rounded-full bg-emerald-100" />
                <div className={`h-4 rounded-full ${barClass}`} style={{ width: `${width}%` }} />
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

export function PredictabilityReport({
  velocityReport,
  selectedSprint
}: PredictabilityReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Predictability"
        description="Committed vs completed sprint accuracy over time."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review predictability.
        </p>
      </SectionCard>
    );
  }

  const allHistory = [...(velocityReport?.velocity.history ?? [])].sort(
    (left, right) => left.sprintNumber - right.sprintNumber
  );
  const historyThroughSprint = allHistory.filter((entry) => entry.sprintNumber <= sprint.sprintNumber);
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
  const contextualEntries = [...historyThroughSprint.filter((entry) => entry.sprintId !== sprintEntry.sprintId), sprintEntry]
    .map((entry) => ({ ...entry, accuracy: getAccuracy(entry) }));
  const completedEntries = contextualEntries.filter((entry) => entry.completedAt);
  const completedBeforeSprint = completedEntries.filter((entry) => entry.sprintId !== sprint.id);
  const rollingAccuracy = average(completedEntries.map((entry) => entry.accuracy));
  const lastCompleted = completedEntries.at(-1) ?? null;
  const activeSprintAccuracy = getAccuracy(sprintEntry);
  const baselineCommitted = average(completedBeforeSprint.map((entry) => entry.committedPoints));
  const commitDrift = sprint.committedPoints - baselineCommitted;
  const healthTone =
    completedEntries.length >= 3 ? getToneFromAccuracy(rollingAccuracy) : 'drifting';
  const healthLabel =
    healthTone === 'healthy'
      ? 'Healthy'
      : healthTone === 'drifting'
        ? 'Drifting'
        : 'Unreliable';
  const toneClasses = getToneClasses(
    completedEntries.length >= 3 ? healthTone : 'drifting'
  );
  const verdictTitle =
    completedEntries.length < 3
      ? 'Not yet measurable - building baseline'
      : healthTone === 'healthy'
        ? 'Predictability is healthy - planning is reliable'
        : healthTone === 'drifting'
          ? 'Predictability is drifting - tighten commitment sizing'
          : 'Predictability is unreliable - re-baseline before scaling';
  const verdictBody =
    completedEntries.length < 3
      ? `Predictability needs 3 completed sprints to mean anything. With ${completedEntries.length} finished sprint${completedEntries.length === 1 ? '' : 's'} and ${sprintEntry.completedAt ? 'no' : 'one'} in-flight sprint, any single percentage is still noisy.`
      : healthTone === 'healthy'
        ? `Rolling accuracy is ${formatPercent(rollingAccuracy)}, which sits inside the 80-110% target band. Current planning is close to delivery reality.`
        : healthTone === 'drifting'
          ? `Rolling accuracy is ${formatPercent(rollingAccuracy)}, outside the healthy band but still recoverable. Review commitment jumps and split oversized scope earlier.`
          : `Rolling accuracy is ${formatPercent(rollingAccuracy)}, which is beyond a safe planning band. Treat current estimates and scope sizing as unreliable until the baseline stabilizes.`;
  const predictabilityValue = completedEntries.length >= 3 ? formatPercent(rollingAccuracy) : 'N/A';
  const commitDriftLabel =
    baselineCommitted > 0
      ? `${commitDrift > 0 ? '+' : ''}${commitDrift} pts`
      : 'N/A';

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${toneClasses.panel}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-lg font-semibold">{verdictTitle}</p>
            <p className="max-w-4xl text-sm leading-6">{verdictBody}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneClasses.badge}`}>
            {completedEntries.length}/{Math.max(3, completedEntries.length)} sprints
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Predictability"
          value={predictabilityValue}
          hint={completedEntries.length >= 3 ? 'Rolling completed vs committed accuracy' : 'Too few completed sprints'}
          tone={completedEntries.length >= 3 ? 'brand' : 'warning'}
        />
        <StatCard
          label="Last completed"
          value={lastCompleted ? formatPercent(lastCompleted.accuracy) : 'N/A'}
          hint={lastCompleted ? `${lastCompleted.name} · ${lastCompleted.completedPoints}/${lastCompleted.committedPoints}` : 'No completed sprint yet'}
          tone={lastCompleted && lastCompleted.accuracy >= 80 && lastCompleted.accuracy <= 110 ? 'success' : 'warning'}
        />
        <StatCard
          label="Active sprint"
          value={formatPercent(activeSprintAccuracy)}
          hint={sprintEntry.completedAt ? 'Selected sprint completed' : `${sprint.completedPoints}/${sprint.committedPoints} so far`}
          tone={sprintEntry.completedAt ? 'neutral' : activeSprintAccuracy === 0 ? 'warning' : 'neutral'}
        />
        <StatCard
          label="Commit drift"
          value={commitDriftLabel}
          hint={baselineCommitted > 0 ? `${baselineCommitted} pts baseline commitment` : 'Baseline still forming'}
          tone={baselineCommitted > 0 && commitDrift > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <SplitPanel
        main={(
          <SectionCard
            title="Accuracy over time"
            description="Sprint-by-sprint commitment accuracy through the selected sprint."
          >
            <AccuracyTrend entries={contextualEntries.slice(-4)} />
          </SectionCard>
        )}
        aside={(
          <SectionCard
            title="Health band"
            description="Rolling predictability unlocks after 3 completed sprints."
          >
            <div className="space-y-5">
              <div className="rounded-2xl bg-slate-50 px-4 py-5 text-center">
                <p className="text-5xl font-semibold tracking-tight text-slate-900">
                  {completedEntries.length >= 3 ? formatPercent(rollingAccuracy) : 'N/A'}
                </p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {completedEntries.length >= 3 ? healthLabel : 'Rolling accuracy unlocks at 3 sprints'}
                </p>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" />
                  <span>80-110% - healthy, reliable planning</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-full bg-amber-500" />
                  <span>110-130% / 60-80% - drifting</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-full bg-rose-500" />
                  <span>&gt;130% or &lt;60% - unreliable</span>
                </div>
              </div>
            </div>
          </SectionCard>
        )}
      />

      <SectionCard
        title="Sprint accuracy history"
        description="Committed scope, completed scope, and resulting accuracy through the selected sprint."
        actions={
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            {completedEntries.length} done · {contextualEntries.filter((entry) => !entry.completedAt).length} active
          </span>
        }
      >
        <div className="space-y-4">
          {contextualEntries.length ? (
            contextualEntries.map((entry) => {
              const accuracy = entry.accuracy;
              const tone = getToneFromAccuracy(accuracy);
              const statusLabel =
                tone === 'healthy'
                  ? 'On target'
                  : tone === 'drifting'
                    ? 'Drifting'
                    : 'Over-committed';
              const committedWidth = Math.max(
                (entry.committedPoints / Math.max(1, ...contextualEntries.map((item) => item.committedPoints))) * 100,
                entry.committedPoints > 0 ? 6 : 0
              );
              const completedWidth = Math.max(
                (entry.completedPoints / Math.max(1, ...contextualEntries.map((item) => item.committedPoints))) * 100,
                entry.completedPoints > 0 ? 6 : 0
              );

              return (
                <div key={entry.sprintId} className="rounded-2xl border border-slate-100 px-4 py-4">
                  <div className="grid gap-4 md:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_5rem_7rem] md:items-center">
                    <p className="font-semibold text-slate-900">
                      {entry.completedAt ? entry.name : `${entry.name} (active)`}
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        <span>Committed</span>
                        <span>{entry.committedPoints}</span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100">
                        <div className="h-3 rounded-full bg-slate-400" style={{ width: `${committedWidth}%` }} />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        <span>Completed</span>
                        <span>{entry.completedPoints}</span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100">
                        <div className="h-3 rounded-full bg-blue-600" style={{ width: `${completedWidth}%` }} />
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-[color:var(--text-muted)]">Accuracy</p>
                      <p className={tone === 'healthy' ? 'text-emerald-700' : tone === 'drifting' ? 'text-amber-700' : 'text-rose-700'}>
                        {formatPercent(accuracy)}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-[color:var(--text-muted)]">Status</p>
                      <p className={tone === 'healthy' ? 'text-emerald-700' : tone === 'drifting' ? 'text-amber-700' : 'text-rose-700'}>
                        {statusLabel}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Sprint predictability history will appear once commitments have been recorded.
            </p>
          )}

          <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
            Accuracy equals completed points divided by committed points.{' '}
            {baselineCommitted > 0
              ? `${sprint.name} is ${commitDrift > 0 ? `${commitDrift} pts above` : `${Math.abs(commitDrift)} pts below`} the prior commitment baseline.`
              : `${sprint.name} is still building the first reliable baseline.`}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Implementation scaffold"
        description="This report is now powered by live sprint history and ready for deeper forecasting logic."
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            Next slice
          </span>
        }
      >
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 text-sm leading-6 text-sky-900">
          This section is wired to live sprint history through the selected sprint. The current layer computes
          accuracy, rolling health bands, commitment drift, and status logic dynamically. The next implementation
          slice can extend this with explicit forecast thresholds and stronger anomaly explanations.
        </div>
      </SectionCard>
    </div>
  );
}
