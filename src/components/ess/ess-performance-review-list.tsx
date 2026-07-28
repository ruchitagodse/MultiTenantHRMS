'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { ScoreTrendChart } from '@/components/ess/score-trend-chart';

type StageFlag = 'na' | 'pending' | 'complete';

type EssPerformanceReviewSummary = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  performanceReviewDefinitionId: string;
  seriesId: string;
  performanceReviewName: string;
  performanceReviewOwnedBy: 'hr' | 'manager';
  templateName: string;
  cycleName: string;
  periodStart: string;
  periodEnd: string;
  templateStatus: 'draft' | 'ready' | 'active' | 'closed';
  filledByEmployee: StageFlag;
  filledByManager: StageFlag;
  filledByHr: StageFlag;
  workflowStatus: 'in_progress' | 'finalized';
  currentStageRole: 'employee' | 'manager' | 'hr' | null;
  finalScore: number | null;
  finalScoreBand: {
    id: string;
    label: string;
    color: string | null;
  } | null;
  finalScoreComputedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type EssPerformanceReviewTrendPoint = {
  employeePerformanceReviewId: string;
  cycleName: string;
  periodStart: string;
  periodEnd: string;
  finalScore: number | null;
  finalScoreBandLabel: string | null;
  templateStatus: 'draft' | 'ready' | 'active' | 'closed';
};

type EssPerformanceReviewListPayload = {
  actorEmployee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
  };
  summary: {
    assignedReviews: number;
    employeeCompleted: number;
    employeePending: number;
    averageScore: number | null;
  };
  seriesOptions: Array<{
    value: string;
    label: string;
  }>;
  trendSeries: Array<{
    seriesId: string;
    seriesLabel: string;
    performanceReviewName: string;
    points: EssPerformanceReviewTrendPoint[];
  }>;
  performanceReviews: EssPerformanceReviewSummary[];
};

type EssPerformanceReviewListProps = {
  initialPayload: EssPerformanceReviewListPayload;
};

type QuickFilter = 'all' | 'awaiting' | 'in_review' | 'finalized';
type ReviewStageState = 'awaiting' | 'in_review' | 'finalized' | 'closed';

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const formatTemplateStatusLabel = (
  status: 'draft' | 'ready' | 'active' | 'closed'
) => {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'ready':
      return 'Ready';
    case 'active':
      return 'Active';
    case 'closed':
      return 'Closed';
    default:
      return status;
  }
};

const getTemplateStatusClassName = (
  status: 'draft' | 'ready' | 'active' | 'closed'
) => {
  switch (status) {
    case 'closed':
      return 'status-pill-neutral';
    case 'active':
      return 'status-pill-success';
    case 'ready':
      return 'status-pill-brand';
    case 'draft':
      return 'status-pill-warning';
    default:
      return 'status-pill-neutral';
  }
};

const getReviewStageState = (review: EssPerformanceReviewSummary): ReviewStageState => {
  if (review.workflowStatus === 'finalized') {
    return 'finalized';
  }

  if (review.currentStageRole === 'employee') {
    return 'awaiting';
  }

  if (review.currentStageRole === 'manager' || review.currentStageRole === 'hr') {
    return 'in_review';
  }

  return 'closed';
};

const getPendingRoleSubmissionLabel = (
  role: EssPerformanceReviewSummary['currentStageRole']
) => {
  if (role === 'hr') {
    return 'Awaiting HR submission';
  }

  if (role === 'manager') {
    return 'Awaiting manager submission';
  }

  return 'Awaiting submission';
};

const getWorkflowLabel = (review: EssPerformanceReviewSummary) => {
  switch (getReviewStageState(review)) {
    case 'finalized':
      return 'Finalized';
    case 'awaiting':
      return 'It’s your turn';
    case 'in_review':
      return getPendingRoleSubmissionLabel(review.currentStageRole);
    default:
      return 'Closed';
  }
};

const getWorkflowPillClassName = (review: EssPerformanceReviewSummary) => {
  switch (getReviewStageState(review)) {
    case 'finalized':
      return 'status-pill-success';
    case 'awaiting':
      return 'status-pill-brand';
    case 'in_review':
      return 'status-pill-warning';
    default:
      return 'status-pill-neutral';
  }
};

const getDashboardHeroConfig = (
  reviews: EssPerformanceReviewSummary[]
): {
  review: EssPerformanceReviewSummary;
  title: string;
  description: string;
  actionLabel: string;
  className: string;
} | null => {
  const awaitingReview = reviews.find((review) => getReviewStageState(review) === 'awaiting');

  if (awaitingReview) {
    const extraCount = reviews.filter((review) => getReviewStageState(review) === 'awaiting').length - 1;

    return {
      review: awaitingReview,
      title: `It’s your turn — ${awaitingReview.performanceReviewName} · ${awaitingReview.cycleName}`,
      description: `Your input is due for the active period (${awaitingReview.periodStart} → ${awaitingReview.periodEnd}).${
        extraCount > 0 ? ` ${String(extraCount)} more waiting on you.` : ''
      }`,
      actionLabel: 'Open & fill',
      className:
        'flex flex-wrap items-center gap-4 rounded-[var(--radius-xl)] border border-[color:var(--brand)] bg-[color:var(--brand-soft)] p-5'
    };
  }

  const inReview = reviews.find((review) => getReviewStageState(review) === 'in_review');

  if (inReview) {
    return {
      review: inReview,
      title: `${getPendingRoleSubmissionLabel(inReview.currentStageRole)} — ${inReview.performanceReviewName} · ${inReview.cycleName}`,
      description: `Your input is already submitted. This Performance Review is now waiting for ${
        inReview.currentStageRole === 'hr' ? 'HR' : 'manager'
      } submission for the active period (${inReview.periodStart} → ${inReview.periodEnd}).`,
      actionLabel: 'View',
      className:
        'flex flex-wrap items-center gap-4 rounded-[var(--radius-xl)] border border-[color:var(--warning)] bg-[color:var(--warning-soft)] p-5'
    };
  }

  return null;
};

type StageStepperProps = {
  employee: StageFlag;
  manager: StageFlag;
  hr: StageFlag;
  currentStageRole: 'employee' | 'manager' | 'hr' | null;
};

function StageStepper({ employee, manager, hr, currentStageRole }: StageStepperProps) {
  const steps = [
    { key: 'employee', label: 'You', flag: employee },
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

type TrendChartProps = {
  points: EssPerformanceReviewTrendPoint[];
};

function TrendChart({ points }: TrendChartProps) {
  return (
    <ScoreTrendChart
      points={points.map((point) => ({ label: point.cycleName, score: point.finalScore }))}
      height={168}
      emptyHint="Your first result appears here once a review is finalized"
    />
  );
}

type PeriodTimelineProps = {
  points: EssPerformanceReviewTrendPoint[];
};

function PeriodTimeline({ points }: PeriodTimelineProps) {
  if (!points.length) {
    return null;
  }

  return (
    <div className="relative mt-5">
      <div className="absolute left-[12.5%] right-[12.5%] top-[7px] h-0.5 bg-[color:var(--border-strong)]" />
      <div
        className="relative grid gap-2"
        style={{ gridTemplateColumns: `repeat(${String(points.length)}, minmax(0, 1fr))` }}
      >
        {points.map((point) => {
          const scored = point.finalScore !== null;
          const active = point.templateStatus === 'active';
          const dotClass = active
            ? 'border-[color:var(--brand)] bg-[color:var(--brand)]'
            : scored
              ? 'border-[color:var(--success)] bg-[color:var(--success)]'
              : 'border-[color:var(--border-strong)] bg-white';

          return (
            <div
              key={point.employeePerformanceReviewId}
              className="flex flex-col items-center gap-1 text-center"
            >
              <span className={`z-10 h-4 w-4 rounded-full border-2 ${dotClass}`} />
              <span className="text-xs font-semibold text-slate-800">{point.cycleName}</span>
              <span className="text-base font-semibold text-slate-900">
                {scored ? (
                  point.finalScore?.toFixed(1)
                ) : (
                  <span className="text-[color:var(--text-soft)]">&mdash;</span>
                )}
              </span>
              <span className={getTemplateStatusClassName(point.templateStatus)}>
                {formatTemplateStatusLabel(point.templateStatus)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type StatTileProps = {
  label: string;
  value: string | number;
  tone?: 'brand' | 'muted';
};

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

type ReviewCardProps = {
  review: EssPerformanceReviewSummary;
  onOpen: (review: EssPerformanceReviewSummary) => void;
  pending: boolean;
};

function ReviewCard({ review, onOpen, pending }: ReviewCardProps) {
  const stageState = getReviewStageState(review);
  const isAwaiting = stageState === 'awaiting';

  return (
    <article
      className={`rounded-[var(--radius-xl)] border bg-white p-4 ${
        isAwaiting ? 'border-[color:var(--brand)]' : 'border-[color:var(--border)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">
            {review.performanceReviewName}{' '}
            <span className="font-normal text-[color:var(--text-muted)]">
              &middot; {review.cycleName}
            </span>
          </p>
          <p className="mt-1 text-xs text-[color:var(--text-soft)]">
            {review.periodStart} &rarr; {review.periodEnd}
          </p>
        </div>
        <span className={getWorkflowPillClassName(review)}>{getWorkflowLabel(review)}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <StageStepper
          employee={review.filledByEmployee}
          manager={review.filledByManager}
          hr={review.filledByHr}
          currentStageRole={review.currentStageRole}
        />
        <div className="flex items-center gap-4">
          <div className="text-right">
            {review.finalScoreBand ? (
              <>
                <p className="text-lg font-semibold text-slate-900">
                  {review.finalScore?.toFixed(1) ?? 'NA'}
                </p>
                <span className="status-pill-success">{review.finalScoreBand.label}</span>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold text-[color:var(--text-soft)]">&mdash;</p>
                <p className="text-[10px] text-[color:var(--text-soft)]">unscored</p>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onOpen(review);
            }}
            className={isAwaiting ? 'btn-primary !px-4 !py-2' : 'btn-secondary !px-4 !py-2'}
            disabled={pending}
          >
            {isAwaiting ? 'Open & fill' : 'View'}
          </button>
        </div>
      </div>
    </article>
  );
}

export function EssPerformanceReviewList({
  initialPayload
}: EssPerformanceReviewListProps) {
  const [payload, setPayload] = useState(initialPayload);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'reviews'>('dashboard');
  const [dashboardPerformanceReviewName, setDashboardPerformanceReviewName] = useState(
    () => initialPayload.performanceReviews[0]?.performanceReviewName ?? ''
  );
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [filters, setFilters] = useState({
    seriesId: '',
    performanceReviewName: '',
    templateName: '',
    cycleName: '',
    periodStartFrom: '',
    periodEndTo: ''
  });
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const dashboardPerformanceReviewOptions = Array.from(
    new Set(payload.performanceReviews.map((review) => review.performanceReviewName))
  ).sort((left, right) => left.localeCompare(right));

  const dashboardTrendSeries = dashboardPerformanceReviewName
    ? payload.trendSeries.filter(
        (series) => series.performanceReviewName === dashboardPerformanceReviewName
      )
    : payload.trendSeries;

  const dashboardScoredReviews = payload.performanceReviews.filter(
    (review) => review.finalScore !== null
  );

  const dashboardSummary = {
    assignedReviews: payload.performanceReviews.length,
    awaitingYou: payload.performanceReviews.filter(
      (review) => getReviewStageState(review) === 'awaiting'
    ).length,
    inReview: payload.performanceReviews.filter(
      (review) => getReviewStageState(review) === 'in_review'
    ).length,
    finalized: payload.performanceReviews.filter(
      (review) => getReviewStageState(review) === 'finalized'
    ).length,
    averageScore: dashboardScoredReviews.length
      ? Number(
          (
            dashboardScoredReviews.reduce(
              (sum, review) => sum + (review.finalScore ?? 0),
              0
            ) / dashboardScoredReviews.length
          ).toFixed(2)
        )
      : null
  };

  const dashboardHero = getDashboardHeroConfig(payload.performanceReviews);

  const openReview = (review: EssPerformanceReviewSummary) => {
    router.push(`/ess/performance/my/${review.id}`);
  };

  const quickCounts = useMemo(() => {
    const counts = { all: 0, awaiting: 0, in_review: 0, finalized: 0 };
    payload.performanceReviews.forEach((review) => {
      counts.all += 1;
      const state = getReviewStageState(review);
      if (state === 'awaiting') {
        counts.awaiting += 1;
      } else if (state === 'in_review') {
        counts.in_review += 1;
      } else if (state === 'finalized') {
        counts.finalized += 1;
      }
    });
    return counts;
  }, [payload.performanceReviews]);

  const visibleReviews = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return payload.performanceReviews.filter((review) => {
      const state = getReviewStageState(review);
      if (quickFilter === 'awaiting' && state !== 'awaiting') {
        return false;
      }
      if (quickFilter === 'in_review' && state !== 'in_review') {
        return false;
      }
      if (quickFilter === 'finalized' && state !== 'finalized') {
        return false;
      }
      if (!search) {
        return true;
      }
      return (
        review.performanceReviewName.toLowerCase().includes(search) ||
        review.cycleName.toLowerCase().includes(search) ||
        review.templateName.toLowerCase().includes(search)
      );
    });
  }, [payload.performanceReviews, quickFilter, searchTerm]);

  const reviewGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      title: string;
      dotClass: string;
      reviews: EssPerformanceReviewSummary[];
    }> = [
      {
        key: 'awaiting',
        title: 'Needs your input',
        dotClass: 'bg-[color:var(--brand)]',
        reviews: []
      },
      {
        key: 'in_review',
        title: 'In review',
        dotClass: 'bg-[color:var(--warning)]',
        reviews: []
      },
      {
        key: 'finalized',
        title: 'Finalized',
        dotClass: 'bg-[color:var(--success)]',
        reviews: []
      },
      {
        key: 'closed',
        title: 'Closed',
        dotClass: 'bg-[color:var(--text-soft)]',
        reviews: []
      }
    ];

    visibleReviews.forEach((review) => {
      const state = getReviewStageState(review);
      const group = groups.find((item) => item.key === state);
      (group ?? groups[groups.length - 1]).reviews.push(review);
    });

    return groups.filter((group) => group.reviews.length > 0);
  }, [visibleReviews]);

  const loadReviews = (nextFilters = filters) => {
    startTransition(async () => {
      try {
        setRequestError(null);
        const query = new URLSearchParams();

        if (nextFilters.seriesId) {
          query.set('seriesId', nextFilters.seriesId);
        }

        if (nextFilters.performanceReviewName.trim()) {
          query.set('performanceReviewName', nextFilters.performanceReviewName.trim());
        }

        if (nextFilters.templateName.trim()) {
          query.set('templateName', nextFilters.templateName.trim());
        }

        if (nextFilters.cycleName.trim()) {
          query.set('cycleName', nextFilters.cycleName.trim());
        }

        if (nextFilters.periodStartFrom) {
          query.set('periodStartFrom', nextFilters.periodStartFrom);
        }

        if (nextFilters.periodEndTo) {
          query.set('periodEndTo', nextFilters.periodEndTo);
        }

        const response = await requestJson<EssPerformanceReviewListPayload>(
          `/api/ess/performance-reviews?${query.toString()}`
        );
        setPayload(response);
      } catch (loadError) {
        setRequestError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load your Performance Reviews'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Employee Self-Service"
        title="My Performance Review"
        subtitle="View your assigned Performance Reviews, progress, current score, and trend here."
      />

      <section className="surface-card p-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              activeTab === 'dashboard'
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('reviews');
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              activeTab === 'reviews'
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
            }`}
          >
            My reviews
          </button>
        </div>
      </section>

      {activeTab === 'dashboard' ? (
        <>
          {dashboardHero ? (
            <section className={dashboardHero.className}>
              <div className="min-w-[200px] flex-1">
                <p className="font-semibold text-[color:var(--brand-deep)]">
                  {dashboardHero.title}
                </p>
                <p className="mt-1 text-sm text-[color:var(--brand-deep)]">
                  {dashboardHero.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  openReview(dashboardHero.review);
                }}
                className="btn-primary"
                disabled={pending}
              >
                {dashboardHero.actionLabel}
              </button>
            </section>
          ) : (
            <section className="flex items-center gap-3 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--success-soft)] text-[color:var(--success)]">
                {'✓'}
              </span>
              <p className="text-sm text-[color:var(--text-muted)]">
                You&rsquo;re all caught up &mdash; nothing is waiting on your input right now.
              </p>
            </section>
          )}

          <section className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <StatTile
              label="Avg score"
              value={dashboardSummary.averageScore?.toFixed(1) ?? '—'}
              tone="brand"
            />
            <StatTile label="Assigned" value={dashboardSummary.assignedReviews} />
            <StatTile label="Awaiting you" value={dashboardSummary.awaitingYou} />
            <StatTile label="In review" value={dashboardSummary.inReview} />
            <StatTile label="Finalized" value={dashboardSummary.finalized} />
          </section>

          <SectionCard
            title="My Performance Review trends"
            description="See how each Performance Review series is moving across periods. Missing scores stay unscored, never zero."
            actions={
              <select
                value={dashboardPerformanceReviewName}
                onChange={(event) => {
                  setDashboardPerformanceReviewName(event.target.value);
                }}
                className="control-input !w-auto"
                aria-label="Filter trends by Performance Review"
              >
                <option value="">All Performance Reviews</option>
                {dashboardPerformanceReviewOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            }
          >
            {dashboardTrendSeries.length ? (
              <div
                className={`grid gap-5 ${
                  dashboardTrendSeries.length > 1 ? '2xl:grid-cols-2' : ''
                }`}
              >
                {dashboardTrendSeries.map((series) => {
                  const latestScoredPoint = [...series.points]
                    .reverse()
                    .find((point) => point.finalScore !== null);
                  const scoredPointCount = series.points.filter(
                    (point) => point.finalScore !== null
                  ).length;

                  return (
                    <article
                      key={series.seriesId}
                      className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-lg font-semibold text-slate-900">
                            {series.performanceReviewName}
                          </p>
                          <p className="text-sm text-[color:var(--text-muted)]">
                            {series.seriesLabel}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-medium text-[color:var(--text-soft)]">
                            Latest score
                          </p>
                          <p className="text-xl font-semibold text-slate-900">
                            {latestScoredPoint?.finalScore?.toFixed(2) ?? 'NA'}
                          </p>
                          <p className="text-xs text-[color:var(--text-muted)]">
                            {latestScoredPoint?.finalScoreBandLabel ??
                              `${String(scoredPointCount)} of ${String(series.points.length)} scored`}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4">
                        <TrendChart points={series.points} />
                      </div>

                      <PeriodTimeline points={series.points} />
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[color:var(--text-muted)]">
                No trend data is available for this Performance Review filter.
              </p>
            )}
          </SectionCard>
        </>
      ) : (
        <SectionCard
          title="My reviews"
          description="Find a review and open it. Your turn comes first."
        >
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={searchTerm}
              onChange={(event) => {
                setSearchTerm(event.target.value);
              }}
              className="control-input max-w-xs flex-1"
              placeholder="Search review or cycle"
              aria-label="Search reviews"
            />
            <button
              type="button"
              onClick={() => {
                setMoreFiltersOpen((current) => !current);
              }}
              className="btn-secondary"
            >
              {moreFiltersOpen ? 'Hide filters' : 'More filters'}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                { key: 'all', label: 'All', count: quickCounts.all },
                { key: 'awaiting', label: 'Awaiting me', count: quickCounts.awaiting },
                { key: 'in_review', label: 'In review', count: quickCounts.in_review },
                { key: 'finalized', label: 'Finalized', count: quickCounts.finalized }
              ] as Array<{ key: QuickFilter; label: string; count: number }>
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setQuickFilter(chip.key);
                }}
                className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                  quickFilter === chip.key
                    ? 'border-[color:var(--brand)] bg-[color:var(--brand)] text-white'
                    : 'border-[color:var(--border)] text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
                }`}
              >
                {chip.label}
                <span className="ml-1 opacity-70">{chip.count}</span>
              </button>
            ))}
          </div>

          {moreFiltersOpen ? (
            <div className="mt-5 grid gap-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_11rem_11rem_auto]">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Series
                <select
                  value={filters.seriesId}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      seriesId: event.target.value
                    }));
                  }}
                  className="control-input"
                >
                  <option value="">All series</option>
                  {payload.seriesOptions.map((series) => (
                    <option key={series.value} value={series.value}>
                      {series.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Performance Review
                <input
                  value={filters.performanceReviewName}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      performanceReviewName: event.target.value
                    }));
                  }}
                  className="control-input"
                  placeholder="Search Performance Review"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Template name
                <input
                  value={filters.templateName}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      templateName: event.target.value
                    }));
                  }}
                  className="control-input"
                  placeholder="Search template"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Cycle name
                <input
                  value={filters.cycleName}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      cycleName: event.target.value
                    }));
                  }}
                  className="control-input"
                  placeholder="Search cycle"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Period from
                <FormattedDateInput
                                    value={filters.periodStartFrom}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      periodStartFrom: event.target.value
                    }));
                  }}
                  className="control-input"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Period to
                <FormattedDateInput
                                    value={filters.periodEndTo}
                  onChange={(event) => {
                    setFilters((current) => ({
                      ...current,
                      periodEndTo: event.target.value
                    }));
                  }}
                  className="control-input"
                />
              </label>
              <div className="flex items-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    loadReviews(filters);
                  }}
                  className="btn-secondary"
                  disabled={pending}
                >
                  Apply filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const resetFilters = {
                      seriesId: '',
                      performanceReviewName: '',
                      templateName: '',
                      cycleName: '',
                      periodStartFrom: '',
                      periodEndTo: ''
                    };
                    setFilters(resetFilters);
                    loadReviews(resetFilters);
                  }}
                  className="btn-secondary"
                  disabled={pending}
                >
                  Reset
                </button>
              </div>
            </div>
          ) : null}

          {requestError ? <p className="feedback-error mt-4">{requestError}</p> : null}
          {pending ? (
            <p className="mt-4 text-sm text-[color:var(--text-muted)]">
              Loading your Performance Reviews...
            </p>
          ) : null}

          <div className="mt-6 space-y-6">
            {reviewGroups.length ? (
              reviewGroups.map((group) => (
                <div key={group.key}>
                  <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-[color:var(--text-muted)]">
                    <span className={`h-2 w-2 rounded-full ${group.dotClass}`} />
                    {group.title} &middot; {group.reviews.length}
                  </p>
                  <div className="space-y-3">
                    {group.reviews.map((review) => (
                      <ReviewCard
                        key={review.id}
                        review={review}
                        onOpen={openReview}
                        pending={pending}
                      />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
                No assigned Performance Reviews match the current filters.
              </p>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
