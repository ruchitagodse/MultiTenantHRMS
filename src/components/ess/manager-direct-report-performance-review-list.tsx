'use client';

import { useRouter } from 'next/navigation';
import {
  PageHeader,
  SectionCard
} from '@/components/ui/workspace-primitives';
import type { ManagerDirectReportPerformanceReviewsPayload } from '@/modules/performance-settings';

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

function StatTile({
  label,
  value
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white px-4 py-3">
      <p className="text-xs font-medium text-[color:var(--text-muted)]">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
    </div>
  );
}

const getWorkflowActionLabel = (
  review: ManagerDirectReportPerformanceReviewsPayload['performanceReviews'][number]
) => (review.currentStageRole === 'manager' ? 'Review' : 'View');

export function ManagerDirectReportPerformanceReviewList({
  initialPayload
}: {
  initialPayload: ManagerDirectReportPerformanceReviewsPayload;
}) {
  const router = useRouter();

  return (
    <div className="space-y-6">
      <PageHeader
        label="Reporting Manager"
        title={initialPayload.employee.displayName}
        subtitle="View all Performance Reviews assigned to this direct report, then open the exact review you want to check or fill."
        actions={
          <button
            type="button"
            onClick={() => {
              router.push('/ess/performance/manage');
            }}
            className="btn-secondary"
          >
            Back
          </button>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Assigned reviews" value={initialPayload.summary.assignedReviews} />
        <StatTile label="Awaiting manager" value={initialPayload.summary.awaitingManager} />
        <StatTile label="Finalized" value={initialPayload.summary.finalized} />
        <StatTile
          label="Avg score"
          value={initialPayload.summary.averageScore?.toFixed(1) ?? '—'}
        />
      </section>

      <SectionCard
        title="Performance Reviews"
        description={`Employee: ${initialPayload.employee.employeeCode ?? 'No employee code'} · ${initialPayload.employee.email}`}
      >
        <div className="space-y-3">
          {initialPayload.performanceReviews.length ? (
            initialPayload.performanceReviews.map((review) => (
              <article
                key={review.id}
                className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {review.performanceReviewName}{' '}
                      <span className="font-normal text-[color:var(--text-muted)]">
                        · {review.cycleName}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                      {review.templateName} · {review.periodStart} → {review.periodEnd}
                    </p>
                  </div>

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
                            —
                          </p>
                          <p className="text-[10px] text-[color:var(--text-soft)]">unscored</p>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        router.push(
                          `/ess/performance/${review.performanceReviewTemplateId}/reviews/${review.id}`
                        );
                      }}
                      className={
                        review.currentStageRole === 'manager'
                          ? 'btn-primary !px-4 !py-2'
                          : 'btn-secondary !px-4 !py-2'
                      }
                    >
                      {getWorkflowActionLabel(review)}
                    </button>
                  </div>
                </div>
              </article>
            ))
          ) : (
            <p className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
              No Performance Reviews are assigned to this direct report yet.
            </p>
          )}
        </div>
      </SectionCard>
    </div>
  );
}
