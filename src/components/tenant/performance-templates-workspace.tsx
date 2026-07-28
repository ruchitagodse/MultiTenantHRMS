'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { SectionCard } from '@/components/ui/workspace-primitives';

type PerformanceReviewDefinition = {
  id: string;
  tenantId: string;
  name: string;
  ownedBy: 'hr' | 'manager';
  createdAt: string;
  updatedAt: string;
};

type PerformanceReviewTemplate = {
  id: string;
  tenantId: string;
  performanceReviewDefinitionId: string;
  seriesId: string;
  parentTemplateId: string | null;
  autoRenew: boolean;
  isSeriesHead: boolean;
  performanceReviewName: string;
  performanceReviewOwnedBy: 'hr' | 'manager';
  templateName: string;
  description: string | null;
  cycleName: string;
  cadence: 'weekly' | 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
  periodStart: string;
  periodEnd: string;
  status: 'draft' | 'ready' | 'active' | 'closed';
  assignmentCount: number;
  hasAssignedEmployees: boolean;
  performanceReviewCount: number;
  actions: readonly ['Prepare', 'Assign', 'View Performance Review'];
  createdAt: string;
  updatedAt: string;
};

type PerformanceTemplatesWorkspaceProps = {
  initialPerformanceReviews: PerformanceReviewDefinition[];
  initialTemplates: PerformanceReviewTemplate[];
  ownerPath: 'hr' | 'manager';
};

type TemplateStatusFilter = 'all' | 'draft' | 'active' | 'closed';

type TemplateAction = {
  key: string;
  label: string;
  onClick: () => void;
};

type PendingTemplateConfirmation =
  | {
      action: 'clone-forward';
      template: PerformanceReviewTemplate;
    }
  | {
      action: 'closed';
      template: PerformanceReviewTemplate;
    }
  | {
      action: 'delete';
      template: PerformanceReviewTemplate;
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

const CADENCE_OPTIONS = [
  { value: 'weekly', label: 'Weekly' },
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

const getTemplateStatusLabel = (status: PerformanceReviewTemplate['status']) => {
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

const getTemplateStatusClassName = (status: PerformanceReviewTemplate['status']) => {
  switch (status) {
    case 'active':
      return 'status-pill-success';
    case 'closed':
      return 'status-pill-neutral';
    case 'ready':
      return 'status-pill-brand';
    case 'draft':
    default:
      return 'status-pill-warning';
  }
};

const getCadenceLabel = (cadence: PerformanceReviewTemplate['cadence']) =>
  CADENCE_OPTIONS.find((option) => option.value === cadence)?.label ?? cadence;

const getTemplateConfirmationContent = (
  pendingAction: PendingTemplateConfirmation | null
): {
  title: string;
  message: string;
  confirmLabel: string;
  confirmButtonClassName: string;
} | null => {
  if (!pendingAction) {
    return null;
  }

  if (pendingAction.action === 'clone-forward') {
    return {
      title: 'Clone next period',
      message: `Create the next period from "${pendingAction.template.templateName}"? This will copy the prepared rows and current assignments into a new Performance Review period.`,
      confirmLabel: 'Clone next period',
      confirmButtonClassName: 'btn-primary'
    };
  }

  if (pendingAction.action === 'closed') {
    return {
      title: 'Close Performance Review template',
      message: `Close "${pendingAction.template.templateName}" for this period? This will stop active work for the period. You can still view the existing Performance Review records afterward.`,
      confirmLabel: 'Close template',
      confirmButtonClassName: 'btn-primary'
    };
  }

  return {
    title: 'Delete Performance Review template',
    message: `Delete "${pendingAction.template.templateName}" permanently? This action cannot be undone.`,
    confirmLabel: 'Delete template',
    confirmButtonClassName: 'btn-danger'
  };
};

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

type MoreMenuProps = {
  items: TemplateAction[];
  disabled: boolean;
};

function MoreMenu({ items, disabled }: MoreMenuProps) {
  if (!items.length) {
    return null;
  }

  return (
    <details className="group relative [&_summary]:list-none">
      <summary className="btn-secondary !px-3 !py-2 cursor-pointer select-none [&::-webkit-details-marker]:hidden">
        More
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-52 rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-1 shadow-xl">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            disabled={disabled}
            className="block w-full rounded-md px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-[color:var(--surface-muted)] disabled:opacity-50"
          >
            {item.label}
          </button>
        ))}
      </div>
    </details>
  );
}

export function PerformanceTemplatesWorkspace({
  initialPerformanceReviews,
  initialTemplates,
  ownerPath
}: PerformanceTemplatesWorkspaceProps) {
  const TEMPLATE_SUCCESS_CLOSE_DELAY_MS = 1800;
  const ownerLabel = ownerPath === 'hr' ? 'HR' : 'Manager';
  const router = useRouter();
  const [performanceReviews] = useState(initialPerformanceReviews);
  const [templates, setTemplates] = useState(initialTemplates);
  const [templateFilters, setTemplateFilters] = useState(EMPTY_TEMPLATE_FILTERS);
  const [statusFilter, setStatusFilter] = useState<TemplateStatusFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [templateDrawerOpen, setTemplateDrawerOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateGuideOpen, setTemplateGuideOpen] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    ...EMPTY_TEMPLATE_FORM,
    performanceReviewDefinitionId: initialPerformanceReviews[0]?.id ?? ''
  });
  const [templateFormError, setTemplateFormError] = useState<string | null>(null);
  const [templateStatusMessage, setTemplateStatusMessage] = useState<string | null>(null);
  const [templateRequestError, setTemplateRequestError] = useState<string | null>(null);
  const [templateListError, setTemplateListError] = useState<string | null>(null);
  const [templateActionMessage, setTemplateActionMessage] = useState<string | null>(null);
  const [activeTemplateAction, setActiveTemplateAction] = useState<string | null>(null);
  const [pendingTemplateConfirmation, setPendingTemplateConfirmation] =
    useState<PendingTemplateConfirmation | null>(null);
  const [pending, startTransition] = useTransition();
  const creatablePerformanceReviews =
    ownerPath === 'hr'
      ? performanceReviews.filter((performanceReview) => performanceReview.ownedBy === 'hr')
      : performanceReviews.filter((performanceReview) => performanceReview.ownedBy === 'manager');

  const isTemplateOwnerForCurrentView = (template: PerformanceReviewTemplate) =>
    template.performanceReviewOwnedBy === ownerPath;

  const loadTemplates = (filters?: typeof templateFilters) => {
    startTransition(async () => {
      try {
        setTemplateListError(null);
        const activeFilters = filters ?? templateFilters;
        const buildQuery = (nextOwnerPath: 'hr' | 'manager') => {
          const query = new URLSearchParams();
          query.set('ownerPath', nextOwnerPath);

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

          return query.toString();
        };

        if (ownerPath === 'hr') {
          const query = new URLSearchParams(buildQuery('hr'));
          query.set('visibilityScope', 'all');
          const response = await requestJson<{
            templates: PerformanceReviewTemplate[];
          }>(`/api/tenant/performance/templates?${query.toString()}`);
          setTemplates(response.templates);
          return;
        }

        const response = await requestJson<{
          templates: PerformanceReviewTemplate[];
        }>(`/api/tenant/performance/templates?${buildQuery(ownerPath)}`);
        setTemplates(response.templates);
      } catch (loadError) {
        setTemplateListError(
          loadError instanceof Error ? loadError.message : 'Unable to load templates'
        );
      }
    });
  };

  useEffect(() => {
    if (!creatablePerformanceReviews.length) {
      return;
    }

    setTemplateForm((current) =>
      current.performanceReviewDefinitionId
        ? current
        : {
            ...current,
            performanceReviewDefinitionId: creatablePerformanceReviews[0]?.id ?? ''
          }
    );
  }, [creatablePerformanceReviews]);

  const closeTemplateDrawer = useCallback(() => {
    setTemplateDrawerOpen(false);
    setEditingTemplateId(null);
    setTemplateForm({
      ...EMPTY_TEMPLATE_FORM,
      performanceReviewDefinitionId: creatablePerformanceReviews[0]?.id ?? ''
    });
    setTemplateFormError(null);
    setTemplateRequestError(null);
  }, [creatablePerformanceReviews]);

  useEffect(() => {
    if (!templateDrawerOpen || !templateStatusMessage) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setTemplateDrawerOpen(false);
      setEditingTemplateId(null);
      setTemplateForm({
        ...EMPTY_TEMPLATE_FORM,
        performanceReviewDefinitionId: creatablePerformanceReviews[0]?.id ?? ''
      });
      setTemplateFormError(null);
      setTemplateRequestError(null);
    }, TEMPLATE_SUCCESS_CLOSE_DELAY_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [creatablePerformanceReviews, templateDrawerOpen, templateStatusMessage]);

  const openCreateTemplateDrawer = () => {
    setTemplateDrawerOpen(true);
    setEditingTemplateId(null);
    setTemplateForm({
      ...EMPTY_TEMPLATE_FORM,
      performanceReviewDefinitionId: creatablePerformanceReviews[0]?.id ?? ''
    });
    setTemplateFormError(null);
    setTemplateRequestError(null);
    setTemplateStatusMessage(null);
    setTemplateListError(null);
    setTemplateActionMessage(null);
  };

  const openEditTemplateDrawer = (template: PerformanceReviewTemplate) => {
    setTemplateDrawerOpen(true);
    setEditingTemplateId(template.id);
    setTemplateForm({
      performanceReviewDefinitionId: template.performanceReviewDefinitionId,
      templateName: template.templateName,
      description: template.description ?? '',
      cycleName: template.cycleName,
      cadence: template.cadence,
      periodStart: template.periodStart,
      periodEnd: template.periodEnd
    });
    setTemplateFormError(null);
    setTemplateRequestError(null);
    setTemplateStatusMessage(null);
    setTemplateActionMessage(null);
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
          editingTemplateId
            ? `/api/tenant/performance/templates/${editingTemplateId}`
            : '/api/tenant/performance/templates',
          {
            method: editingTemplateId ? 'PATCH' : 'POST',
            body: JSON.stringify({
              ownerPath,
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

        setTemplateStatusMessage(
          editingTemplateId
            ? 'Performance review template updated.'
            : 'Performance review template created.'
        );
        loadTemplates();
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
    if (action === 'Prepare') {
      router.push(
        ownerPath === 'hr'
          ? `/app/work/performance/${template.id}/prepare`
          : `/ess/performance/${template.id}/prepare`
      );
      return;
    }

    if (action === 'Assign') {
      router.push(
        ownerPath === 'hr'
          ? `/app/work/performance/${template.id}/assign`
          : `/ess/performance/${template.id}/assign`
      );
      return;
    }

    router.push(
      ownerPath === 'hr'
        ? `/app/work/performance/${template.id}/reviews`
        : `/ess/performance/${template.id}/reviews`
    );
  };

  const changeTemplateStatus = (
    template: PerformanceReviewTemplate,
    nextStatus: 'closed'
  ) => {
    const actionKey = `${template.id}:${nextStatus}`;

    startTransition(async () => {
      try {
        setActiveTemplateAction(actionKey);
        setTemplateListError(null);
        setTemplateActionMessage(null);

        const response = await requestJson<{ template: PerformanceReviewTemplate }>(
          `/api/tenant/performance/templates/${template.id}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              ownerPath,
              status: nextStatus
            })
          }
        );

        setTemplates((current) =>
          current.map((item) => (item.id === template.id ? response.template : item))
        );
        setTemplateActionMessage(`${template.templateName} is now closed.`);
      } catch (statusError) {
        setTemplateListError(
          statusError instanceof Error
            ? statusError.message
            : 'Unable to update performance review template status'
        );
      } finally {
        setActiveTemplateAction(null);
        setPendingTemplateConfirmation(null);
      }
    });
  };

  const cloneTemplateForward = (template: PerformanceReviewTemplate) => {
    const actionKey = `${template.id}:clone-forward`;

    startTransition(async () => {
      try {
        setActiveTemplateAction(actionKey);
        setTemplateListError(null);
        setTemplateActionMessage(null);

        const response = await requestJson<{ template: PerformanceReviewTemplate }>(
          `/api/tenant/performance/templates/${template.id}/clone-forward`,
          {
            method: 'POST',
            body: JSON.stringify({
              ownerPath
            })
          }
        );

        setTemplateActionMessage(
          `${template.templateName} rolled forward to ${response.template.cycleName}.`
        );
        loadTemplates();
      } catch (cloneError) {
        setTemplateListError(
          cloneError instanceof Error
            ? cloneError.message
            : 'Unable to create the next Performance Review period'
        );
      } finally {
        setActiveTemplateAction(null);
        setPendingTemplateConfirmation(null);
      }
    });
  };

  const deleteTemplate = (template: PerformanceReviewTemplate) => {
    const actionKey = `${template.id}:delete`;

    startTransition(async () => {
      try {
        setActiveTemplateAction(actionKey);
        setTemplateListError(null);
        setTemplateActionMessage(null);

        await requestJson<{ success: boolean }>(
          `/api/tenant/performance/templates/${template.id}`,
          {
            method: 'DELETE',
            body: JSON.stringify({
              ownerPath
            })
          }
        );

        setTemplates((current) => current.filter((item) => item.id !== template.id));
        setTemplateActionMessage(`${template.templateName} was deleted.`);
      } catch (deleteError) {
        setTemplateListError(
          deleteError instanceof Error
            ? deleteError.message
            : 'Unable to delete performance review template'
        );
      } finally {
        setActiveTemplateAction(null);
        setPendingTemplateConfirmation(null);
      }
    });
  };

  const openTemplateConfirmation = (pendingAction: PendingTemplateConfirmation) => {
    setPendingTemplateConfirmation(pendingAction);
    setTemplateListError(null);
    setTemplateActionMessage(null);
  };

  const closeTemplateConfirmation = () => {
    if (activeTemplateAction !== null) {
      return;
    }

    setPendingTemplateConfirmation(null);
  };

  const confirmPendingTemplateAction = () => {
    if (!pendingTemplateConfirmation) {
      return;
    }

    const { template, action } = pendingTemplateConfirmation;

    if (action === 'clone-forward') {
      cloneTemplateForward(template);
      return;
    }

    if (action === 'closed') {
      changeTemplateStatus(template, 'closed');
      return;
    }

    deleteTemplate(template);
  };

  const statusCounts = useMemo(() => {
    const counts = { all: templates.length, draft: 0, active: 0, closed: 0 };
    templates.forEach((template) => {
      if (template.status === 'draft') {
        counts.draft += 1;
      } else if (template.status === 'active') {
        counts.active += 1;
      } else if (template.status === 'closed') {
        counts.closed += 1;
      }
    });
    return counts;
  }, [templates]);

  const templateConfirmationContent = useMemo(
    () => getTemplateConfirmationContent(pendingTemplateConfirmation),
    [pendingTemplateConfirmation]
  );

  const visibleTemplates = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    return templates.filter((template) => {
      if (statusFilter !== 'all' && template.status !== statusFilter) {
        return false;
      }
      if (!search) {
        return true;
      }
      return (
        template.templateName.toLowerCase().includes(search) ||
        template.cycleName.toLowerCase().includes(search) ||
        template.performanceReviewName.toLowerCase().includes(search)
      );
    });
  }, [templates, statusFilter, searchTerm]);

  const buildTemplateActions = (template: PerformanceReviewTemplate): TemplateAction[] => {
    const isOwner = isTemplateOwnerForCurrentView(template);
    const actions: TemplateAction[] = [];
    const busyLabel = (key: string, idle: string, busy: string) =>
      activeTemplateAction === key ? busy : idle;

    if (template.hasAssignedEmployees) {
      actions.push({
        key: 'view',
        label: 'View Performance Review',
        onClick: () => {
          openTemplateActionEntry('View Performance Review', template);
        }
      });
    }

    if (template.status === 'draft' && isOwner) {
      actions.push({
        key: 'prepare',
        label: 'Prepare',
        onClick: () => {
          openTemplateActionEntry('Prepare', template);
        }
      });
    }

    if (isOwner && template.status === 'active') {
      actions.push({
        key: 'assign',
        label: 'Assign',
        onClick: () => {
          openTemplateActionEntry('Assign', template);
        }
      });
      actions.push({
        key: 'prepare-edit',
        label: 'Edit Prepare',
        onClick: () => {
          openTemplateActionEntry('Prepare', template);
        }
      });
    }

    if (isOwner && template.status !== 'draft') {
      actions.push({
        key: 'clone',
        label: busyLabel(`${template.id}:clone-forward`, 'Clone next period', 'Cloning...'),
        onClick: () => {
          openTemplateConfirmation({
            action: 'clone-forward',
            template
          });
        }
      });
    }

    if (isOwner) {
      actions.push({
        key: 'edit',
        label: 'Edit',
        onClick: () => {
          openEditTemplateDrawer(template);
        }
      });
    }

    if (isOwner && template.status === 'active') {
      actions.push({
        key: 'close',
        label: busyLabel(`${template.id}:closed`, 'Close', 'Closing...'),
        onClick: () => {
          openTemplateConfirmation({
            action: 'closed',
            template
          });
        }
      });
    }

    if (isOwner && !template.hasAssignedEmployees && template.status !== 'closed') {
      actions.push({
        key: 'delete',
        label: busyLabel(`${template.id}:delete`, 'Delete', 'Deleting...'),
        onClick: () => {
          openTemplateConfirmation({
            action: 'delete',
            template
          });
        }
      });
    }

    return actions;
  };

  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={`${ownerLabel} Performance Reviews`} value={performanceReviews.length} />
        <StatTile label="Templates" value={templates.length} tone="brand" />
        <StatTile label="Active" value={statusCounts.active} />
        <StatTile label="Draft" value={statusCounts.draft} />
      </section>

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
              disabled={!creatablePerformanceReviews.length}
            >
              Add template
            </button>
          </>
        }
      >
        {templateGuideOpen ? (
          <div className="mb-6 rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-5 text-sm leading-7 text-[color:var(--text-muted)]">
            {ownerPath === 'hr'
              ? 'HR templates belong in Work nav because they are operational entry points. Settings remains the source of truth for Performance Review masters and column definitions.'
              : 'Manager-owned templates belong in the Reporting Manager area because they are operational entry points for manager-led Performance Reviews. Settings remains the source of truth for Performance Review masters and column definitions.'}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <input
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
            }}
            className="control-input max-w-xs flex-1"
            placeholder="Search template, cycle, or review"
            aria-label="Search templates"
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
              { key: 'all', label: 'All', count: statusCounts.all },
              { key: 'active', label: 'Active', count: statusCounts.active },
              { key: 'draft', label: 'Draft', count: statusCounts.draft },
              { key: 'closed', label: 'Closed', count: statusCounts.closed }
            ] as Array<{ key: TemplateStatusFilter; label: string; count: number }>
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => {
                setStatusFilter(chip.key);
              }}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
                statusFilter === chip.key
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
          <div className="mt-5 space-y-4 rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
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
                  <option value="">
                    {ownerPath === 'hr'
                      ? 'All visible performance reviews'
                      : `All ${ownerLabel}-owned performance reviews`}
                  </option>
                  {performanceReviews.map((performanceReview) => (
                    <option key={performanceReview.id} value={performanceReview.id}>
                      {performanceReview.name}
                      {ownerPath === 'hr'
                        ? ` (${performanceReview.ownedBy === 'hr' ? 'HR' : 'Manager'})`
                        : ''}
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
          </div>
        ) : null}

        {templateListError ? <p className="feedback-error mt-4">{templateListError}</p> : null}
        {pending ? (
          <p className="mt-4 text-sm text-[color:var(--text-muted)]">Working...</p>
        ) : null}

        <div className="mt-6 space-y-3">
          {visibleTemplates.length ? (
            visibleTemplates.map((template) => {
              const isOwner = isTemplateOwnerForCurrentView(template);
              const actions = buildTemplateActions(template);
              const primaryAction = actions.at(0);
              const secondaryActions = actions.slice(1);

              return (
                <article
                  key={template.id}
                  className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{template.templateName}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          {template.performanceReviewName}
                        </span>
                        <span className="status-pill-neutral">
                          {template.isSeriesHead ? 'Series head' : 'Series continuation'}
                        </span>
                        <span
                          className={
                            template.performanceReviewOwnedBy === 'hr'
                              ? 'status-pill-success'
                              : 'status-pill-warning'
                          }
                        >
                          {template.performanceReviewOwnedBy === 'hr' ? 'HR owned' : 'Manager owned'}
                        </span>
                      </div>
                    </div>
                    <span className={getTemplateStatusClassName(template.status)}>
                      {getTemplateStatusLabel(template.status)}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[color:var(--text-muted)]">
                    <span>{template.cycleName}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{getCadenceLabel(template.cadence)}</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>
                      {template.periodStart} &rarr; {template.periodEnd}
                    </span>
                    {template.assignmentCount > 0 ? (
                      <>
                        <span aria-hidden="true">&middot;</span>
                        <span>{String(template.assignmentCount)} assigned</span>
                      </>
                    ) : null}
                  </div>

                  {template.description?.trim() ? (
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      {template.description.trim()}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {primaryAction ? (
                      <button
                        type="button"
                        onClick={primaryAction.onClick}
                        className="btn-primary !px-4 !py-2"
                        disabled={activeTemplateAction !== null}
                      >
                        {primaryAction.label}
                      </button>
                    ) : null}
                    <MoreMenu items={secondaryActions} disabled={activeTemplateAction !== null} />
                    {!actions.length && !isOwner ? (
                      <span className="text-xs text-[color:var(--text-soft)]">
                        View access only
                      </span>
                    ) : null}
                  </div>
                </article>
              );
            })
          ) : (
            <p className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
              No templates match the current filters.
            </p>
          )}
        </div>
      </SectionCard>

      {templateActionMessage ? (
        <p className="text-sm text-[color:var(--text-muted)]">{templateActionMessage}</p>
      ) : null}

      {templateConfirmationContent ? (
        <ConfirmModal
          open={Boolean(pendingTemplateConfirmation)}
          title={templateConfirmationContent.title}
          message={templateConfirmationContent.message}
          confirmLabel={
            activeTemplateAction !== null
              ? pendingTemplateConfirmation?.action === 'clone-forward'
                ? 'Cloning...'
                : pendingTemplateConfirmation?.action === 'closed'
                  ? 'Closing...'
                  : 'Deleting...'
              : templateConfirmationContent.confirmLabel
          }
          confirmButtonClassName={templateConfirmationContent.confirmButtonClassName}
          pending={activeTemplateAction !== null}
          onConfirm={confirmPendingTemplateAction}
          onCancel={closeTemplateConfirmation}
        />
      ) : null}

      {templateDrawerOpen ? (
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
                  {editingTemplateId ? 'Edit template' : 'Add template'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  {editingTemplateId
                    ? 'Update the reusable Performance Review template metadata here. Prepare, Assign, and employee Performance Review flows stay connected to this template.'
                    : 'Create the HR-owned Performance Review template first. It will start in draft and later feed Prepare, Assign, and employee Performance Review flows.'}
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
                  {creatablePerformanceReviews.map((performanceReview) => (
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
              {templateStatusMessage ? (
                <p className="feedback-success">{templateStatusMessage}</p>
              ) : null}
              {templateRequestError ? <p className="feedback-error">{templateRequestError}</p> : null}
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={saveTemplate} className="btn-primary">
                  {editingTemplateId ? 'Update template' : 'Save template'}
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
