'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type PerformanceReviewDefinition = {
  id: string;
  tenantId: string;
  name: string;
  ownedBy: 'hr' | 'manager';
  finalScoreConfig: {
    enabled: boolean;
    method: 'sum' | 'average' | 'weighted_average' | null;
    valueColumnId: string | null;
    weightColumnId: string | null;
    valueColumn: {
      id: string;
      columnName: string;
      dataType: PerformanceReviewColumn['dataType'];
      filledBy: PerformanceReviewColumn['filledBy'];
      type: PerformanceReviewColumn['type'];
    } | null;
  } | null;
  createdAt: string;
  updatedAt: string;
};

type PerformancePeriodSettings = {
  tenantId: string;
  weekStartsOn: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  fiscalYearStartMonth: number;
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

type PerformanceReviewTemplate = {
  id: string;
  tenantId: string;
  performanceReviewDefinitionId: string;
  performanceReviewName: string;
  performanceReviewOwnedBy: 'hr' | 'manager';
  templateName: string;
  description: string | null;
  cycleName: string;
  cadence: 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
  periodStart: string;
  periodEnd: string;
  status: 'draft' | 'ready' | 'active' | 'closed';
  actions: readonly ['Prepare', 'Assign', 'View Performance Review'];
  createdAt: string;
  updatedAt: string;
};

type PerformanceSettingsManagerProps = {
  initialPerformancePeriodSettings: PerformancePeriodSettings;
  initialPerformanceReviews: PerformanceReviewDefinition[];
  initialSelectedPerformanceReviewId: string | null;
  initialReviewColumns: PerformanceReviewColumn[];
  initialScoreBands: PerformanceReviewScoreBand[];
  showTemplateSection?: boolean;
};

type PerformanceReviewScoreBand = {
  id: string;
  tenantId: string;
  label: string;
  lowerBound: number;
  upperBound: number;
  displayOrder: number;
  color: string | null;
  createdAt: string;
  updatedAt: string;
};

type ReviewColumnComputedScopeOption = 'per_row' | 'down_rows';
type FinalScoreFormState = {
  enabled: boolean;
  valueColumnId: string;
  weightColumnId: string;
  method: 'sum' | 'average' | 'weighted_average';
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

const WEEK_START_OPTIONS = [
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'saturday', label: 'Saturday' },
  { value: 'sunday', label: 'Sunday' }
] as const;

const FISCAL_YEAR_MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' }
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
  computedScope: 'per_row' as ReviewColumnComputedScopeOption
};

const EMPTY_FINAL_SCORE_FORM: FinalScoreFormState = {
  enabled: false,
  valueColumnId: '',
  weightColumnId: '',
  method: 'average'
};

const FINAL_SCORE_PREVIEW_EXAMPLES = {
  average: '(4 + 5 + 4 + 3) / 4 = 4.00',
  sum: '20 + 20 + 12 + 6 = 58',
  weighted_average: '(4×5 + 5×4 + 4×3 + 3×2) / (5+4+3+2) = 4.14'
} as const;

const CADENCE_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half yearly' },
  { value: 'yearly', label: 'Yearly' }
] as const;

const EMPTY_TEMPLATE_FORM = {
  performanceReviewDefinitionId: '',
  templateName: '',
  description: '',
  cycleName: '',
  cadence: 'quarterly' as PerformanceReviewTemplate['cadence'],
  periodStart: '',
  periodEnd: ''
};

const EMPTY_TEMPLATE_FILTERS = {
  performanceReviewDefinitionId: '',
  templateName: '',
  cycleName: '',
  cadence: '' as '' | PerformanceReviewTemplate['cadence'],
  periodStartFrom: '',
  periodEndTo: ''
};

export function PerformanceSettingsManager({
  initialPerformancePeriodSettings,
  initialPerformanceReviews,
  initialSelectedPerformanceReviewId,
  initialReviewColumns,
  initialScoreBands,
  showTemplateSection = true
}: PerformanceSettingsManagerProps) {
  const REVIEW_COLUMN_SUCCESS_CLOSE_DELAY_MS = 1800;
  const [performanceReviews, setPerformanceReviews] = useState(initialPerformanceReviews);
  const [selectedPerformanceReviewId, setSelectedPerformanceReviewId] = useState<string | null>(
    initialSelectedPerformanceReviewId
  );
  const [reviewColumns, setReviewColumns] = useState(initialReviewColumns);
  const selectedReviewColumns = useMemo(
    () => (selectedPerformanceReviewId ? reviewColumns : []),
    [reviewColumns, selectedPerformanceReviewId]
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [periodSettings, setPeriodSettings] = useState(initialPerformancePeriodSettings);
  const [periodSettingsStatusMessage, setPeriodSettingsStatusMessage] = useState<string | null>(null);
  const [periodSettingsError, setPeriodSettingsError] = useState<string | null>(null);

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
  const [finalScoreForms, setFinalScoreForms] = useState<Record<string, FinalScoreFormState>>({});
  const [finalScoreStatusMessage, setFinalScoreStatusMessage] = useState<string | null>(null);
  const [finalScoreError, setFinalScoreError] = useState<string | null>(null);
  const [scoreBands, setScoreBands] = useState(initialScoreBands);
  const [scoreBandStatusMessage, setScoreBandStatusMessage] = useState<string | null>(null);
  const [scoreBandError, setScoreBandError] = useState<string | null>(null);
  const reviewColumnsRequestSequenceRef = useRef(0);
  const [hrPerformanceReviews, setHrPerformanceReviews] = useState<PerformanceReviewDefinition[]>([]);
  const [templates, setTemplates] = useState<PerformanceReviewTemplate[]>([]);
  const [templateFilters, setTemplateFilters] = useState(EMPTY_TEMPLATE_FILTERS);
  const [templateDrawerOpen, setTemplateDrawerOpen] = useState(false);
  const [templateGuideOpen, setTemplateGuideOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    ...EMPTY_TEMPLATE_FORM,
    performanceReviewDefinitionId: ''
  });
  const [templateFormError, setTemplateFormError] = useState<string | null>(null);
  const [templateStatusMessage, setTemplateStatusMessage] = useState<string | null>(null);
  const [templateRequestError, setTemplateRequestError] = useState<string | null>(null);
  const [templateActionMessage, setTemplateActionMessage] = useState<string | null>(null);

  const selectedPerformanceReview = useMemo(
    () =>
      performanceReviews.find((performanceReview) => performanceReview.id === selectedPerformanceReviewId) ??
      null,
    [performanceReviews, selectedPerformanceReviewId]
  );

  const finalScoreForm = useMemo(() => {
    if (!selectedPerformanceReview) {
      return EMPTY_FINAL_SCORE_FORM;
    }

    return (
      finalScoreForms[selectedPerformanceReview.id] ?? {
        enabled: selectedPerformanceReview.finalScoreConfig?.enabled ?? false,
        valueColumnId: selectedPerformanceReview.finalScoreConfig?.valueColumnId ?? '',
        weightColumnId: selectedPerformanceReview.finalScoreConfig?.weightColumnId ?? '',
        method: selectedPerformanceReview.finalScoreConfig?.method ?? 'average'
      }
    );
  }, [finalScoreForms, selectedPerformanceReview]);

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

  const scorableColumns = useMemo(
    () => selectedReviewColumns.filter((reviewColumn) => reviewColumn.isScorable),
    [selectedReviewColumns]
  );

  const weightedScoreColumns = useMemo(
    () =>
      scorableColumns.filter(
        (reviewColumn) =>
          reviewColumn.dataType !== 'computed' ||
          reviewColumn.computedConfig?.scope !== 'down_rows'
      ),
    [scorableColumns]
  );

  const weightedScoreWeightColumns = useMemo(
    () =>
      selectedReviewColumns.filter(
        (reviewColumn) =>
          (reviewColumn.dataType === 'rating' ||
            reviewColumn.dataType === 'number' ||
            reviewColumn.dataType === 'computed') &&
          (reviewColumn.dataType !== 'computed' ||
            reviewColumn.computedConfig?.scope !== 'down_rows')
      ),
    [selectedReviewColumns]
  );

  const finalScorePreview = useMemo(() => {
    if (!finalScoreForm.enabled) {
      return null;
    }

    const valueColumn = selectedReviewColumns.find(
      (reviewColumn) => reviewColumn.id === finalScoreForm.valueColumnId
    );
    const weightColumn = selectedReviewColumns.find(
      (reviewColumn) => reviewColumn.id === finalScoreForm.weightColumnId
    );

    if (!valueColumn) {
      return {
        formula: 'Choose a value column to preview the final-score formula.',
        example: null
      };
    }

    if (finalScoreForm.method === 'weighted_average' && !weightColumn) {
      return {
        formula: `Formula: sum(${valueColumn.columnName} × Weight column) / sum(Weight column)`,
        example: 'Choose a weight column to preview the weighted-average example.'
      };
    }

    switch (finalScoreForm.method) {
      case 'sum':
        return {
          formula: `Formula: sum(${valueColumn.columnName} across used rows)`,
          example: `Example: ${FINAL_SCORE_PREVIEW_EXAMPLES.sum}`
        };
      case 'weighted_average':
        const weightColumnName = weightColumn?.columnName ?? 'Weight column';
        return {
          formula: `Formula: sum(${valueColumn.columnName} x ${weightColumnName}) / sum(${weightColumnName})`,
          example: `Example: ${FINAL_SCORE_PREVIEW_EXAMPLES.weighted_average}`
        };
      case 'average':
      default:
        return {
          formula: `Formula: average(${valueColumn.columnName} across used rows)`,
          example: `Example: ${FINAL_SCORE_PREVIEW_EXAMPLES.average}`
        };
    }
  }, [
    finalScoreForm.enabled,
    finalScoreForm.method,
    finalScoreForm.valueColumnId,
    finalScoreForm.weightColumnId,
    selectedReviewColumns
  ]);

  const computedOperationOptions = useMemo(
    () =>
      reviewColumnForm.computedScope === 'down_rows'
        ? COMPUTED_OPERATION_OPTIONS.filter((option) => option.value !== 'multiply')
        : COMPUTED_OPERATION_OPTIONS,
    [reviewColumnForm.computedScope]
  );

  const selectableComputedSourceColumns = useMemo(
    () =>
      reviewColumnForm.computedScope === 'down_rows'
        ? compatibleComputedSourceColumns.filter((reviewColumn) => reviewColumn.isScorable)
        : compatibleComputedSourceColumns,
    [compatibleComputedSourceColumns, reviewColumnForm.computedScope]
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

  const loadHrPerformanceReviews = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{
          performanceReviews: PerformanceReviewDefinition[];
        }>('/api/tenant/performance/reviews?ownedBy=hr');
        setHrPerformanceReviews(
          response.performanceReviews.filter((performanceReview) => performanceReview.ownedBy === 'hr')
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load HR-owned performance reviews'
        );
      }
    });
  };

  const loadScoreBands = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{
          scoreBands: PerformanceReviewScoreBand[];
        }>('/api/tenant/performance/score-bands');
        setScoreBands(response.scoreBands);
      } catch (loadError) {
        setScoreBandError(
          loadError instanceof Error ? loadError.message : 'Unable to load score bands'
        );
      }
    });
  };

  useEffect(() => {
    loadHrPerformanceReviews();
    loadScoreBands();
  }, []);

  const savePerformancePeriodSettings = () => {
    startTransition(async () => {
      try {
        setPeriodSettingsError(null);
        setPeriodSettingsStatusMessage(null);
        const response = await requestJson<{
          settings: PerformancePeriodSettings;
        }>('/api/tenant/performance/period-settings', {
          method: 'PATCH',
          body: JSON.stringify({
            weekStartsOn: periodSettings.weekStartsOn,
            fiscalYearStartMonth: periodSettings.fiscalYearStartMonth
          })
        });
        setPeriodSettings(response.settings);
        setPeriodSettingsStatusMessage('Performance Review period settings updated.');
      } catch (saveError) {
        setPeriodSettingsError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to update Performance Review period settings'
        );
      }
    });
  };

  const saveFinalScoreConfig = () => {
    if (!selectedPerformanceReview) {
      setFinalScoreError('Choose a Performance Review first.');
      return;
    }

    if (finalScoreForm.enabled && !finalScoreForm.valueColumnId) {
      setFinalScoreError('Choose the value column for the final score.');
      return;
    }

    if (
      finalScoreForm.enabled &&
      finalScoreForm.method === 'weighted_average' &&
      !finalScoreForm.weightColumnId
    ) {
      setFinalScoreError('Choose the weight column for weighted average.');
      return;
    }

    startTransition(async () => {
      try {
        setFinalScoreError(null);
        setFinalScoreStatusMessage(null);

        const requestedConfig = {
          enabled: finalScoreForm.enabled,
          method: finalScoreForm.enabled ? finalScoreForm.method : null,
          valueColumnId: finalScoreForm.enabled ? finalScoreForm.valueColumnId : null,
          weightColumnId:
            finalScoreForm.enabled && finalScoreForm.method === 'weighted_average'
              ? finalScoreForm.weightColumnId
              : null
        };

        const response = await requestJson<{ performanceReview: PerformanceReviewDefinition }>(
          `/api/tenant/performance/reviews/${selectedPerformanceReview.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              finalScoreEnabled: requestedConfig.enabled,
              finalScoreMethod: requestedConfig.method,
              finalScoreValueColumnId: requestedConfig.valueColumnId,
              finalScoreWeightColumnId: requestedConfig.weightColumnId
            })
          }
        );

        const persistedConfig = response.performanceReview.finalScoreConfig;
        const didPersist =
          !requestedConfig.enabled
            ? persistedConfig?.enabled !== true
            : persistedConfig?.enabled === true &&
              persistedConfig.valueColumnId === requestedConfig.valueColumnId &&
              persistedConfig.weightColumnId === requestedConfig.weightColumnId &&
              persistedConfig.method === requestedConfig.method;

        if (!didPersist) {
          throw new Error(
            'Final score configuration was not persisted. Reload the page and try again.'
          );
        }

        setPerformanceReviews((current) =>
          current.map((performanceReview) =>
            performanceReview.id === response.performanceReview.id
              ? response.performanceReview
              : performanceReview
          )
        );

        setFinalScoreForms((current) => {
          return Object.fromEntries(
            Object.entries(current).filter(
              ([reviewId]) => reviewId !== selectedPerformanceReview.id
            )
          );
        });
        setFinalScoreStatusMessage('Final score configuration updated.');
      } catch (saveError) {
        setFinalScoreError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to update final score configuration'
        );
      }
    });
  };

  const saveScoreBands = () => {
    startTransition(async () => {
      try {
        setScoreBandError(null);
        setScoreBandStatusMessage(null);

        const response = await requestJson<{
          scoreBands: PerformanceReviewScoreBand[];
        }>('/api/tenant/performance/score-bands', {
          method: 'PATCH',
          body: JSON.stringify({
            bands: scoreBands.map((band, index) => ({
              label: band.label,
              lowerBound: band.lowerBound,
              upperBound: band.upperBound,
              displayOrder: band.displayOrder || index + 1,
              color: band.color
            }))
          })
        });

        setScoreBands(response.scoreBands);
        setScoreBandStatusMessage('Performance Review score bands updated.');
      } catch (saveError) {
        setScoreBandError(
          saveError instanceof Error ? saveError.message : 'Unable to update score bands'
        );
      }
    });
  };

  const loadTemplates = (filters?: typeof templateFilters) => {
    startTransition(async () => {
      try {
        const activeFilters = filters ?? templateFilters;
        const query = new URLSearchParams();
        query.set('ownerPath', 'hr');

        if (activeFilters.performanceReviewDefinitionId) {
          query.set(
            'performanceReviewDefinitionId',
            activeFilters.performanceReviewDefinitionId
          );
        }

        if (activeFilters.templateName.trim()) {
          query.set('templateName', activeFilters.templateName.trim());
        }

        if (activeFilters.cycleName.trim()) {
          query.set('cycleName', activeFilters.cycleName.trim());
        }

        if (activeFilters.cadence) {
          query.set('cadence', activeFilters.cadence);
        }

        if (activeFilters.periodStartFrom) {
          query.set('periodStartFrom', activeFilters.periodStartFrom);
        }

        if (activeFilters.periodEndTo) {
          query.set('periodEndTo', activeFilters.periodEndTo);
        }

        const response = await requestJson<{
          templates: PerformanceReviewTemplate[];
        }>(`/api/tenant/performance/templates?${query.toString()}`);
        setTemplates(response.templates);
      } catch (loadError) {
        setTemplateRequestError(
          loadError instanceof Error ? loadError.message : 'Unable to load templates'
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
      return;
    }

    loadReviewColumns(selectedPerformanceReviewId);
  }, [selectedPerformanceReviewId]);

  const closeReviewColumnDrawer = useCallback(() => {
    setReviewColumnDrawerOpen(false);
    setEditingReviewColumnId(null);
    setReviewColumnPerformanceReviewId(null);
    setReviewColumnForm(EMPTY_REVIEW_COLUMN_FORM);
    setReviewColumnFormError(null);
    setReviewColumnStatusMessage(null);
    setReviewColumnRequestError(null);
    setReviewColumnAvailableColumns([]);
  }, []);

  useEffect(() => {
    if (!reviewColumnDrawerOpen || !reviewColumnStatusMessage) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setReviewColumnDrawerOpen(false);
      setEditingReviewColumnId(null);
      setReviewColumnPerformanceReviewId(null);
      setReviewColumnForm(EMPTY_REVIEW_COLUMN_FORM);
      setReviewColumnFormError(null);
      setReviewColumnStatusMessage(null);
      setReviewColumnRequestError(null);
      setReviewColumnAvailableColumns([]);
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
        loadHrPerformanceReviews();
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
      selectedReviewColumns.reduce(
        (highestDisplayOrder, reviewColumn) =>
          Math.max(highestDisplayOrder, reviewColumn.displayOrder),
        0
      ) + 1;

    setReviewColumnDrawerOpen(true);
    setEditingReviewColumnId(null);
    setReviewColumnPerformanceReviewId(selectedPerformanceReviewId);
    setReviewColumnAvailableColumns(selectedReviewColumns);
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
    setReviewColumnAvailableColumns(selectedReviewColumns);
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
      computedScope:
        reviewColumn.computedConfig?.scope === 'down_rows' ? 'down_rows' : 'per_row'
    });
    setReviewColumnFormError(null);
    setReviewColumnStatusMessage(null);
    setReviewColumnRequestError(null);
    setStatusMessage(null);
    setError(null);
  };

  const openCreateTemplateDrawer = () => {
    setTemplateDrawerOpen(true);
    setTemplateForm({
      ...EMPTY_TEMPLATE_FORM,
      performanceReviewDefinitionId: hrPerformanceReviews[0]?.id ?? ''
    });
    setTemplateFormError(null);
    setTemplateRequestError(null);
    setTemplateStatusMessage(null);
    setTemplateActionMessage(null);
  };

  const closeTemplateDrawer = () => {
    setTemplateDrawerOpen(false);
    setTemplateForm({
      ...EMPTY_TEMPLATE_FORM,
      performanceReviewDefinitionId: hrPerformanceReviews[0]?.id ?? ''
    });
    setTemplateFormError(null);
    setTemplateRequestError(null);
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
            reviewColumnForm.type === 'computed' ? reviewColumnForm.computedScope : null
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
            computedScope:
              response.reviewColumn.computedConfig?.scope === 'down_rows'
                ? 'down_rows'
                : 'per_row'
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

  const saveTemplate = () => {
    if (!templateForm.performanceReviewDefinitionId) {
      setTemplateFormError('Performance review is required.');
      setTemplateRequestError('Please choose the Performance Review first.');
      return;
    }

    if (templateForm.templateName.trim().length < 2) {
      setTemplateFormError('Template name must be at least 2 characters.');
      setTemplateRequestError('Please fix the highlighted template field.');
      return;
    }

    if (templateForm.cycleName.trim().length < 2) {
      setTemplateFormError('Cycle name must be at least 2 characters.');
      setTemplateRequestError('Please fix the highlighted template field.');
      return;
    }

    if (!templateForm.periodStart || !templateForm.periodEnd) {
      setTemplateFormError('Period start and period end are required.');
      setTemplateRequestError('Please complete the template period.');
      return;
    }

    startTransition(async () => {
      try {
        setTemplateFormError(null);
        setTemplateRequestError(null);
        setTemplateStatusMessage(null);
        setTemplateActionMessage(null);

        await requestJson<{ template: PerformanceReviewTemplate }>(
          '/api/tenant/performance/templates',
          {
            method: 'POST',
            body: JSON.stringify({
              ownerPath: 'hr',
              performanceReviewDefinitionId: templateForm.performanceReviewDefinitionId,
              templateName: templateForm.templateName,
              description: templateForm.description.trim() || null,
              cycleName: templateForm.cycleName,
              cadence: templateForm.cadence,
              periodStart: templateForm.periodStart,
              periodEnd: templateForm.periodEnd
            })
          }
        );

        setTemplateStatusMessage('Performance review template created.');
        loadTemplates();
        closeTemplateDrawer();
      } catch (saveError) {
        setTemplateRequestError(
          saveError instanceof Error
            ? saveError.message
            : 'Unable to save performance review template'
        );
      }
    });
  };

  const openTemplateActionEntry = (
    action: PerformanceReviewTemplate['actions'][number],
    template: PerformanceReviewTemplate
  ) => {
    setTemplateActionMessage(
      `${action} for ${template.templateName} will be wired in the next performance review story.`
    );
  };

  const addScoreBand = () => {
    setScoreBands((current) => {
      const lastBand = [...current].sort((left, right) => left.displayOrder - right.displayOrder).at(-1);
      const nextLowerBound = lastBand ? Number((lastBand.upperBound + 0.01).toFixed(2)) : 1;
      const nextUpperBound = Number((nextLowerBound + 0.99).toFixed(2));

      return [
        ...current,
        {
          id: `draft-${String(Date.now())}`,
          tenantId: current[0]?.tenantId ?? '',
          label: '',
          lowerBound: nextLowerBound,
          upperBound: nextUpperBound,
          displayOrder: current.length + 1,
          color: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];
    });
  };

  const updateScoreBand = (
    bandId: string,
    field: 'label' | 'lowerBound' | 'upperBound' | 'displayOrder' | 'color',
    value: string
  ) => {
    setScoreBands((current) =>
      current.map((band) =>
        band.id !== bandId
          ? band
          : {
              ...band,
              [field]:
                field === 'lowerBound' || field === 'upperBound' || field === 'displayOrder'
                  ? Number(value || 0)
                  : value
            }
      )
    );
  };

  const removeScoreBand = (bandId: string) => {
    setScoreBands((current) =>
      current
        .filter((band) => band.id !== bandId)
        .map((band, index) => ({
          ...band,
          displayOrder: index + 1
        }))
    );
  };

  const updateActiveFinalScoreForm = (
    updater: (current: FinalScoreFormState) => FinalScoreFormState
  ) => {
    if (!selectedPerformanceReview) {
      return;
    }

    setFinalScoreForms((current) => ({
      ...current,
      [selectedPerformanceReview.id]: updater(
        current[selectedPerformanceReview.id] ?? {
          enabled: selectedPerformanceReview.finalScoreConfig?.enabled ?? false,
          valueColumnId: selectedPerformanceReview.finalScoreConfig?.valueColumnId ?? '',
          weightColumnId: selectedPerformanceReview.finalScoreConfig?.weightColumnId ?? '',
          method: selectedPerformanceReview.finalScoreConfig?.method ?? 'average'
        }
      )
    }));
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
        title="Performance Review period settings"
        description="These tenant-wide settings control how weekly and fiscal cadence boundaries are derived for recurring Performance Review series."
        actions={
          <button
            type="button"
            onClick={savePerformancePeriodSettings}
            className="btn-primary"
          >
            Save settings
          </button>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Week starts on
            <select
              value={periodSettings.weekStartsOn}
              onChange={(event) => {
                setPeriodSettings((current) => ({
                  ...current,
                  weekStartsOn: event.target.value as PerformancePeriodSettings['weekStartsOn']
                }));
              }}
              className="control-input"
            >
              {WEEK_START_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Fiscal year start month
            <select
              value={String(periodSettings.fiscalYearStartMonth)}
              onChange={(event) => {
                setPeriodSettings((current) => ({
                  ...current,
                  fiscalYearStartMonth: Number(event.target.value)
                }));
              }}
              className="control-input"
            >
              {FISCAL_YEAR_MONTH_OPTIONS.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {periodSettingsStatusMessage ? (
          <p className="feedback-success mt-4">{periodSettingsStatusMessage}</p>
        ) : null}
        {periodSettingsError ? <p className="feedback-error mt-4">{periodSettingsError}</p> : null}
      </SectionCard>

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
              {selectedReviewColumns.length ? (
                selectedReviewColumns.map((reviewColumn) => (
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

      <SectionCard
        title="Final score configuration"
        description={
          selectedPerformanceReview
            ? `Choose which scorable column becomes the final score for ${selectedPerformanceReview.name}.`
            : 'Select a Performance Review definition first.'
        }
        actions={
          <button
            type="button"
            onClick={saveFinalScoreConfig}
            className="btn-primary"
            disabled={!selectedPerformanceReview}
          >
            Save final score
          </button>
        }
      >
        {selectedPerformanceReview ? (
          <div className="space-y-4">
            <label className="flex items-center gap-3 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={finalScoreForm.enabled}
                onChange={(event) => {
                  updateActiveFinalScoreForm((current) => ({
                    ...current,
                    enabled: event.target.checked
                  }));
                }}
              />
              Enable final score for this Performance Review
            </label>

            {finalScoreForm.enabled ? (
              <>
                <div className="grid gap-4 md:grid-cols-3">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Value column
                    <select
                      value={finalScoreForm.valueColumnId}
                      onChange={(event) => {
                        updateActiveFinalScoreForm((current) => ({
                          ...current,
                          valueColumnId: event.target.value
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="" disabled>
                        Select scorable column
                      </option>
                      {(finalScoreForm.method === 'weighted_average'
                        ? weightedScoreColumns
                        : scorableColumns
                      ).map((reviewColumn) => (
                        <option key={reviewColumn.id} value={reviewColumn.id}>
                          {reviewColumn.columnName} ({reviewColumn.dataType})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Final score method
                    <select
                      value={finalScoreForm.method}
                      onChange={(event) => {
                        updateActiveFinalScoreForm((current) => ({
                          ...current,
                          method: event.target.value as 'sum' | 'average' | 'weighted_average',
                          weightColumnId:
                            event.target.value === 'weighted_average' ? current.weightColumnId : ''
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="average">Average</option>
                      <option value="sum">Sum</option>
                      <option value="weighted_average">Weighted average</option>
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Weight column
                    <select
                      value={finalScoreForm.weightColumnId}
                      onChange={(event) => {
                        updateActiveFinalScoreForm((current) => ({
                          ...current,
                          weightColumnId: event.target.value
                        }));
                      }}
                      className="control-input"
                      disabled={finalScoreForm.method !== 'weighted_average'}
                    >
                      <option value="" disabled>
                        {finalScoreForm.method === 'weighted_average'
                          ? 'Select numeric weight column'
                          : 'Weight column not required'}
                      </option>
                      {weightedScoreWeightColumns.map((reviewColumn) => (
                        <option key={reviewColumn.id} value={reviewColumn.id}>
                          {reviewColumn.columnName} ({reviewColumn.dataType})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {finalScorePreview ? (
                  <div className="rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <p className="font-medium text-slate-900">{finalScorePreview.formula}</p>
                    {finalScorePreview.example ? (
                      <p className="mt-1 text-[color:var(--text-muted)]">
                        {finalScorePreview.example}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-[color:var(--text-muted)]">
                Comment-only Performance Reviews can keep final scoring disabled.
              </p>
            )}

            {finalScoreStatusMessage ? (
              <p className="feedback-success">{finalScoreStatusMessage}</p>
            ) : null}
            {finalScoreError ? <p className="feedback-error">{finalScoreError}</p> : null}
          </div>
        ) : (
          <div className="px-1 text-sm text-[color:var(--text-muted)]">
            Create or select a Performance Review definition to configure final scoring.
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Performance Review score bands"
        description="These tenant-wide score bands map the computed final score to a label and color."
        actions={
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={addScoreBand} className="btn-secondary">
              Add band
            </button>
            <button type="button" onClick={saveScoreBands} className="btn-primary">
              Save score bands
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {scoreBands.map((band) => (
            <div
              key={band.id}
              className="grid gap-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] p-4 md:grid-cols-[minmax(0,1.4fr)_10rem_10rem_8rem_minmax(0,1fr)_auto]"
            >
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Label
                <input
                  value={band.label}
                  onChange={(event) => {
                    updateScoreBand(band.id, 'label', event.target.value);
                  }}
                  className="control-input"
                  placeholder="Excellent"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Lower bound
                <input
                  type="number"
                  step="0.01"
                  value={band.lowerBound}
                  onChange={(event) => {
                    updateScoreBand(band.id, 'lowerBound', event.target.value);
                  }}
                  className="control-input"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Upper bound
                <input
                  type="number"
                  step="0.01"
                  value={band.upperBound}
                  onChange={(event) => {
                    updateScoreBand(band.id, 'upperBound', event.target.value);
                  }}
                  className="control-input"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Order
                <input
                  type="number"
                  min={1}
                  value={band.displayOrder}
                  onChange={(event) => {
                    updateScoreBand(band.id, 'displayOrder', event.target.value);
                  }}
                  className="control-input"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Color
                <input
                  value={band.color ?? ''}
                  onChange={(event) => {
                    updateScoreBand(band.id, 'color', event.target.value);
                  }}
                  className="control-input"
                  placeholder="#22c55e"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    removeScoreBand(band.id);
                  }}
                  className="btn-secondary"
                  disabled={scoreBands.length === 1}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          {scoreBandStatusMessage ? (
            <p className="feedback-success">{scoreBandStatusMessage}</p>
          ) : null}
          {scoreBandError ? <p className="feedback-error">{scoreBandError}</p> : null}
        </div>
      </SectionCard>

      {showTemplateSection ? (
      <SectionCard
        title="Performance review templates"
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setTemplateGuideOpen((current) => !current);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              aria-label={
                templateGuideOpen
                  ? 'Hide performance review template guide'
                  : 'Show performance review template guide'
              }
              aria-expanded={templateGuideOpen}
            >
              <span className="text-base font-semibold leading-none">i</span>
            </button>
            <button
              type="button"
              onClick={openCreateTemplateDrawer}
              className="btn-primary"
              disabled={!hrPerformanceReviews.length}
            >
              Add template
            </button>
          </>
        }
      >
        {templateGuideOpen ? (
          <div className="mb-6 rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-5 text-sm leading-7 text-[color:var(--text-muted)]">
            HR templates can be created here only for HR-owned Performance Reviews. Manager-owned
            template creation stays reserved for the future ESS manager flow.
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-6">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
              Performance review name
              <select
                value={templateFilters.performanceReviewDefinitionId}
                onChange={(event) => {
                  setTemplateFilters((current) => ({
                    ...current,
                    performanceReviewDefinitionId: event.target.value
                  }));
                }}
                className="control-input"
              >
                <option value="">All HR-owned performance reviews</option>
                {hrPerformanceReviews.map((performanceReview) => (
                  <option key={performanceReview.id} value={performanceReview.id}>
                    {performanceReview.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Template name
              <input
                value={templateFilters.templateName}
                onChange={(event) => {
                  setTemplateFilters((current) => ({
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
                value={templateFilters.cycleName}
                onChange={(event) => {
                  setTemplateFilters((current) => ({
                    ...current,
                    cycleName: event.target.value
                  }));
                }}
                className="control-input"
                placeholder="Search cycle"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Cadence
              <select
                value={templateFilters.cadence}
                onChange={(event) => {
                  setTemplateFilters((current) => ({
                    ...current,
                    cadence: event.target.value as '' | PerformanceReviewTemplate['cadence']
                  }));
                }}
                className="control-input"
              >
                <option value="">All cadence</option>
                {CADENCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-3">
              <button
                type="button"
                onClick={() => {
                  loadTemplates(templateFilters);
                }}
                className="btn-secondary"
              >
                Apply filters
              </button>
              <button
                type="button"
                onClick={() => {
                  setTemplateFilters(EMPTY_TEMPLATE_FILTERS);
                  loadTemplates(EMPTY_TEMPLATE_FILTERS);
                }}
                className="btn-secondary"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Period from
              <FormattedDateInput
                                value={templateFilters.periodStartFrom}
                onChange={(event) => {
                  setTemplateFilters((current) => ({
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
                                value={templateFilters.periodEndTo}
                onChange={(event) => {
                  setTemplateFilters((current) => ({
                    ...current,
                    periodEndTo: event.target.value
                  }));
                }}
                className="control-input"
              />
            </label>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-xl)] border border-[color:var(--border)]">
            <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
              <thead className="bg-[color:var(--surface-muted)] text-left text-[color:var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Template name</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold">Cycle name</th>
                  <th className="px-4 py-3 font-semibold">Cadence</th>
                  <th className="px-4 py-3 font-semibold">Period start</th>
                  <th className="px-4 py-3 font-semibold">Period end</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--border)] bg-white">
                {templates.length ? (
                  templates.map((template) => (
                    <tr key={template.id}>
                      <td className="px-4 py-4 align-top">
                        <p className="font-semibold text-slate-900">{template.templateName}</p>
                        <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          {template.performanceReviewName}
                        </p>
                      </td>
                      <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                        {template.description?.trim() || 'No description'}
                      </td>
                      <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                        {template.cycleName}
                      </td>
                      <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                        {CADENCE_OPTIONS.find((option) => option.value === template.cadence)?.label ??
                          template.cadence}
                      </td>
                      <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                        {template.periodStart}
                      </td>
                      <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                        {template.periodEnd}
                      </td>
                      <td className="px-4 py-4 align-top">
                        <div className="flex flex-wrap gap-2">
                          {template.actions.map((action) => (
                            <button
                              key={action}
                              type="button"
                              onClick={() => {
                                openTemplateActionEntry(action, template);
                              }}
                              className="btn-secondary !px-3 !py-2"
                            >
                              {action}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-6 text-sm text-[color:var(--text-muted)]"
                    >
                      No templates match the current HR filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>
      ) : null}

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      {showTemplateSection && templateStatusMessage ? <p className="feedback-success">{templateStatusMessage}</p> : null}
      {showTemplateSection && templateRequestError ? <p className="feedback-error">{templateRequestError}</p> : null}
      {showTemplateSection && templateActionMessage ? (
        <p className="text-sm text-[color:var(--text-muted)]">{templateActionMessage}</p>
      ) : null}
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
                      {computedOperationOptions.map((operation) => (
                        <option key={operation.value} value={operation.value}>
                          {operation.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Scope
                    <select
                      value={reviewColumnForm.computedScope}
                      onChange={(event) => {
                        const nextScope = event.target.value as 'per_row' | 'down_rows';
                        setReviewColumnForm((current) => ({
                          ...current,
                          computedScope: nextScope,
                          computedOperation:
                            nextScope === 'down_rows' && current.computedOperation === 'multiply'
                              ? ''
                              : current.computedOperation,
                          computedSourceColumnIds:
                            nextScope === 'down_rows'
                              ? current.computedSourceColumnIds.slice(0, 1)
                              : current.computedSourceColumnIds
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="per_row">Per row</option>
                      <option value="down_rows">Down rows</option>
                    </select>
                  </label>
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-slate-900">Source columns</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {reviewColumnForm.computedScope === 'down_rows'
                        ? 'Down-rows aggregation uses exactly one scorable numeric-compatible source column across the used rows.'
                        : 'Only numeric-compatible columns are available for computed operations in this phase.'}
                    </p>
                    {selectableComputedSourceColumns.length ? (
                      <div className="grid gap-2">
                        {selectableComputedSourceColumns.map((sourceColumn) => {
                          const checked = reviewColumnForm.computedSourceColumnIds.includes(
                            sourceColumn.id
                          );

                          return (
                            <label
                              key={sourceColumn.id}
                              className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-3 py-3 text-sm text-[color:var(--text-muted)]"
                            >
                              <input
                                type={
                                  reviewColumnForm.computedScope === 'down_rows'
                                    ? 'radio'
                                    : 'checkbox'
                                }
                                checked={checked}
                                onChange={() => {
                                  setReviewColumnForm((current) => ({
                                    ...current,
                                    computedSourceColumnIds:
                                      current.computedScope === 'down_rows'
                                        ? checked
                                          ? []
                                          : [sourceColumn.id]
                                        : checked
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

      {showTemplateSection && templateDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close performance review template drawer"
            className="app-drawer-backdrop"
            onClick={closeTemplateDrawer}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Performance Review</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  Add template
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Create the HR-owned Performance Review template first. It will start in draft and
                  later feed Prepare, Assign, and employee Performance Review flows.
                </p>
              </div>
              <button
                type="button"
                onClick={closeTemplateDrawer}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-4">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Performance review
                <select
                  value={templateForm.performanceReviewDefinitionId}
                  onChange={(event) => {
                    setTemplateForm((current) => ({
                      ...current,
                      performanceReviewDefinitionId: event.target.value
                    }));
                  }}
                  className="control-input"
                >
                  <option value="" disabled>
                    Select performance review
                  </option>
                  {hrPerformanceReviews.map((performanceReview) => (
                    <option key={performanceReview.id} value={performanceReview.id}>
                      {performanceReview.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Template name
                <input
                  value={templateForm.templateName}
                  onChange={(event) => {
                    setTemplateForm((current) => ({
                      ...current,
                      templateName: event.target.value
                    }));
                  }}
                  className="control-input"
                  placeholder="FY26 H1 leadership review"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={templateForm.description}
                  onChange={(event) => {
                    setTemplateForm((current) => ({
                      ...current,
                      description: event.target.value
                    }));
                  }}
                  className="control-input min-h-28"
                  placeholder="Optional summary for this reusable Performance Review template"
                />
              </label>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Cycle name
                  <input
                    value={templateForm.cycleName}
                    onChange={(event) => {
                      setTemplateForm((current) => ({
                        ...current,
                        cycleName: event.target.value
                      }));
                    }}
                    className="control-input"
                    placeholder="H1 2026"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Cadence
                  <select
                    value={templateForm.cadence}
                    onChange={(event) => {
                      setTemplateForm((current) => ({
                        ...current,
                        cadence: event.target.value as PerformanceReviewTemplate['cadence']
                      }));
                    }}
                    className="control-input"
                  >
                    {CADENCE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Period start
                  <FormattedDateInput
                                        value={templateForm.periodStart}
                    onChange={(event) => {
                      setTemplateForm((current) => ({
                        ...current,
                        periodStart: event.target.value
                      }));
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Period end
                  <FormattedDateInput
                                        value={templateForm.periodEnd}
                    onChange={(event) => {
                      setTemplateForm((current) => ({
                        ...current,
                        periodEnd: event.target.value
                      }));
                    }}
                    className="control-input"
                  />
                </label>
              </div>
              {templateFormError ? <p className="feedback-error">{templateFormError}</p> : null}
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={saveTemplate} className="btn-primary">
                  Save template
                </button>
                <button type="button" onClick={closeTemplateDrawer} className="btn-secondary">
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


