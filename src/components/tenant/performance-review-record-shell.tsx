import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type PerformanceReviewRecordShellProps = {
  detail: {
    review: {
      id: string;
      tenantId: string;
      performanceReviewTemplateId: string;
      performanceReviewDefinitionId: string;
      employeeId: string;
      currentActor: 'employee' | 'manager' | 'hr';
      employee: {
        id: string;
        displayName: string;
        employeeCode: string | null;
        email: string;
        designation: string | null;
      };
      completion: {
        filledByEmployee: 'na' | 'pending' | 'complete';
        filledByManager: 'na' | 'pending' | 'complete';
        filledByHr: 'na' | 'pending' | 'complete';
      };
      workflowStatus: 'in_progress' | 'finalized';
      currentStageRole: 'employee' | 'manager' | 'hr' | null;
      stages: Array<{
        id: string;
        role: 'employee' | 'manager' | 'hr';
        sequence: number;
        status: 'pending' | 'submitted';
        submittedByMembershipId: string | null;
        submittedAt: string | null;
      }>;
      versionToken: string;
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
    template: {
      id: string;
      tenantId: string;
      performanceReviewDefinitionId: string;
      performanceReviewName: string;
      performanceReviewOwnedBy: 'hr' | 'manager';
      templateName: string;
      cycleName: string;
      periodStart: string;
      periodEnd: string;
      status: 'draft' | 'ready' | 'active' | 'closed';
    };
    performanceReview: {
      id: string;
      name: string;
      ownedBy: 'hr' | 'manager';
    };
    columns: Array<{
      id: string;
      columnName: string;
      dataType: 'text' | 'rating' | 'number' | 'date' | 'attachment' | 'computed';
      filledBy: 'owner' | 'employee' | 'manager' | 'hr' | 'system';
      type: 'fixed' | 'variable' | 'computed';
      isEditableForCurrentActor: boolean;
    }>;
    rows: Array<{
      rowOrder: number;
      isUsed: boolean;
      isTemplateRowComplete: boolean;
      cells: Array<{
        performanceReviewColumnId: string;
        value: string;
        dataType: 'text' | 'rating' | 'number' | 'date' | 'attachment' | 'computed';
        filledBy: 'owner' | 'employee' | 'manager' | 'hr' | 'system';
        type: 'fixed' | 'variable' | 'computed';
        isEditableForCurrentActor: boolean;
        source: 'template' | 'employee_review' | 'empty';
      }>;
    }>;
  };
  ownerPath: 'hr' | 'manager';
};

const getFlagLabel = (value: 'na' | 'pending' | 'complete') =>
  value === 'na' ? 'NA' : value === 'complete' ? 'Complete' : 'Pending';

const getCellToneClassName = (input: {
  isEditableForCurrentActor: boolean;
  source: 'template' | 'employee_review' | 'empty';
}) => {
  if (input.isEditableForCurrentActor) {
    return 'border-amber-200 bg-amber-50';
  }

  if (input.source === 'template') {
    return 'border-emerald-200 bg-emerald-50';
  }

  return 'border-[color:var(--border)] bg-slate-50';
};

export function PerformanceReviewRecordShell({
  detail,
  ownerPath
}: PerformanceReviewRecordShellProps) {
  const ownerLabel = ownerPath === 'hr' ? 'Work' : 'Reporting Manager';
  const backHref =
    ownerPath === 'hr'
      ? `/app/work/performance/${detail.template.id}/reviews`
      : `/ess/performance/${detail.template.id}/reviews`;

  return (
    <div className="space-y-6">
      <PageHeader
        label={ownerLabel}
        title={`${detail.review.employee.displayName} Performance Review`}
        subtitle={`Template: ${detail.template.templateName}. Performance Review: ${detail.performanceReview.name}. The full grid is shown here so the same employee record can later be completed by employee, manager, and HR.`}
        actions={
          <a href={backHref} className="btn-secondary">
            Back to list
          </a>
        }
      />

      <section className="grid gap-4 md:grid-cols-5">
        <StatCard
          label="Current actor"
          value={detail.review.currentActor.toUpperCase()}
          hint="This shell already marks which variable cells belong to the current role."
          tone="brand"
        />
        <StatCard
          label="Filled by employee"
          value={getFlagLabel(detail.review.completion.filledByEmployee)}
          hint="Derived from actual employee-owned saved values."
          tone={detail.review.completion.filledByEmployee === 'na' ? 'warning' : detail.review.completion.filledByEmployee === 'complete' ? 'success' : 'neutral'}
        />
        <StatCard
          label="Filled by manager"
          value={getFlagLabel(detail.review.completion.filledByManager)}
          hint="Derived from actual manager-owned saved values."
          tone={detail.review.completion.filledByManager === 'na' ? 'warning' : detail.review.completion.filledByManager === 'complete' ? 'success' : 'neutral'}
        />
        <StatCard
          label="Filled by HR"
          value={getFlagLabel(detail.review.completion.filledByHr)}
          hint="Derived from actual HR-owned saved values."
          tone={detail.review.completion.filledByHr === 'na' ? 'warning' : detail.review.completion.filledByHr === 'complete' ? 'success' : 'neutral'}
        />
        <StatCard
          label="Final score"
          value={
            detail.review.finalScoreBand
              ? (detail.review.finalScore?.toFixed(2) ?? 'NA')
              : 'NA'
          }
          hint={
            detail.review.finalScoreBand
              ? `Band: ${detail.review.finalScoreBand.label}`
              : 'No final score is configured yet for this Performance Review.'
          }
          tone={detail.review.finalScoreBand ? 'success' : 'neutral'}
        />
      </section>

      <SectionCard
        title="Performance Review form"
        description={`Employee: ${detail.review.employee.displayName}. Cycle: ${detail.template.cycleName}. Period: ${detail.template.periodStart} to ${detail.template.periodEnd}.`}
      >
        <div className="mb-5 rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-4 text-sm leading-7 text-[color:var(--text-muted)]">
          Owner-fixed values are shown from template preparation. Role-owned variable cells are marked so the same employee Performance Review record can later be completed by employee, manager, and HR.
        </div>

        <div className="overflow-x-auto rounded-[var(--radius-xl)] border border-[color:var(--border)]">
          <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
            <thead className="bg-[color:var(--surface-muted)] text-left text-[color:var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Row</th>
                {detail.columns.map((column) => (
                  <th key={column.id} className="min-w-[15rem] px-4 py-3 font-semibold">
                    <div className="space-y-1">
                      <p>{column.columnName}</p>
                      <p className="text-xs uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        {column.filledBy} + {column.type}
                      </p>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border)] bg-white">
              {detail.rows.map((row) => (
                <tr key={row.rowOrder}>
                  <td className="px-4 py-4 align-top font-semibold text-slate-900">
                    <div className="space-y-2">
                      <span>{row.rowOrder}</span>
                      <span
                        className={
                          row.isUsed
                            ? row.isTemplateRowComplete
                              ? 'status-pill-success'
                              : 'status-pill-warning'
                            : 'status-pill-neutral'
                        }
                      >
                        {row.isUsed ? 'Prepared' : 'Unused'}
                      </span>
                    </div>
                  </td>
                  {row.cells.map((cell) => (
                    <td
                      key={`${String(row.rowOrder)}-${cell.performanceReviewColumnId}`}
                      className="px-4 py-4 align-top"
                    >
                      <div
                        className={`min-w-[12rem] rounded-[var(--radius-lg)] border px-3 py-3 text-sm ${getCellToneClassName(
                          {
                            isEditableForCurrentActor: cell.isEditableForCurrentActor,
                            source: cell.source
                          }
                        )}`}
                      >
                        <p className="whitespace-pre-wrap text-slate-900">
                          {cell.value.trim().length > 0 ? cell.value : 'No value yet'}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span
                            className={
                              cell.isEditableForCurrentActor
                                ? 'status-pill-warning'
                                : cell.source === 'template'
                                  ? 'status-pill-success'
                                  : 'status-pill-neutral'
                            }
                          >
                            {cell.isEditableForCurrentActor
                              ? 'Your field'
                              : cell.source === 'template'
                                ? 'Prepared'
                                : 'Read only'}
                          </span>
                        </div>
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
