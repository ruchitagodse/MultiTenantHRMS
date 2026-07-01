'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ScoreTrendChart } from '@/components/ess/score-trend-chart';
import type { ManagerTeamPerformanceDashboardPayload } from '@/modules/performance-settings';

type ManagerTeamDashboardProps = {
  initialPayload: ManagerTeamPerformanceDashboardPayload;
};

type StageFlag = 'na' | 'pending' | 'complete';

function StageStepper({
  employee,
  manager,
  hr,
  currentStageRole
}: {
  employee: StageFlag;
  manager: StageFlag;
  hr: StageFlag;
  currentStageRole: 'employee' | 'manager' | 'hr' | null;
}) {
  const steps = [
    { key: 'employee', label: 'Emp', flag: employee },
    { key: 'manager', label: 'Mgr', flag: manager },
    { key: 'hr', label: 'HR', flag: hr }
  ] as const;

  return (
    <div className="flex items-center" aria-label="Review stage progress">
      {steps.map((step, index) => {
        const isActive = currentStageRole === step.key && step.flag !== 'complete';
        const dotClass =
          step.flag === 'complete'
            ? 'border-transparent bg-[color:var(--success)] text-white'
            : step.flag === 'na'
              ? 'border-[color:var(--border)] text-[color:var(--text-soft)] opacity-50'
              : isActive
                ? 'border-[color:var(--brand)] text-[color:var(--brand)]'
                : 'border-[color:var(--border-strong)] text-[color:var(--text-soft)]';

        return (
          <div key={step.key} className="flex items-center">
            <div className="flex flex-col items-center gap-1">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold ${dotClass}`}
                title={`${step.label}: ${step.flag === 'na' ? 'not applicable' : step.flag}`}
              >
                {step.flag === 'complete' ? '✓' : step.label.charAt(0)}
              </span>
              <span className="text-[10px] text-[color:var(--text-soft)]">{step.label}</span>
            </div>
            {index < steps.length - 1 ? (
              <span
                className={`mx-1 mb-4 h-0.5 w-6 ${
                  step.flag === 'complete'
                    ? 'bg-[color:var(--success)]'
                    : 'bg-[color:var(--border)]'
                }`}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

type StatTileProps = { label: string; value: string | number; tone?: 'brand' | 'muted' };

function StatTile({ label, value, tone = 'muted' }: StatTileProps) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white px-4 py-3">
      <p className="text-xs font-medium text-[color:var(--text-muted)]">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tracking-tight ${
          tone === 'brand' ? 'text-[color:var(--brand)]' : 'text-slate-900'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

const getInitials = (name: string) =>
  name
    .split(' ')
    .map((part) => part.charAt(0))
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

export function ManagerTeamDashboard({ initialPayload }: ManagerTeamDashboardProps) {
  const [payload] = useState(initialPayload);
  const [seriesFilter, setSeriesFilter] = useState(
    () => initialPayload.seriesOptions[0]?.value ?? ''
  );
  const router = useRouter();

  const openEmployeeReviewList = (employeeId: string) => {
    router.push(`/ess/performance/manage/${employeeId}`);
  };

  const trendSeries = useMemo(
    () =>
      seriesFilter
        ? payload.trendSeries.filter((series) => series.seriesId === seriesFilter)
        : payload.trendSeries,
    [payload.trendSeries, seriesFilter]
  );

  return (
    <div className="space-y-6">
      {payload.waitingOnMe.length ? (
        <section className="rounded-[var(--radius-xl)] border border-[color:var(--brand)] bg-[color:var(--brand-soft)] p-5">
          <p className="flex items-center gap-2 font-semibold text-[color:var(--brand-deep)]">
            Waiting on me &middot; {payload.waitingOnMe.length}
          </p>
          <div className="mt-3 space-y-2">
            {payload.waitingOnMe.map((item) => (
              <div
                key={item.employeePerformanceReviewId}
                className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] bg-white/70 px-3 py-2"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-semibold text-[color:var(--brand-deep)]">
                  {getInitials(item.employee.displayName)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[color:var(--brand-deep)]">
                    {item.employee.displayName}
                  </p>
                  <p className="text-xs text-[color:var(--text-muted)]">
                    {item.performanceReviewName} &middot; {item.cycleName} &mdash; your rating due
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    router.push(
                      `/ess/performance/${item.performanceReviewTemplateId}/reviews/${item.employeePerformanceReviewId}`
                    );
                  }}
                  className="btn-primary !px-4 !py-2"
                >
                  Review
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--success-soft)] text-[color:var(--success)]">
            {'✓'}
          </span>
          <p className="text-sm text-[color:var(--text-muted)]">
            Nothing is waiting on your input right now.
          </p>
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Direct reports" value={payload.summary.directReports} />
        <StatTile label="Awaiting me" value={payload.summary.awaitingMe} tone="brand" />
        <StatTile label="Team completion" value={`${String(payload.summary.teamCompletionPct)}%`} />
        <StatTile
          label="Team avg score"
          value={payload.summary.teamAverageScore?.toFixed(1) ?? '—'}
        />
      </section>

      <section className="surface-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Team score trend
            </h2>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
              Average final score per period. Periods with no scores stay as gaps, never zero.
            </p>
          </div>
          {payload.seriesOptions.length > 1 ? (
            <select
              value={seriesFilter}
              onChange={(event) => {
                setSeriesFilter(event.target.value);
              }}
              className="control-input !w-auto"
              aria-label="Filter team trend by Performance Review series"
            >
              <option value="">All series</option>
              {payload.seriesOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="mt-5">
          {trendSeries.length ? (
            <div className={`grid gap-5 ${trendSeries.length > 1 ? '2xl:grid-cols-2' : ''}`}>
              {trendSeries.map((series) => (
                <article
                  key={series.seriesId}
                  className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-5"
                >
                  <p className="text-lg font-semibold text-slate-900">
                    {series.performanceReviewName}
                  </p>
                  <p className="text-sm text-[color:var(--text-muted)]">{series.seriesLabel}</p>
                  <div className="mt-4">
                    <ScoreTrendChart
                      points={series.points.map((point) => ({
                        label: point.cycleName,
                        score: point.averageScore
                      }))}
                      height={170}
                      emptyTitle="No team scores yet"
                      emptyHint="A point appears once a period has a computed average"
                    />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              No trend data is available yet for your team.
            </p>
          )}
        </div>
      </section>

      <section className="surface-card p-6">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Direct reports</h2>
        <div className="mt-5 space-y-3">
          {payload.reports.length ? (
            payload.reports.map((report) => {
              const review = report.latestReview;

              return (
                <article
                  key={report.employee.id}
                  className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--surface-muted)] text-xs font-semibold text-[color:var(--text-muted)]">
                        {getInitials(report.employee.displayName)}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">{report.employee.displayName}</p>
                        <p className="text-xs text-[color:var(--text-soft)]">
                          {review
                            ? `${review.performanceReviewName} · ${review.cycleName}`
                            : report.employee.designation ?? 'No active review'}
                        </p>
                      </div>
                    </div>

                    {review ? (
                      <div className="flex flex-wrap items-center gap-4">
                        <StageStepper
                          employee={review.filledByEmployee}
                          manager={review.filledByManager}
                          hr={review.filledByHr}
                          currentStageRole={review.currentStageRole}
                        />
                        <div className="text-right">
                          {review.finalScoreBand ? (
                            <>
                              <p className="text-lg font-semibold text-slate-900">
                                {review.finalScore?.toFixed(1) ?? 'NA'}
                              </p>
                              <span className="status-pill-success">
                                {review.finalScoreBand.label}
                              </span>
                            </>
                          ) : (
                            <>
                              <p className="text-lg font-semibold text-[color:var(--text-soft)]">
                                &mdash;
                              </p>
                              <p className="text-[10px] text-[color:var(--text-soft)]">unscored</p>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            openEmployeeReviewList(report.employee.id);
                          }}
                          className={
                            review.currentStageRole === 'manager'
                              ? 'btn-primary !px-4 !py-2'
                              : 'btn-secondary !px-4 !py-2'
                          }
                        >
                          {review.currentStageRole === 'manager' ? 'Review' : 'View'}
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-[color:var(--text-soft)]">No active review</span>
                    )}
                  </div>
                </article>
              );
            })
          ) : (
            <p className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
              You have no direct reports with assigned Performance Reviews yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
