'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useState, useTransition } from 'react';
import { PerformanceAttachmentInput } from '@/components/performance/performance-attachment-input';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type PreparationColumn = {
  id: string;
  columnName: string;
  dataType: 'text' | 'rating' | 'number' | 'date' | 'attachment' | 'computed';
  filledBy: 'owner' | 'employee' | 'manager' | 'hr' | 'system';
  type: 'fixed' | 'variable' | 'computed';
  isEditable: boolean;
};

type PreparationRowCell = {
  performanceReviewColumnId: string;
  value: string;
  isEditable: boolean;
  dataType: PreparationColumn['dataType'];
};

type PreparationRow = {
  rowOrder: number;
  isUsed: boolean;
  isComplete: boolean;
  hasAnyValue: boolean;
  cells: PreparationRowCell[];
};

type PreparationPayload = {
  template: {
    id: string;
    templateName: string;
    status: 'draft' | 'ready' | 'active' | 'closed';
    performanceReviewName: string;
    performanceReviewOwnedBy: 'hr' | 'manager';
    cycleName: string;
    periodStart: string;
    periodEnd: string;
  };
  performanceReview: {
    id: string;
    name: string;
    ownedBy: 'hr' | 'manager';
  };
  columns: PreparationColumn[];
  rows: PreparationRow[];
  completion: {
    isComplete: boolean;
    usedRowCount: number;
    editableColumnCount: number;
    statusAfterSave: 'draft' | 'active';
  };
};

type PerformanceTemplatePrepareWorkspaceProps = {
  initialPreparation: PreparationPayload;
  ownerPath: 'hr' | 'manager';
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

const getCellPlaceholder = (column: PreparationColumn) => {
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

const getDisabledReason = (column: PreparationColumn) => {
  if (column.type === 'computed' || column.filledBy === 'system') {
    return 'System calculated later';
  }

  return 'Filled later on employee Performance Review';
};

const getEditablePrepareInput = (input: {
  column: PreparationColumn;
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

export function PerformanceTemplatePrepareWorkspace({
  initialPreparation,
  ownerPath
}: PerformanceTemplatePrepareWorkspaceProps) {
  const [preparation, setPreparation] = useState(initialPreparation);
  const [rows, setRows] = useState(initialPreparation.rows);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const backHref =
    ownerPath === 'hr' ? '/app/work/performance' : '/ess/performance/manage';
  const ownerLabel = ownerPath === 'hr' ? 'Work' : 'Reporting Manager';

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

  const savePreparation = () => {
    startTransition(async () => {
      try {
        setRequestError(null);
        setStatusMessage(null);
        const response = await requestJson<{ preparation: PreparationPayload }>(
          `/api/tenant/performance/templates/${preparation.template.id}/prepare`,
          {
            method: 'PUT',
            body: JSON.stringify({
              ownerPath,
              rows: rows.map((row) => ({
                rowOrder: row.rowOrder,
                cells: row.cells.map((cell) => ({
                  performanceReviewColumnId: cell.performanceReviewColumnId,
                  value: cell.value
                }))
              }))
            })
          }
        );

        setPreparation(response.preparation);
        setRows(response.preparation.rows);
        setStatusMessage(
          response.preparation.completion.isComplete
            ? 'Performance Review template prepared. Status moved to active.'
            : 'Prepared values saved. Template remains draft until every used row is complete.'
        );
      } catch (saveError) {
        setRequestError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to save prepared Performance Review values'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label={ownerLabel}
        title="Prepare Performance Review"
        subtitle={`Fill only the reusable owner-fixed values for ${preparation.template.templateName}. Variable and computed columns stay visible here, but they are completed later on employee Performance Review records or by the system.`}
        actions={
          <a href={backHref} className="btn-secondary">
            Back to templates
          </a>
        }
      />

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Template status"
          value={preparation.template.status}
          hint="Draft stays draft until every used row has all owner-fixed values. A complete prepare save moves the template to active automatically."
          tone={preparation.template.status === 'active' ? 'success' : 'warning'}
        />
        <StatCard
          label="Used rows"
          value={preparation.completion.usedRowCount}
          hint="A row becomes used as soon as any owner-fixed value is entered on that row."
        />
        <StatCard
          label="Editable columns"
          value={preparation.completion.editableColumnCount}
          hint="Only owner-fixed columns are editable in this prepare step."
          tone="neutral"
        />
      </section>

      <SectionCard
        title="Prepare grid"
        description={`Performance Review: ${preparation.performanceReview.name}. Cycle: ${preparation.template.cycleName}. Period: ${preparation.template.periodStart} to ${preparation.template.periodEnd}.`}
        actions={
          <button
            type="button"
            onClick={savePreparation}
            className="btn-primary"
            disabled={pending || preparation.template.status === 'closed'}
          >
            {pending ? 'Saving...' : 'Save prepared values'}
          </button>
        }
      >
        <div className="mb-5 rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-4 text-sm leading-7 text-[color:var(--text-muted)]">
          Save keeps partial work. Only used rows are checked for completion, and the template moves to active automatically when every used row has all editable owner-fixed values.
        </div>

        {requestError ? <p className="feedback-error mb-4">{requestError}</p> : null}
        {statusMessage ? <p className="feedback-success mb-4">{statusMessage}</p> : null}

        <div className="overflow-x-auto rounded-[var(--radius-xl)] border border-[color:var(--border)]">
          <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
            <thead className="bg-[color:var(--surface-muted)] text-left text-[color:var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Row</th>
                <th className="px-4 py-3 font-semibold">State</th>
                {preparation.columns.map((column) => (
                  <th key={column.id} className="min-w-[15rem] px-4 py-3 font-semibold">
                    <div className="space-y-1">
                      <p>{column.columnName}</p>
                      <p className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        {column.isEditable
                          ? 'Owner + fixed'
                          : `${column.filledBy} + ${column.type}`}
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
                  <td className="px-4 py-4 align-top">
                    <span
                      className={
                        row.isUsed
                          ? row.isComplete
                            ? 'status-pill-success'
                            : 'status-pill-warning'
                          : 'status-pill-neutral'
                      }
                    >
                      {row.isUsed ? (row.isComplete ? 'Complete' : 'In progress') : 'Unused'}
                    </span>
                  </td>
                  {row.cells.map((cell) => {
                    const column = preparation.columns.find(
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
                        {cell.isEditable ? (
                          getEditablePrepareInput({
                            column,
                            value: cell.value,
                            pending,
                            onChange: (value) => {
                              updateCellValue(
                                row.rowOrder,
                                cell.performanceReviewColumnId,
                                value
                              );
                            }
                          })
                        ) : (
                          <div className="min-w-[12rem] rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-slate-50 px-3 py-3 text-sm text-[color:var(--text-muted)]">
                            <p>{cell.value.trim().length > 0 ? cell.value : 'Disabled in prepare'}</p>
                            <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                              {getDisabledReason(column)}
                            </p>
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
