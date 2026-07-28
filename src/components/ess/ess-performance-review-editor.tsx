'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { PerformanceAttachmentInput } from '@/components/performance/performance-attachment-input';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type ReviewColumn = {
  id: string;
  columnName: string;
  dataType: 'text' | 'rating' | 'number' | 'date' | 'attachment' | 'computed';
  filledBy: 'owner' | 'employee' | 'manager' | 'hr' | 'system';
  type: 'fixed' | 'variable' | 'computed';
  isEditableForCurrentActor: boolean;
};

type ReviewRowCell = {
  performanceReviewColumnId: string;
  value: string;
  dataType: ReviewColumn['dataType'];
  filledBy: ReviewColumn['filledBy'];
  type: ReviewColumn['type'];
  isEditableForCurrentActor: boolean;
  source: 'template' | 'employee_review' | 'empty';
};

type CompletionStatus = 'na' | 'pending' | 'complete';
type WorkflowStatus = 'in_progress' | 'finalized';
type WorkflowRole = 'employee' | 'manager' | 'hr';

type ReviewDetailPayload = {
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
      filledByEmployee: CompletionStatus;
      filledByManager: CompletionStatus;
      filledByHr: CompletionStatus;
    };
    workflowStatus: WorkflowStatus;
    currentStageRole: WorkflowRole | null;
    stages: Array<{
      id: string;
      role: WorkflowRole;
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
  columns: ReviewColumn[];
  rows: Array<{
    rowOrder: number;
    isUsed: boolean;
    isTemplateRowComplete: boolean;
    cells: ReviewRowCell[];
  }>;
};

type EssPerformanceReviewEditorProps = {
  initialDetail: ReviewDetailPayload;
};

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

const getCellPlaceholder = (column: ReviewColumn) => {
  switch (column.dataType) {
    case 'rating':
      return '1 to 5';
    case 'number':
      return 'Numeric value';
    case 'date':
      return 'YYYY-MM-DD';
    case 'attachment':
      return 'Attachment reference';
    case 'computed':
      return 'System calculated';
    case 'text':
    default:
      return 'Enter value';
  }
};

const getWorkflowLabel = (value: WorkflowStatus) =>
  value === 'finalized' ? 'Finalized' : 'In progress';

const renderEditableInput = (input: {
  column: ReviewColumn;
  value: string;
  pending: boolean;
  onChange: (value: string) => void;
}) => {
  if (input.column.dataType === 'attachment') {
    return <PerformanceAttachmentInput value={input.value} pending={input.pending} onChange={input.onChange} />;
  }

  if (input.column.dataType === 'text') {
    return (
      <textarea
        value={input.value}
        onChange={(event) => {
          input.onChange(event.target.value);
        }}
        className="control-input min-h-[6.5rem] min-w-[14rem] resize-y"
        placeholder={getCellPlaceholder(input.column)}
        disabled={input.pending}
      />
    );
  }

  if (input.column.dataType === 'date') {
    return (
      <FormattedDateInput
                value={input.value}
        onChange={(event) => {
          input.onChange(event.target.value);
        }}
        className="control-input min-w-[12rem]"
        disabled={input.pending}
      />
    );
  }

  return (
    <input
      type="text"
      inputMode={
        input.column.dataType === 'rating' || input.column.dataType === 'number'
          ? 'decimal'
          : undefined
      }
      value={input.value}
      onChange={(event) => {
        input.onChange(event.target.value);
      }}
      className="control-input min-w-[12rem]"
      placeholder={getCellPlaceholder(input.column)}
      disabled={input.pending}
    />
  );
};

export function EssPerformanceReviewEditor({
  initialDetail
}: EssPerformanceReviewEditorProps) {
  const [detail, setDetail] = useState(initialDetail);
  const [rows, setRows] = useState(initialDetail.rows);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const canSubmit =
    detail.review.workflowStatus !== 'finalized' &&
    detail.review.currentStageRole === detail.review.currentActor;

  const updateCellValue = (
    rowOrder: number,
    performanceReviewColumnId: string,
    value: string
  ) => {
    setRows((current) =>
      current.map((row) =>
        row.rowOrder !== rowOrder
          ? row
          : {
              ...row,
              cells: row.cells.map((cell) =>
                cell.performanceReviewColumnId !== performanceReviewColumnId
                  ? cell
                  : {
                      ...cell,
                      value
                    }
              )
            }
      )
    );
  };

  const saveReview = () => {
    const editableCells = rows.flatMap((row) =>
      row.cells
        .filter((cell) => cell.isEditableForCurrentActor)
        .map((cell) => ({
          rowOrder: row.rowOrder,
          performanceReviewColumnId: cell.performanceReviewColumnId,
          value: cell.value
        }))
    );

    startTransition(async () => {
      try {
        setRequestError(null);
        setStatusMessage(null);
        const response = await requestJson<{ review: ReviewDetailPayload }>(
          `/api/ess/performance-reviews/${detail.review.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              versionToken: detail.review.versionToken,
              cells: editableCells
            })
          }
        );

        setDetail(response.review);
        setRows(response.review.rows);
        setStatusMessage('Your Performance Review values were saved.');
      } catch (saveError) {
        setRequestError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to save your Performance Review'
        );
      }
    });
  };

  const submitReview = () => {
    startTransition(async () => {
      try {
        setRequestError(null);
        setStatusMessage(null);
        const response = await requestJson<{ review: ReviewDetailPayload }>(
          `/api/ess/performance-reviews/${detail.review.id}/submit`,
          {
            method: 'POST',
            body: JSON.stringify({
              versionToken: detail.review.versionToken
            })
          }
        );

        setDetail(response.review);
        setRows(response.review.rows);
        setStatusMessage('Performance Review submitted.');
      } catch (submitError) {
        setRequestError(
          submitError instanceof Error
            ? submitError.message
            : 'Unable to submit your Performance Review'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/ess/performance" className="btn-secondary">
          Back to my list
        </Link>
      </div>

      <section className="grid gap-4 md:grid-cols-4">
        <StatCard
          label="Template"
          value={detail.template.templateName}
          hint={`Cycle ${detail.template.cycleName}`}
        />
        <StatCard
          label="Period"
          value={`${detail.template.periodStart} to ${detail.template.periodEnd}`}
          hint="The full grid stays shared across employee, manager, and HR."
          tone="neutral"
        />
        <StatCard
          label="Your role"
          value="EMPLOYEE"
          hint={
            detail.review.workflowStatus === 'finalized'
              ? 'This Performance Review is finalized.'
              : `Current turn: ${detail.review.currentStageRole ?? 'none'}.`
          }
          tone="warning"
        />
        <StatCard
          label="Workflow"
          value={getWorkflowLabel(detail.review.workflowStatus)}
          hint="Submit advances the Performance Review to the next participating role."
          tone={detail.review.workflowStatus === 'finalized' ? 'success' : 'brand'}
        />
      </section>

      <SectionCard
        title="Performance Review form"
        description={`Employee: ${detail.review.employee.displayName}. Performance Review: ${detail.performanceReview.name}.`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={saveReview} className="btn-primary" disabled={pending}>
              {pending ? 'Saving...' : 'Save my input'}
            </button>
            {canSubmit ? (
              <button
                type="button"
                onClick={submitReview}
                className="btn-secondary"
                disabled={pending}
              >
                Submit
              </button>
            ) : null}
          </div>
        }
      >
        {requestError ? <p className="feedback-error mb-4">{requestError}</p> : null}
        {statusMessage ? <p className="feedback-success mb-4">{statusMessage}</p> : null}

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
              {rows.map((row) => (
                <tr key={row.rowOrder}>
                  <td className="px-4 py-4 align-top font-semibold text-slate-900">
                    {row.rowOrder}
                  </td>
                  {row.cells.map((cell) => {
                    const column = detail.columns.find(
                      (item) => item.id === cell.performanceReviewColumnId
                    );

                    if (!column) {
                      return null;
                    }

                    return (
                      <td
                        key={`${String(row.rowOrder)}-${cell.performanceReviewColumnId}`}
                        className="px-4 py-4 align-top"
                      >
                        {cell.isEditableForCurrentActor ? (
                          renderEditableInput({
                            column,
                            value: cell.value,
                            pending,
                            onChange: (value) => {
                              updateCellValue(row.rowOrder, cell.performanceReviewColumnId, value);
                            }
                          })
                        ) : (
                          <div className="min-w-[12rem] rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50 px-3 py-3 text-sm text-[color:var(--text-muted)]">
                            <p>{cell.value.trim().length > 0 ? cell.value : 'Read only'}</p>
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
