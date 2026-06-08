'use client';

import { SectionCard, SplitPanel, StatCard } from '@/components/ui/workspace-primitives';
import type { ScrumReportWorkspaceData } from './report-types';
import { average, completedBeforeSprint, provenVelocity, rollingPredictability } from './metrics';

type ForecastReportProps = ScrumReportWorkspaceData;

type ForecastTone = 'clear' | 'warning' | 'critical';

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

const formatPercent = (value: number) => `${String(value)}%`;

const getToneClasses = (tone: ForecastTone) =>
  tone === 'clear'
    ? {
        panel: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        badge: 'bg-emerald-700 text-white'
      }
    : tone === 'warning'
      ? {
          panel: 'border-amber-200 bg-amber-50 text-amber-800',
          badge: 'bg-amber-700 text-white'
        }
      : {
          panel: 'border-rose-200 bg-rose-50 text-rose-800',
          badge: 'bg-rose-700 text-white'
        };

export function ForecastReport({
  velocityReport,
  burndownReport,
  selectedSprint
}: ForecastReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Forecast"
        description="Advisory sprint forecast from remaining backlog and recent velocity."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review forecast.
        </p>
      </SectionCard>
    );
  }

  const allHistory = [...(velocityReport?.velocity.history ?? [])].sort(
    (left, right) => left.sprintNumber - right.sprintNumber
  );
  const baselineHistory = completedBeforeSprint(allHistory, sprint.sprintNumber);
  const provenPace = provenVelocity(baselineHistory);
  const committedAverage = average(baselineHistory.map((entry) => entry.committedPoints));
  const predictability = rollingPredictability(baselineHistory);

  const matchingBurndown = burndownReport?.sprint.id === sprint.id ? burndownReport : null;
  const remainingPoints = matchingBurndown
    ? matchingBurndown.burndown.points.at(-1)?.actualRemaining ?? Math.max(0, sprint.committedPoints - sprint.completedPoints)
    : Math.max(0, sprint.committedPoints - sprint.completedPoints);
  const burnedSoFar = Math.max(0, sprint.committedPoints - remainingPoints);

  const sprintStart = startOfDayUtc(sprint.startDate);
  const sprintEnd = startOfDayUtc(sprint.endDate);
  const today = startOfDayUtc(new Date().toISOString().slice(0, 10));
  const totalDays = Math.max(1, Math.floor((sprintEnd.getTime() - sprintStart.getTime()) / MS_PER_DAY) + 1);
  const elapsedDays = sprint.status === 'completed'
    ? totalDays
    : Math.min(totalDays, Math.max(0, Math.floor((today.getTime() - sprintStart.getTime()) / MS_PER_DAY) + 1));
  const daysLeft = sprint.status === 'completed' ? 0 : Math.max(0, totalDays - elapsedDays);

  const forecastFinishPoints = Math.min(
    sprint.committedPoints,
    Number((sprint.completedPoints + provenPace).toFixed(1))
  );
  const projectedShortfall = Math.max(0, Number((remainingPoints - provenPace).toFixed(1)));
  const finishAllOdds =
    provenPace <= 0 || remainingPoints <= 0
      ? remainingPoints === 0 ? 100 : 0
      : Math.max(0, Math.min(100, Math.round((1 - remainingPoints / (provenPace * Math.max(daysLeft, 1))) * 100)));
  const finishTopCoreOdds =
    provenPace <= 0
      ? 0
      : Math.max(0, Math.min(100, Math.round((provenPace / Math.max(remainingPoints, 1)) * 100)));
  const finishSafeSliceOdds =
    sprint.committedPoints <= 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(((Math.min(provenPace, sprint.committedPoints)) / sprint.committedPoints) * 100)));
  // Scope sizes for the completion scenarios are derived from proven pace so the
  // labels reflect real numbers instead of hardcoded "10-pt" / "5-pt" guesses.
  const coreScopePoints = Math.max(1, Math.round(provenPace || sprint.completedPoints || 1));
  const safeSlicePoints = Math.max(1, Math.round((provenPace || sprint.completedPoints || 1) * 0.6));

  const tone: ForecastTone =
    remainingPoints === 0
      ? 'clear'
      : provenPace <= 0 || projectedShortfall > provenPace
        ? 'critical'
        : projectedShortfall > 0
          ? 'warning'
          : 'clear';
  const toneClasses = getToneClasses(tone);
  const verdictTitle =
    tone === 'clear'
      ? 'On course to finish current commitment'
      : tone === 'warning'
        ? 'May finish only core scope unless flow improves'
        : 'Will not finish on current trajectory';
  const verdictBody =
    tone === 'clear'
      ? `${String(remainingPoints)} pts remain with ${String(daysLeft)} day${daysLeft === 1 ? '' : 's'} left and a proven pace of ${String(provenPace || sprint.completedPoints)} pts/sprint. Current scope is within range if flow holds.`
      : tone === 'warning'
        ? `${String(remainingPoints)} pts remain with ${String(daysLeft)} day${daysLeft === 1 ? '' : 's'} left. Proven pace is ${String(provenPace)} pts/sprint, so only the core scope is likely unless load is redistributed immediately.`
        : `${String(remainingPoints)} pts remain with ${String(daysLeft)} day${daysLeft === 1 ? '' : 's'} left and a proven pace of ${String(provenPace || 0)} pts/sprint. Finishing as currently committed is highly unlikely without a re-scope.`;
  const recommendation =
    provenPace > 0
      ? `Re-scope ${sprint.name} to a ${String(Math.max(1, Math.floor(provenPace)))}-${String(Math.max(1, Math.ceil(provenPace * 1.2)))} pt core that the team can realistically finish, and move the rest to the next sprint.`
      : `Treat this sprint as exploratory. Close a small core slice first, then use that result to establish the first real forecast baseline.`;

  const chartPoints = [
    { label: 'Start', ideal: sprint.committedPoints, projected: sprint.committedPoints, target: sprint.committedPoints },
    { label: 'Now', ideal: Math.max(0, Number((sprint.committedPoints - (sprint.committedPoints / totalDays) * elapsedDays).toFixed(1))), projected: remainingPoints, target: remainingPoints },
    { label: 'Finish', ideal: 0, projected: Math.max(0, Number((remainingPoints - provenPace).toFixed(1))), target: 0 }
  ];
  const chartMax = Math.max(1, ...chartPoints.flatMap((point) => [point.ideal, point.projected, point.target]));

  if (baselineHistory.length < 2) {
    return (
      <div className="space-y-6">
        <section className="rounded-[28px] border border-slate-200 bg-slate-50 px-6 py-5 text-slate-700">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="text-lg font-semibold">Forecast needs more sprint history</p>
              <p className="max-w-4xl text-sm leading-6">
                A meaningful forecast needs at least 2 completed sprints before {sprint.name}. There{' '}
                {baselineHistory.length === 1 ? 'is 1 completed sprint' : 'are no completed sprints'} of history
                so far, so projecting completion odds would be guesswork. Complete another sprint to unlock
                pace-based projections and completion scenarios.
              </p>
            </div>
            <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold">Not enough data</span>
          </div>
        </section>

        <SectionCard
          title="What unlocks the forecast"
          description="The forecast view turns on once the project has a stable delivery baseline."
        >
          <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
            {`Once 2+ sprints before ${sprint.name} are completed, this report projects remaining scope against the team's proven pace, shows ideal/projected/target burndown, and estimates completion odds.`}
          </div>
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${toneClasses.panel}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-lg font-semibold">{verdictTitle}</p>
            <p className="max-w-4xl text-sm leading-6">{verdictBody}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneClasses.badge}`}>
            {tone === 'clear' ? 'On course' : tone === 'warning' ? 'Advisory' : 'Re-scope'}
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Backlog left"
          value={`${String(remainingPoints)} pts`}
          hint={`${String(burnedSoFar)} burned so far`}
          tone="warning"
        />
        <StatCard
          label="Proven pace"
          value={`${String(provenPace || 0)} pts`}
          hint="Average completed before this sprint"
          tone="brand"
        />
        <StatCard
          label="Days left"
          value={daysLeft}
          hint={`Of ${String(totalDays)} sprint days`}
          tone="neutral"
        />
        <StatCard
          label="Forecast finish"
          value={`~${String(forecastFinishPoints)} pts`}
          hint={`Of ${String(sprint.committedPoints)} by sprint end`}
          tone={projectedShortfall > 0 ? 'warning' : 'success'}
        />
      </div>

      <SplitPanel
        main={(
          <SectionCard
            title="Projected burndown"
            description="Ideal path, projected path from proven pace, and target finish."
            actions={
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${projectedShortfall > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                {projectedShortfall > 0 ? 'Misses target' : 'On target'}
              </span>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em]">
                <span className="inline-flex items-center gap-2 rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-sky-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                  Ideal
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-100 bg-amber-50 px-3 py-1 text-amber-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Projected
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
                  Target
                </span>
              </div>
              <div className="space-y-4">
                {chartPoints.map((point) => (
                  <div key={point.label} className="space-y-2">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="font-semibold text-slate-900">{point.label}</p>
                      <p className="text-[color:var(--text-muted)]">
                        Projected {point.projected} / Ideal {point.ideal}
                      </p>
                    </div>
                    <div className="space-y-2">
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-sky-500" style={{ width: `${String(Math.max((point.ideal / chartMax) * 100, point.ideal > 0 ? 3 : 0))}%` }} />
                      </div>
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-amber-500" style={{ width: `${String(Math.max((point.projected / chartMax) * 100, point.projected > 0 ? 3 : 0))}%` }} />
                      </div>
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-slate-400" style={{ width: `${String(Math.max((point.target / chartMax) * 100, point.target > 0 ? 3 : 0))}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        )}
        aside={(
          <SectionCard
            title="Completion odds"
            description="Advisory scenarios from remaining scope and proven pace."
            actions={
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                Advisory
              </span>
            }
          >
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <p className="font-semibold text-slate-900">Finish all {sprint.committedPoints} pts</p>
                  <p className="text-rose-700">{formatPercent(finishAllOdds)}</p>
                </div>
                <div className="h-3 rounded-full bg-slate-100">
                  <div className="h-3 rounded-full bg-rose-500" style={{ width: `${String(Math.max(finishAllOdds, finishAllOdds > 0 ? 6 : 0))}%` }} />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <p className="font-semibold text-slate-900">Finish a {coreScopePoints}-pt core</p>
                  <p className="text-amber-700">{formatPercent(Math.min(100, Math.max(finishTopCoreOdds, 0)))}</p>
                </div>
                <div className="h-3 rounded-full bg-slate-100">
                  <div className="h-3 rounded-full bg-amber-500" style={{ width: `${String(Math.max(Math.min(100, finishTopCoreOdds), finishTopCoreOdds > 0 ? 6 : 0))}%` }} />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <p className="font-semibold text-slate-900">Finish a {safeSlicePoints}-pt safe slice</p>
                  <p className="text-emerald-700">{formatPercent(Math.min(100, Math.max(finishSafeSliceOdds, 0)))}</p>
                </div>
                <div className="h-3 rounded-full bg-slate-100">
                  <div className="h-3 rounded-full bg-emerald-500" style={{ width: `${String(Math.max(Math.min(100, finishSafeSliceOdds), finishSafeSliceOdds > 0 ? 6 : 0))}%` }} />
                </div>
              </div>
            </div>
          </SectionCard>
        )}
      />

      <SectionCard
        title="Advisory recommendation"
        description="Guidance, not a guarantee."
        actions={
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            Guidance only
          </span>
        }
      >
        <div className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-900">
          {recommendation}{' '}
          {committedAverage > 0
            ? `Recent average commitment is ${String(committedAverage)} pts and predictability is ${formatPercent(predictability)}, so confidence is still limited until more history exists.`
            : 'There is not enough completed-sprint history yet to treat this forecast as anything more than directional.'}
        </div>
      </SectionCard>
    </div>
  );
}
