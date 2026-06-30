'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ScoreTrendChart } from '@/components/ess/score-trend-chart';
import { CategoryBarChart } from '@/components/ess/category-bar-chart';
import type { HrPerformanceDashboardPayload } from '@/modules/performance-settings';

type HrPerformanceDashboardProps = {
  initialPayload: HrPerformanceDashboardPayload;
};

type StatTileProps = { label: string; value: string | number; tone?: 'brand' | 'danger' | 'muted' };

function StatTile({ label, value, tone = 'muted' }: StatTileProps) {
  const valueColor =
    tone === 'brand'
      ? 'text-[color:var(--brand)]'
      : tone === 'danger'
        ? 'text-[color:var(--danger)]'
        : 'text-slate-900';

  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white px-4 py-3">
      <p className="text-xs font-medium text-[color:var(--text-muted)]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${valueColor}`}>{value}</p>
    </div>
  );
}

export function HrPerformanceDashboard({ initialPayload }: HrPerformanceDashboardProps) {
  const [payload] = useState(initialPayload);
  const [seriesFilter, setSeriesFilter] = useState(
    () => initialPayload.seriesOptions[0]?.value ?? ''
  );
  const router = useRouter();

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
          <p className="text-lg font-semibold text-[color:var(--brand-deep)]">
            Waiting on me · {String(payload.waitingOnMe.length)}
          </p>
          <div className="mt-4 space-y-3">
            {payload.waitingOnMe.slice(0, 3).map((review) => (
              <article
                key={review.employeePerformanceReviewId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-white/80 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-semibold text-[color:var(--brand)]">
                    {review.employeeDisplayName
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((part) => part.charAt(0).toUpperCase())
                      .join('') || 'PR'}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[color:var(--brand-deep)]">
                      {review.employeeDisplayName}
                    </p>
                    <p className="truncate text-sm text-[color:var(--text-muted)]">
                      {review.performanceReviewName} · {review.cycleName} — HR input due
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    router.push(
                      `/app/work/performance/${review.performanceReviewTemplateId}/reviews/${review.employeePerformanceReviewId}`
                    );
                  }}
                  className="btn-primary !px-5 !py-2"
                >
                  Review
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--success-soft)] text-[color:var(--success)]">
            {'✓'}
          </span>
          <p className="text-sm text-[color:var(--text-muted)]">
            No Performance Reviews are waiting on your input right now.
          </p>
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatTile label="Reviews" value={payload.summary.totalReviews} />
        <StatTile label="Employees" value={payload.summary.employeesReviewed} />
        <StatTile label="Finalized" value={`${String(payload.summary.finalizedPct)}%`} tone="brand" />
        <StatTile label="Avg score" value={payload.summary.averageScore?.toFixed(1) ?? '—'} />
        <StatTile
          label="Overdue rounds"
          value={payload.summary.overdueRounds}
          tone={payload.summary.overdueRounds > 0 ? 'danger' : 'muted'}
        />
      </section>

      <section className="surface-card p-6">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Band distribution</h2>
        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
          How scored employees fall across the tenant score bands.
        </p>
        <div className="mt-5">
          <CategoryBarChart
            data={payload.bandDistribution}
            height={220}
            emptyTitle="No scored reviews yet"
            emptyHint="Bands fill in once reviews are finalized and scored"
          />
        </div>
      </section>

      <section className="surface-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Score trend</h2>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
              Tenant-wide average final score per period. Unscored periods stay as gaps.
            </p>
          </div>
          {payload.seriesOptions.length > 1 ? (
            <select
              value={seriesFilter}
              onChange={(event) => {
                setSeriesFilter(event.target.value);
              }}
              className="control-input !w-auto"
              aria-label="Filter trend by Performance Review series"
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
              No trend data is available yet.
            </p>
          )}
        </div>
      </section>

      <section className="surface-card p-6">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Overdue rounds</h2>
        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
          Active rounds whose period has ended but still have unfinished reviews.
        </p>
        <div className="mt-5 space-y-3">
          {payload.overdue.length ? (
            payload.overdue.map((round) => (
              <article
                key={round.performanceReviewTemplateId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="h-2 w-2 rounded-full bg-[color:var(--danger)]" />
                  <div>
                    <p className="font-semibold text-slate-900">
                      {round.performanceReviewName}{' '}
                      <span className="font-normal text-[color:var(--text-muted)]">
                        &middot; {round.cycleName}
                      </span>
                    </p>
                    <p className="text-xs text-[color:var(--text-soft)]">
                      Ended {round.periodEnd}
                    </p>
                  </div>
                </div>
                <span className="status-pill-warning">
                  {String(round.pendingCount)} unfinished
                </span>
              </article>
            ))
          ) : (
            <p className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
              No overdue rounds. Everything past its period is finalized.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
