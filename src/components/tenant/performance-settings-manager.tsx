'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type PerformanceReviewDefinition = {
  id: string;
  tenantId: string;
  name: string;
  ownedBy: 'hr' | 'manager';
  createdAt: string;
  updatedAt: string;
};

type PerformanceReviewColumn = {
  id: string;
  tenantId: string;
  performanceReviewDefinitionId: string;
  columnName: string;
  dataType: 'text' | 'rating' | 'number' | 'date' | 'attachment' | 'computed';
  filledBy: 'owner' | 'employee' | 'manager' | 'hr' | 'system';
  type: 'fixed' | 'variable' | 'computed';
  displayOrder: number;
  isScorable: boolean;
  ratingScale: {
    min: number;
    max: number;
  } | null;
  computedConfig: {
    operation: string;
    sourceColumnIds: string[];
    sourceColumns: Array<{
      id: string;
      columnName: string;
    }>;
    scope: 'per_row' | 'down_rows' | 'across_sheets' | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

type PerformanceSettingsManagerProps = {
  initialPerformanceReviews: PerformanceReviewDefinition[];
  initialSelectedPerformanceReviewId: string | null;
  initialReviewColumns: PerformanceReviewColumn[];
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

const EMPTY_PERFORMANCE_REVIEW_FORM = {
  name: '',
  ownedBy: 'manager' as 'hr' | 'manager'
};

const COMPUTED_OPERATION_OPTIONS = [
  { value: 'sum', label: 'Sum' },
  { value: 'average', label: 'Average' },
  { value: 'min', label: 'Minimum' },
  { value: 'max', label: 'Maximum' },
  { value: 'multiply', label: 'Multiply' }
] as const;

const EMPTY_REVIEW_COLUMN_FORM = {
  columnName: '',
  dataType: 'text' as PerformanceReviewColumn['dataType'],
  filledBy: 'owner' as PerformanceReviewColumn['filledBy'],
  type: 'fixed' as PerformanceReviewColumn['type'],
  displayOrder: 1,
  ratingMin: 1,
  ratingMax: 5,
  computedOperation: '',
  computedSourceColumnIds: [] as string[],
  computedScope: 'per_row' as NonNullable<PerformanceReviewColumn['computedConfig']>['scope']
};

export function PerformanceSettingsManager({
  initialPerformanceReviews,
  initialSelectedPerformanceReviewId,
  initialReviewColumns
}: PerformanceSettingsManagerProps) {
  const REVIEW_COLUMN_SUCCESS_CLOSE_DELAY_MS = 1800;
  const [performanceReviews, setPerformanceReviews] = useState(initialPerformanceReviews);
  const [selectedPerformanceReviewId, setSelectedPerformanceReviewId] = useState<string | null>(
    initialSelectedPerformanceReviewId
  );
  const [reviewColumns, setReviewColumns] = useState(initialReviewColumns);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [performanceReviewDrawerOpen, setPerformanceReviewDrawerOpen] = useState(false);
  const [editingPerformanceReviewId, setEditingPerformanceReviewId] = useState<string | null>(null);
  const [performanceReviewForm, setPerformanceReviewForm] = useState(
    EMPTY_PERFORMANCE_REVIEW_FORM
  );
  const [performanceReviewFormError, setPerformanceReviewFormError] = useState<string | null>(null);
  const [performanceReviewGuideOpen, setPerformanceReviewGuideOpen] = useState(false);

  const [reviewColumnDrawerOpen, setReviewColumnDrawerOpen] = useState(false);
  const [editingReviewColumnId, setEditingReviewColumnId] = useState<string | null>(null);
  const [reviewColumnPerformanceReviewId, setReviewColumnPerformanceReviewId] = useState<string | null>(
    null
  );
  const [reviewColumnForm, setReviewColumnForm] = useState(EMPTY_REVIEW_COLUMN_FORM);
  const [reviewColumnFormError, setReviewColumnFormError] = useState<string | null>(null);
  const [reviewColumnStatusMessage, setReviewColumnStatusMessage] = useState<string | null>(null);
  const [reviewColumnRequestError, setReviewColumnRequestError] = useState<string | null>(null);
  const [reviewColumnGuideOpen, setReviewColumnGuideOpen] = useState(false);
  const [reviewColumnAvailableColumns, setReviewColumnAvailableColumns] = useState<
    PerformanceReviewColumn[]
  >(initialReviewColumns);
  const reviewColumnsRequestSequenceRef = useRef(0);

  const selectedPerformanceReview = useMemo(
    () =>
      performanceReviews.find((performanceReview) => performanceReview.id === selectedPerformanceReviewId) ??
      null,
    [performanceReviews, selectedPerformanceReviewId]
  );

  const selectableSourceColumns = useMemo(
    () =>
      reviewColumnAvailableColumns.filter(
        (reviewColumn) => reviewColumn.id !== editingReviewColumnId
      ),
    [reviewColumnAvailableColumns, editingReviewColumnId]
  );

  const compatibleComputedSourceColumns = useMemo(
    () =>
      selectableSourceColumns.filter(
        (reviewColumn) =>
          reviewColumn.dataType === 'rating' ||
          reviewColumn.dataType === 'number' ||
          reviewColumn.dataType === 'computed'
      ),
    [selectableSourceColumns]
  );

  const loadPerformanceReviews = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{
          performanceReviews: PerformanceReviewDefinition[];
        }>('/api/tenant/performance/reviews');
        setPerformanceReviews(response.performanceReviews);
        setSelectedPerformanceReviewId((current) => {
          if (
            current &&
            response.performanceReviews.some((performanceReview) => performanceReview.id === current)
          ) {
            return current;
          }

          return response.performanceReviews[0]?.id ?? null;
        });
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load performance review definitions'
        );
      }
    });
  };

  const loadReviewColumns = (performanceReviewDefinitionId: string) => {
    const requestSequence = reviewColumnsRequestSequenceRef.current + 1;
    reviewColumnsRequestSequenceRef.current = requestSequence;

    startTransition(async () => {
      try {
        const response = await requestJson<{
          reviewColumns: PerformanceReviewColumn[];
        }>(`/api/tenant/performance/reviews/${performanceReviewDefinitionId}/columns`);
        if (reviewColumnsRequestSequenceRef.current !== requestSequence) {
          return;
        }

        setReviewColumns(response.reviewColumns);
      } catch (loadError) {
        if (reviewColumnsRequestSequenceRef.current !== requestSequence) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load performance review columns'
        );
      }
    });
  };

  const loadReviewColumnsForDrawer = async (performanceReviewDefinitionId: string) => {
    const response = await requestJson<{
      reviewColumns: PerformanceReviewColumn[];
    }>(`/api/tenant/performance/reviews/${performanceReviewDefinitionId}/columns`);

    return response.reviewColumns;
  };

  useEffect(() => {
    if (!selectedPerformanceReviewId) {
      reviewColumnsRequestSequenceRef.current += 1;
      setReviewColumns([]);
      return;
    }

    loadReviewColumns(selectedPerformanceReviewId);
  }, [selectedPerformanceReviewId]);

  useEffect(() => {
    if (!reviewColumnDrawerOpen || !reviewColumnStatusMessage) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      closeReviewColumnDrawer();
    }, REVIEW_COLUMN_SUCCESS_CLOSE_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [reviewColumnDrawerOpen, reviewColumnStatusMessage]);

  const openCreatePerformanceReviewDrawer = () => {
    setPerformanceReviewDrawerOpen(true);
    setEditingPerformanceReviewId(null);
    setPerformanceReviewForm(EMPTY_PERFORMANCE_REVIEW_FORM);
    setPerformanceReviewFormError(null);
    setStatusMessage(null);
    setError(null);
  };

  const openEditPerformanceReviewDrawer = (
    performanceReview: PerformanceReviewDefinition
  ) => {
    setPerformanceReviewDrawerOpen(true);
    setEditingPerformanceReviewId(performanceReview.id);
    setPerformanceReviewForm({
      name: performanceReview.name,
      ownedBy: performanceReview.ownedBy
    });
    setPerformanceReviewFormError(null);
    setStatusMessage(null);
    setError(null);
  };

  const closePerformanceReviewDrawer = () => {
    setPerformanceReviewDrawerOpen(false);
    setEditingPerformanceReviewId(null);
    setPerformanceReviewForm(EMPTY_PERFORMANCE_REVIEW_FORM);
    setPerformanceReviewFormError(null);
  };

  const savePerformanceReview = () => {
    if (performanceReviewForm.name.trim().length < 2) {
      setPerformanceReviewFormError(
        'Performance review name must be at least 2 characters.'
      );
      setError('Please fix the highlighted performance review field.');
      return;
    }

    startTransition(async () => {
      try {
        setPerformanceReviewFormError(null);
        setError(null);
        setStatusMessage(null);

        if (editingPerformanceReviewId) {
          await requestJson(
            `/api/tenant/performance/reviews/${editingPerformanceReviewId}`,
            {
              method: 'PATCH',
              body: JSON.stringify(performanceReviewForm)
            }
          );
          setStatusMessage('Performance review definition updated.');
        } else {
          await requestJson('/api/tenant/performance/reviews', {
            method: 'POST',
            body: JSON.stringify(performanceReviewForm)
          });
          setStatusMessage('Performance review definition created.');
        }

        closePerformanceReviewDrawer();
        loadPerformanceReviews();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to save performance review definition'
        );
      }
    });
  };

  const openCreateReviewColumnDrawer = () => {
    const nextDisplayOrder =
      reviewColumns.reduce(
        (highestDisplayOrder, reviewColumn) =>
          Math.max(highestDisplayOrder, reviewColumn.displayOrder),
        0
      ) + 1;

    setReviewColumnDrawerOpen(true);
    setEditingReviewColumnId(null);
    setReviewColumnPerformanceReviewId(selectedPerformanceReviewId);
    setReviewColumnAvailableColumns(reviewColumns);
    setReviewColumnForm({
      ...EMPTY_REVIEW_COLUMN_FORM,
      displayOrder: nextDisplayOrder
    });
    setReviewColumnFormError(null);
    setReviewColumnStatusMessage(null);
    setReviewColumnRequestError(null);
    setStatusMessage(null);
    setError(null);
  };

  const openEditReviewColumnDrawer = (reviewColumn: PerformanceReviewColumn) => {
    setReviewColumnDrawerOpen(true);
    setEditingReviewColumnId(reviewColumn.id);
    setReviewColumnPerformanceReviewId(reviewColumn.performanceReviewDefinitionId);
    setReviewColumnAvailableColumns(reviewColumns);
    setReviewColumnForm({
      columnName: reviewColumn.columnName,
      dataType: reviewColumn.dataType,
      filledBy: reviewColumn.filledBy,
      type: reviewColumn.type,
      displayOrder: reviewColumn.displayOrder,
      ratingMin: reviewColumn.ratingScale?.min ?? 1,
      ratingMax: reviewColumn.ratingScale?.max ?? 5,
      computedOperation: reviewColumn.computedConfig?.operation ?? '',
      computedSourceColumnIds: reviewColumn.computedConfig?.sourceColumnIds ?? [],
      computedScope: reviewColumn.computedConfig?.scope ?? 'per_row'
    });
    setReviewColumnFormError(null);
    setReviewColumnStatusMessage(null);
    setReviewColumnRequestError(null);
    setStatusMessage(null);
    setError(null);
  };

  const closeReviewColumnDrawer = () => {
    setReviewColumnDrawerOpen(false);
    setEditingReviewColumnId(null);
    setReviewColumnPerformanceReviewId(null);
    setReviewColumnForm(EMPTY_REVIEW_COLUMN_FORM);
    setReviewColumnFormError(null);
    setReviewColumnStatusMessage(null);
    setReviewColumnRequestError(null);
    setReviewColumnAvailableColumns([]);
  };

  const changeReviewColumnPerformanceReview = (nextPerformanceReviewId: string) => {
    setReviewColumnPerformanceReviewId(nextPerformanceReviewId);
    setReviewColumnFormError(null);
    setReviewColumnRequestError(null);
    setReviewColumnStatusMessage(null);

    startTransition(async () => {
      try {
        const nextReviewColumns = await loadReviewColumnsForDrawer(nextPerformanceReviewId);
        setReviewColumnAvailableColumns(nextReviewColumns);
        setSelectedPerformanceReviewId(nextPerformanceReviewId);
        setReviewColumns(nextReviewColumns);
        setReviewColumnForm((current) => ({
          ...current,
          computedSourceColumnIds: [],
          displayOrder: editingReviewColumnId
            ? current.displayOrder
            : nextReviewColumns.reduce(
                (highestDisplayOrder, reviewColumn) =>
                  Math.max(highestDisplayOrder, reviewColumn.displayOrder),
                0
              ) + 1
        }));
      } catch (loadError) {
        setReviewColumnRequestError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load performance review columns'
        );
      }
    });
  };

  const saveReviewColumn = () => {
    if (!reviewColumnPerformanceReviewId) {
      setReviewColumnRequestError(
        'Create a performance review definition before adding columns.'
      );
      return;
    }

    if (!reviewColumnForm.columnName.trim()) {
      setReviewColumnFormError('Column name is required.');
      setReviewColumnRequestError('Please fix the highlighted column field.');
      return;
    }

    if (reviewColumnForm.displayOrder < 1) {
      setReviewColumnFormError('Display order must be 1 or greater.');
      setReviewColumnRequestError('Please fix the highlighted column field.');
      return;
    }

    startTransition(async () => {
      try {
        setReviewColumnFormError(null);
        setReviewColumnRequestError(null);
        setReviewColumnStatusMessage(null);

        const payload = {
          performanceReviewDefinitionId: reviewColumnPerformanceReviewId,
          columnName: reviewColumnForm.columnName,
          dataType: reviewColumnForm.dataType,
          filledBy: reviewColumnForm.filledBy,
          type: reviewColumnForm.type,
          displayOrder: reviewColumnForm.displayOrder,
          ratingMin: reviewColumnForm.dataType === 'rating' ? reviewColumnForm.ratingMin : null,
          ratingMax: reviewColumnForm.dataType === 'rating' ? reviewColumnForm.ratingMax : null,
          computedOperation:
            reviewColumnForm.type === 'computed'
              ? reviewColumnForm.computedOperation
              : null,
          computedSourceColumnIds:
            reviewColumnForm.type === 'computed'
              ? reviewColumnForm.computedSourceColumnIds
              : [],
          computedScope:
            reviewColumnForm.type === 'computed' ? 'per_row' : null
        };

        if (editingReviewColumnId) {
          const response = await requestJson<{ reviewColumn: PerformanceReviewColumn }>(
            `/api/tenant/performance/review-columns/${editingReviewColumnId}`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload)
            }
          );
          setReviewColumnPerformanceReviewId(
            response.reviewColumn.performanceReviewDefinitionId
          );
          setReviewColumnForm({
            columnName: response.reviewColumn.columnName,
            dataType: response.reviewColumn.dataType,
            filledBy: response.reviewColumn.filledBy,
            type: response.reviewColumn.type,
            displayOrder: response.reviewColumn.displayOrder,
            ratingMin: response.reviewColumn.ratingScale?.min ?? 1,
            ratingMax: response.reviewColumn.ratingScale?.max ?? 5,
            computedOperation: response.reviewColumn.computedConfig?.operation ?? '',
            computedSourceColumnIds: response.reviewColumn.computedConfig?.sourceColumnIds ?? [],
            computedScope: response.reviewColumn.computedConfig?.scope ?? 'per_row'
          });
          setReviewColumnStatusMessage('Performance review column updated.');
        } else {
          await requestJson<{ reviewColumn: PerformanceReviewColumn }>(
            `/api/tenant/performance/reviews/${reviewColumnPerformanceReviewId}/columns`,
            {
              method: 'POST',
              body: JSON.stringify(payload)
            }
          );
          setReviewColumnStatusMessage('Performance review column created.');
        }

        const refreshedReviewColumns = await loadReviewColumnsForDrawer(
          reviewColumnPerformanceReviewId
        );
        setReviewColumnAvailableColumns(refreshedReviewColumns);
        setSelectedPerformanceReviewId(reviewColumnPerformanceReviewId);
        setReviewColumns(refreshedReviewColumns);
      } catch (saveError) {
        setReviewColumnRequestError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to save performance review column'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Performance Reviews"
          value={performanceReviews.length}
          hint="Master definitions that future templates will start from."
        />
        <StatCard
          label="Manager Owned"
          value={
            performanceReviews.filter((performanceReview) => performanceReview.ownedBy === 'manager')
              .length
          }
          hint="These definitions will later route through the manager-side template flow."
          tone="warning"
        />
        <StatCard
          label="HR Owned"
          value={
            performanceReviews.filter((performanceReview) => performanceReview.ownedBy === 'hr')
              .length
          }
          hint="These definitions stay under tenant workspace control in later stories."
          tone="success"
        />
      </section>

      <SectionCard
        title="Performance review definitions"
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setPerformanceReviewGuideOpen((current) => !current);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              aria-label={
                performanceReviewGuideOpen
                  ? 'Hide performance review guide'
                  : 'Show performance review guide'
              }
              aria-expanded={performanceReviewGuideOpen}
            >
              <span className="text-base font-semibold leading-none">i</span>
            </button>
            <button
              type="button"
              onClick={openCreatePerformanceReviewDrawer}
              className="btn-primary"
            >
              Add performance review
            </button>
          </>
        }
      >
        {performanceReviewGuideOpen ? (
          <div className="mb-6 rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-5 text-sm leading-7 text-[color:var(--text-muted)]">
            Create the tenant-scoped performance review master first. Ownership here determines
            where later template creation is allowed.
          </div>
        ) : null}
        <div className="table-shell divide-y divide-[color:var(--border)]">
          {performanceReviews.length ? (
            performanceReviews.map((performanceReview) => {
              const isSelected =
                performanceReview.id === selectedPerformanceReviewId;

              return (
                <div
                  key={performanceReview.id}
                  className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPerformanceReviewId(performanceReview.id);
                    }}
                    className={`text-left ${isSelected ? 'text-[color:var(--brand)]' : 'text-slate-900'}`}
                  >
                    <p className="text-sm font-semibold">{performanceReview.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Owned by {performanceReview.ownedBy === 'hr' ? 'HR' : 'Manager'}
                    </p>
                    <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      {isSelected
                        ? 'Selected performance review'
                        : 'Select to manage columns'}
                    </p>
                  </button>
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={
                        performanceReview.ownedBy === 'hr'
                          ? 'status-pill-success'
                          : 'status-pill-warning'
                      }
                    >
                      {performanceReview.ownedBy}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        openEditPerformanceReviewDrawer(performanceReview);
                      }}
                      className="btn-secondary"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
              No performance review definitions yet. Start with the first performance review master.
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title="Performance review column definitions"
        description={
          selectedPerformanceReview
            ? undefined
            : 'Select a performance review definition first, then define the tenant-scoped columns that belong to it.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setReviewColumnGuideOpen((current) => !current);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              aria-label={
                reviewColumnGuideOpen
                  ? 'Hide performance review column guide'
                  : 'Show performance review column guide'
              }
              aria-expanded={reviewColumnGuideOpen}
            >
              <span className="text-base font-semibold leading-none">i</span>
            </button>
            <button
              type="button"
              onClick={openCreateReviewColumnDrawer}
              className="btn-primary"
              disabled={!selectedPerformanceReview}
            >
              Add column
            </button>
          </>
        }
      >
        {selectedPerformanceReview ? (
          <div className="space-y-4">
            {reviewColumnGuideOpen ? (
              <div className="rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-5 text-sm leading-7 text-[color:var(--text-muted)]">
                <p>
                  Variable columns are configured here now, but they are filled later on assigned
                  employee performance review instances.
                </p>
                <p className="mt-3">
                  `owner + fixed` columns are prepared later at template time, `employee|manager|hr
                  + variable` columns are filled on employee performance review instances, and
                  `system + computed` columns are derived only by the system.
                </p>
              </div>
            ) : null}

            {performanceReviews.length ? (
              <label className="ml-auto grid w-full max-w-sm gap-2 text-sm text-[color:var(--text-muted)]">
                Performance review name
                <select
                  value={selectedPerformanceReviewId ?? ''}
                  onChange={(event) => {
                    setSelectedPerformanceReviewId(event.target.value || null);
                  }}
                  className="control-input"
                >
                  {performanceReviews.map((performanceReview) => (
                    <option key={performanceReview.id} value={performanceReview.id}>
                      {performanceReview.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <div className="table-shell divide-y divide-[color:var(--border)]">
              {reviewColumns.length ? (
                reviewColumns.map((reviewColumn) => (
                  <div
                    key={reviewColumn.id}
                    className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {reviewColumn.displayOrder}. {reviewColumn.columnName}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {reviewColumn.dataType} / {reviewColumn.filledBy} / {reviewColumn.type}
                      </p>
                      <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        {reviewColumn.isScorable ? 'Scorable' : 'Not scorable'}
                        {reviewColumn.dataType === 'rating' ? ' · Rating locked to 1..5' : ''}
                        {reviewColumn.computedConfig?.scope
                          ? ` · ${reviewColumn.computedConfig.scope}`
                          : ''}
                        {reviewColumn.computedConfig?.sourceColumns.length
                          ? ` · Sources: ${reviewColumn.computedConfig.sourceColumns.map((sourceColumn) => sourceColumn.columnName).join(', ')}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        className={
                          reviewColumn.isScorable ? 'status-pill-brand' : 'status-pill-neutral'
                        }
                      >
                        {reviewColumn.isScorable ? 'scorable' : 'info'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          openEditReviewColumnDrawer(reviewColumn);
                        }}
                        className="btn-secondary"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
                  No columns yet for this performance review.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="px-1 text-sm text-[color:var(--text-muted)]">
            Create or select a performance review definition to unlock column management.
          </div>
        )}
      </SectionCard>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      {pending ? <p className="text-sm text-[color:var(--text-muted)]">Saving changes...</p> : null}

      {performanceReviewDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close performance review drawer"
            className="app-drawer-backdrop"
            onClick={closePerformanceReviewDrawer}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Performance Review</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingPerformanceReviewId
                    ? 'Edit performance review'
                    : 'Add performance review'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Choose whether HR or a manager will own template creation for this performance review later.
                </p>
              </div>
              <button
                type="button"
                onClick={closePerformanceReviewDrawer}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-4">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Performance review name
                <input
                  value={performanceReviewForm.name}
                  onChange={(event) => {
                    setPerformanceReviewForm((current) => ({
                      ...current,
                      name: event.target.value
                    }));
                  }}
                  className="control-input"
                  placeholder="Contribution"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Owned by
                <select
                  value={performanceReviewForm.ownedBy}
                  onChange={(event) => {
                    setPerformanceReviewForm((current) => ({
                      ...current,
                      ownedBy: event.target.value as 'hr' | 'manager'
                    }));
                  }}
                  className="control-input"
                >
                  <option value="manager">Manager</option>
                  <option value="hr">HR</option>
                </select>
              </label>
              {performanceReviewFormError ? (
                <p className="feedback-error">{performanceReviewFormError}</p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={savePerformanceReview} className="btn-primary">
                  {editingPerformanceReviewId
                    ? 'Update performance review'
                    : 'Save performance review'}
                </button>
                <button
                  type="button"
                  onClick={closePerformanceReviewDrawer}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      {reviewColumnDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close performance review column drawer"
            className="app-drawer-backdrop"
            onClick={closeReviewColumnDrawer}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Performance Review</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingReviewColumnId ? 'Edit column' : 'Add column'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  The server validates supported combinations only: owner-fixed, employee or
                  manager or HR variable, and system-computed.
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewColumnDrawer}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-4">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Performance review
                <select
                  value={reviewColumnPerformanceReviewId ?? ''}
                  onChange={(event) => {
                    changeReviewColumnPerformanceReview(event.target.value);
                  }}
                  className="control-input"
                >
                  <option value="" disabled>
                    Select performance review
                  </option>
                  {performanceReviews.map((performanceReview) => (
                    <option key={performanceReview.id} value={performanceReview.id}>
                      {performanceReview.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Column name
                  <input
                    value={reviewColumnForm.columnName}
                    onChange={(event) => {
                      setReviewColumnForm((current) => ({
                        ...current,
                        columnName: event.target.value
                      }));
                    }}
                    className="control-input"
                    placeholder="Final score"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Display order
                  <input
                    type="number"
                    min={1}
                    value={reviewColumnForm.displayOrder}
                    onChange={(event) => {
                      setReviewColumnForm((current) => ({
                        ...current,
                        displayOrder: Number(event.target.value || 1)
                      }));
                    }}
                    className="control-input"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Data type
                  <select
                    value={reviewColumnForm.dataType}
                    onChange={(event) => {
                      const nextDataType =
                        event.target.value as PerformanceReviewColumn['dataType'];
                      setReviewColumnForm((current) => ({
                        ...current,
                        dataType: nextDataType,
                        filledBy: nextDataType === 'computed' ? 'system' : current.filledBy,
                        type: nextDataType === 'computed' ? 'computed' : current.type,
                        computedOperation:
                          nextDataType === 'computed' ? current.computedOperation : '',
                        computedSourceColumnIds:
                          nextDataType === 'computed' ? current.computedSourceColumnIds : [],
                        computedScope: 'per_row'
                      }));
                    }}
                    className="control-input"
                  >
                    <option value="text">Text</option>
                    <option value="rating">Rating</option>
                    <option value="number">Number</option>
                    <option value="date">Date</option>
                    <option value="attachment">Attachment</option>
                    <option value="computed">Computed</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Filled by
                  <select
                    value={reviewColumnForm.filledBy}
                    onChange={(event) => {
                      setReviewColumnForm((current) => ({
                        ...current,
                        filledBy: event.target.value as PerformanceReviewColumn['filledBy']
                      }));
                    }}
                    className="control-input"
                  >
                    <option value="owner">Owner</option>
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                    <option value="system">System</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Column type
                  <select
                    value={reviewColumnForm.type}
                    onChange={(event) => {
                      const nextType =
                        event.target.value as PerformanceReviewColumn['type'];
                      setReviewColumnForm((current) => ({
                        ...current,
                        type: nextType,
                        filledBy: nextType === 'computed' ? 'system' : current.filledBy,
                        dataType: nextType === 'computed' ? 'computed' : current.dataType,
                        computedScope: 'per_row',
                        computedSourceColumnIds:
                          nextType === 'computed' ? current.computedSourceColumnIds : [],
                        computedOperation:
                          nextType === 'computed' ? current.computedOperation : ''
                      }));
                    }}
                    className="control-input"
                  >
                    <option value="fixed">Fixed</option>
                    <option value="variable">Variable</option>
                    <option value="computed">Computed</option>
                  </select>
                </label>
              </div>

              {reviewColumnForm.dataType === 'rating' ? (
                <div className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4 text-sm text-[color:var(--text-muted)]">
                  Rating columns are server-locked to the `1..5` contract for later scoring.
                </div>
              ) : null}

              {reviewColumnForm.type === 'computed' ? (
                <div className="space-y-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Operation
                    <select
                      value={reviewColumnForm.computedOperation}
                      onChange={(event) => {
                        setReviewColumnForm((current) => ({
                          ...current,
                          computedOperation: event.target.value
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="" disabled>
                        Select operation
                      </option>
                      {COMPUTED_OPERATION_OPTIONS.map((operation) => (
                        <option key={operation.value} value={operation.value}>
                          {operation.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-slate-900">Source columns</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      Only numeric-compatible columns are available for computed operations in this phase.
                    </p>
                    {compatibleComputedSourceColumns.length ? (
                      <div className="grid gap-2">
                        {compatibleComputedSourceColumns.map((sourceColumn) => {
                          const checked = reviewColumnForm.computedSourceColumnIds.includes(
                            sourceColumn.id
                          );

                          return (
                            <label
                              key={sourceColumn.id}
                              className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-3 py-3 text-sm text-[color:var(--text-muted)]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setReviewColumnForm((current) => ({
                                    ...current,
                                    computedSourceColumnIds: checked
                                      ? current.computedSourceColumnIds.filter(
                                          (value) => value !== sourceColumn.id
                                        )
                                      : [
                                          ...current.computedSourceColumnIds,
                                          sourceColumn.id
                                        ]
                                  }));
                                }}
                              />
                              <span>
                                {sourceColumn.columnName} ({sourceColumn.dataType})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-[color:var(--text-muted)]">
                        Add at least one rating, number, or computed column before saving a computed column.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              {reviewColumnFormError ? (
                <p className="feedback-error">{reviewColumnFormError}</p>
              ) : null}
              {reviewColumnStatusMessage ? (
                <p className="feedback-success">{reviewColumnStatusMessage}</p>
              ) : null}
              {reviewColumnRequestError ? (
                <p className="feedback-error">{reviewColumnRequestError}</p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={saveReviewColumn} className="btn-primary">
                  {editingReviewColumnId ? 'Update column' : 'Save column'}
                </button>
                <button
                  type="button"
                  onClick={closeReviewColumnDrawer}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
