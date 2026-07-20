'use client';

import { useMemo, useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { ActionFeedbackModal } from '@/components/ui/action-feedback-modal';

type SalaryComponent = {
  id: string;
  name: string;
  code: string;
  componentType: 'earning' | 'deduction';
  calculationMode: 'fixed' | 'formula' | 'input_based';
};

type SalaryStructureComponent = {
  id: string;
  amountOrPercent: number;
  valueMode: 'amount' | 'percent';
  sortOrder: number;
  salaryComponent: SalaryComponent;
};

type SalaryStructure = {
  id: string;
  name: string;
  description: string | null;
  prorationMethod: 'calendar_days' | 'working_days' | 'fixed_30_days';
  isActive: boolean;
  components: SalaryStructureComponent[];
};

type StructureLineForm = {
  salaryComponentId: string;
  amountOrPercent: string;
  valueMode: 'amount' | 'percent';
  selected: boolean;
  sortOrder: string;
};

type StructureStatusFilter = 'all' | 'active' | 'inactive';
type StructureComponentCoverageFilter = 'all' | 'empty' | 'light' | 'medium' | 'heavy';

type StructureFilters = {
  search: string;
  status: StructureStatusFilter;
  coverage: StructureComponentCoverageFilter;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    headers,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: { message?: unknown } }).error?.message === 'string'
        ? (data as { error: { message: string } }).error.message
        : 'Request failed';
    throw new Error(message);
  }

  return data as T;
};

const DEFAULT_STRUCTURE_FILTERS: StructureFilters = {
  search: '',
  status: 'all',
  coverage: 'all'
};

const toSortOrderLabel = (sortOrder: number) => String(sortOrder + 1);

const formatProrationMethodLabel = (method: SalaryStructure['prorationMethod']) => {
  if (method === 'calendar_days') {
    return 'Calendar days';
  }

  if (method === 'fixed_30_days') {
    return 'Fixed 30 days';
  }

  return 'Working days';
};

export function PayrollStructuresManager({
  initialStructures,
  initialComponents
}: {
  initialStructures?: SalaryStructure[] | null;
  initialComponents?: SalaryComponent[] | null;
}) {
  const [salaryStructures, setSalaryStructures] = useState<SalaryStructure[]>(initialStructures ?? []);
  const [salaryComponents, setSalaryComponents] = useState<SalaryComponent[]>(initialComponents ?? []);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [prorationMethod, setProrationMethod] = useState<SalaryStructure['prorationMethod']>('working_days');
  const [isActive, setIsActive] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filters, setFilters] = useState<StructureFilters>(DEFAULT_STRUCTURE_FILTERS);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [componentForm, setComponentForm] = useState<Record<string, StructureLineForm>>({});
  const [calculatedValueDrafts, setCalculatedValueDrafts] = useState<Record<string, string>>({});
  const [previewSalary, setPreviewSalary] = useState('');
  const [componentSearch, setComponentSearch] = useState('');

  const filteredStructures = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    return salaryStructures.filter((structure) => {
      if (filters.status === 'active' && !structure.isActive) {
        return false;
      }

      if (filters.status === 'inactive' && structure.isActive) {
        return false;
      }

      const componentCount = structure.components.length;

      if (filters.coverage === 'empty' && componentCount !== 0) {
        return false;
      }

      if (filters.coverage === 'light' && (componentCount < 1 || componentCount > 2)) {
        return false;
      }

      if (filters.coverage === 'medium' && (componentCount < 3 || componentCount > 5)) {
        return false;
      }

      if (filters.coverage === 'heavy' && componentCount < 6) {
        return false;
      }

      if (!search) {
        return true;
      }

      const haystack = [structure.name, structure.description ?? '', String(componentCount)]
        .join(' ')
        .toLowerCase();

      return haystack.includes(search);
    });
  }, [filters, salaryStructures]);

  const structureKpis = useMemo(() => {
    const totalComponents = salaryStructures.reduce((sum, structure) => sum + structure.components.length, 0);
    const activeCount = salaryStructures.filter((structure) => structure.isActive).length;
    const emptyCount = salaryStructures.filter((structure) => structure.components.length === 0).length;
    const averageComponents = salaryStructures.length > 0 ? totalComponents / salaryStructures.length : 0;

    return {
      total: salaryStructures.length,
      active: activeCount,
      empty: emptyCount,
      mappedComponents: totalComponents,
      averageComponents
    };
  }, [salaryStructures]);

  const hasStructureFilters =
    filters.search.trim().length > 0 || filters.status !== 'all' || filters.coverage !== 'all';

  const resetStructureFilters = () => {
    setFilters(DEFAULT_STRUCTURE_FILTERS);
  };

  const baseComponentForm = useMemo(
    () =>
      salaryComponents.reduce<Record<string, StructureLineForm>>((acc, component, index) => {
        acc[component.id] = {
          salaryComponentId: component.id,
          amountOrPercent: '',
          valueMode: 'amount',
          selected: false,
          sortOrder: String(index + 1)
        };
        return acc;
      }, {}),
    [salaryComponents]
  );

  const resetForm = () => {
    setName('');
    setDescription('');
    setProrationMethod('working_days');
    setIsActive(true);
    setEditingId(null);
    setDrawerOpen(false);
    setComponentForm(baseComponentForm);
    setCalculatedValueDrafts({});
    setPreviewSalary('');
    setComponentSearch('');
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setEditingId(null);
    setName('');
    setDescription('');
    setProrationMethod('working_days');
    setIsActive(true);
    setComponentForm(baseComponentForm);
    setCalculatedValueDrafts({});
    setPreviewSalary('');
    setComponentSearch('');
    setDrawerOpen(true);
  };

  const openEditDrawer = (structure: SalaryStructure) => {
    setStatusMessage(null);
    setError(null);
    setEditingId(structure.id);
    setName(structure.name);
    setDescription(structure.description ?? '');
    setProrationMethod(structure.prorationMethod);
    setIsActive(structure.isActive);
    const nextForm = { ...baseComponentForm };
    structure.components.forEach((component) => {
      nextForm[component.salaryComponent.id] = {
        salaryComponentId: component.salaryComponent.id,
        amountOrPercent: String(component.amountOrPercent),
        valueMode: component.valueMode,
        selected: true,
        sortOrder: toSortOrderLabel(component.sortOrder)
      };
    });
    setComponentForm(nextForm);
    setCalculatedValueDrafts({});
    setPreviewSalary('');
    setComponentSearch('');
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    resetForm();
  };

  const previewSalaryAmount = Number(previewSalary || 0);

  const getPreviewAmount = (row: StructureLineForm) => {
    const configuredValue = Number(row.amountOrPercent || 0);

    if (row.valueMode === 'amount') {
      return configuredValue;
    }

    return previewSalaryAmount > 0 ? previewSalaryAmount * (configuredValue / 100) : 0;
  };

  const getSignedPreviewAmount = (component: SalaryComponent, row: StructureLineForm) => {
    const previewAmount = getPreviewAmount(row);
    return component.componentType === 'deduction' ? -previewAmount : previewAmount;
  };

  const updateCalculatedValue = (componentId: string, nextValue: string) => {
    const row = usableComponentForm[componentId];

    setCalculatedValueDrafts((current) => ({
      ...current,
      [componentId]: nextValue
    }));

    if (row.valueMode === 'amount') {
      setComponentForm((current) => ({
        ...usableComponentForm,
        ...current,
        [componentId]: {
          ...row,
          amountOrPercent: nextValue
        }
      }));
      return;
    }

    const amount = Number(nextValue || 0);
    const nextPercent =
      previewSalaryAmount > 0 ? String(Number(((amount / previewSalaryAmount) * 100).toFixed(2))) : '0';

    setComponentForm((current) => ({
      ...usableComponentForm,
      ...current,
      [componentId]: {
        ...row,
        amountOrPercent: nextPercent
      }
    }));
  };

  const commitCalculatedValue = (componentId: string) => {
    const row = usableComponentForm[componentId];

    setCalculatedValueDrafts((current) => {
      if (!row.selected) {
        return Object.fromEntries(
          Object.entries(current).filter(([key]) => key !== componentId)
        ) as Record<string, string>;
      }

      return {
        ...current,
        [componentId]: getPreviewAmount(row).toFixed(2)
      };
    });
  };

  const load = () => {
    startTransition(async () => {
      try {
        const [structureResponse, componentResponse] = await Promise.all([
          requestJson<{ salaryStructures: SalaryStructure[] }>('/api/tenant/payroll/salary-structures'),
          requestJson<{ salaryComponents: SalaryComponent[] }>('/api/tenant/payroll/salary-components')
        ]);
        setSalaryStructures(structureResponse.salaryStructures);
        setSalaryComponents(componentResponse.salaryComponents);
        setCalculatedValueDrafts({});
        setComponentForm((current) =>
          Object.keys(current).length === 0 ? baseComponentForm : current
        );
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load salary structures');
      }
    });
  };

  const save = () => {
    setStatusMessage(null);
    setError(null);

    const components = Object.values(componentForm)
      .filter((component) => component.selected)
      .sort((left, right) => {
        const leftOrder = Number(left.sortOrder || 0);
        const rightOrder = Number(right.sortOrder || 0);

        if (leftOrder !== rightOrder) {
          return leftOrder - rightOrder;
        }

        return left.salaryComponentId.localeCompare(right.salaryComponentId);
      })
      .map((component, index) => ({
        salaryComponentId: component.salaryComponentId,
        amountOrPercent: Number(component.amountOrPercent || 0),
        valueMode: component.valueMode,
        sortOrder: index
      }));

    startTransition(async () => {
      try {
        if (editingId) {
          await requestJson(`/api/tenant/payroll/salary-structures/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name,
              description: description || null,
              prorationMethod,
              isActive,
              components
            })
          });
          setStatusMessage('Salary structure updated.');
        } else {
          await requestJson('/api/tenant/payroll/salary-structures', {
            method: 'POST',
            body: JSON.stringify({
              name,
              description: description || null,
              isActive,
              components
            })
          });
          setStatusMessage('Salary structure created.');
        }

        closeDrawer();
        load();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save salary structure');
      }
    });
  };

  const remove = (structure: SalaryStructure) => {
    const confirmed = window.confirm(
      `Delete salary structure "${structure.name}"? This action cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/salary-structures/${structure.id}`, {
          method: 'DELETE'
        });
        setStatusMessage('Salary structure deleted.');
        if (editingId === structure.id) {
          closeDrawer();
        }
        setSalaryStructures((current) => current.filter((entry) => entry.id !== structure.id));
      } catch (deleteError) {
        setError(
          deleteError instanceof Error ? deleteError.message : 'Unable to delete salary structure'
        );
      }
    });
  };

  const usableComponentForm =
    Object.keys(componentForm).length === 0 ? baseComponentForm : componentForm;

  const orderedComponentRows = useMemo(
    () =>
      salaryComponents
        .map((component, index) => ({
          component,
          row:
            usableComponentForm[component.id] ?? {
              salaryComponentId: component.id,
              amountOrPercent: '',
              valueMode: 'amount',
              selected: false,
              sortOrder: String(index + 1)
            }
        }))
        .sort((left, right) => {
          const leftOrder = Number(left.row.sortOrder || 0);
          const rightOrder = Number(right.row.sortOrder || 0);

          if (leftOrder !== rightOrder) {
            return leftOrder - rightOrder;
          }

          return left.component.name.localeCompare(right.component.name);
        }),
    [salaryComponents, usableComponentForm]
  );

  const selectedComponentRows = useMemo(
    () => orderedComponentRows.filter(({ row }) => row.selected),
    [orderedComponentRows]
  );

  const availableComponentRows = useMemo(() => {
    const search = componentSearch.trim().toLowerCase();

    return orderedComponentRows.filter(({ component, row }) => {
      if (row.selected) {
        return false;
      }

      if (!search) {
        return true;
      }

      const haystack = [component.name, component.code, component.componentType, component.calculationMode]
        .join(' ')
        .toLowerCase();

      return haystack.includes(search);
    });
  }, [componentSearch, orderedComponentRows]);

  const moveComponentOrder = (componentId: string, direction: -1 | 1) => {
    const selectedRows = orderedComponentRows.filter(({ row }) => row.selected);
    const currentIndex = selectedRows.findIndex(({ component }) => component.id === componentId);

    if (currentIndex < 0) {
      return;
    }

    const nextIndex = currentIndex + direction;
    if (nextIndex < 0 || nextIndex >= selectedRows.length) {
      return;
    }

    const currentRow = selectedRows[currentIndex];
    const targetRow = selectedRows[nextIndex];

    setComponentForm((current) => ({
      ...current,
      [currentRow.component.id]: {
        ...currentRow.row,
        sortOrder: targetRow.row.sortOrder
      },
      [targetRow.component.id]: {
        ...targetRow.row,
        sortOrder: currentRow.row.sortOrder
      }
    }));
  };

  const addComponent = (componentId: string) => {
    setComponentForm((current) => {
      const next = Object.keys(current).length === 0 ? baseComponentForm : current;
      const row = next[componentId] ?? baseComponentForm[componentId];

      if (row.selected) {
        return next;
      }

      const selectedCount = Object.values(next).filter((component) => component.selected).length;

      return {
        ...next,
        [componentId]: {
          ...row,
          selected: true,
          sortOrder: String(selectedCount + 1)
        }
      };
    });
  };

  const removeComponent = (componentId: string) => {
    setComponentForm((current) => {
      const next = Object.keys(current).length === 0 ? baseComponentForm : current;
      const row = next[componentId] ?? baseComponentForm[componentId];

      if (!row.selected) {
        return next;
      }

      return {
        ...next,
        [componentId]: {
          ...row,
          selected: false
        }
      };
    });
  };

  const selectedPreviewTotal = Number(
    selectedComponentRows
      .reduce((total, { component, row }) => total + getSignedPreviewAmount(component, row), 0)
      .toFixed(2)
  );
  const previewDifference =
    previewSalaryAmount > 0 ? Number((previewSalaryAmount - selectedPreviewTotal).toFixed(2)) : null;

  return (
    <>
    <SectionCard
      title="Salary Structure Master"
      description="Map reusable salary components into structures with amount or percentage values."
    >
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="section-label">Structure library</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Reusable payroll structures
            </h3>
            <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
              Keep the structure list visible and edit each structure from a side drawer for a consistent system
              feel.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="status-pill-brand">{structureKpis.total} structures</span>
            <span className="status-pill-neutral">{structureKpis.active} active</span>
            <span className="status-pill-neutral">{filteredStructures.length} shown</span>
            <button type="button" className="btn-primary !rounded-full !px-4 !py-2" onClick={openCreateDrawer}>
              Add structure
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="section-label">Filters and KPI</p>
            <h4 className="mt-2 text-lg font-semibold text-slate-900">Monitor structure coverage and complexity</h4>
            <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
              Filter by status and component density to quickly spot empty or high-complexity salary structures.
            </p>
          </div>
          {hasStructureFilters ? (
            <button type="button" className="btn-secondary !rounded-full !px-4 !py-2" onClick={resetStructureFilters}>
              Clear filters
            </button>
          ) : null}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Search
            <input
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              className="control-input"
              placeholder="Search structure name or description"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Status
            <select
              value={filters.status}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  status: event.target.value as StructureStatusFilter
                }));
              }}
              className="control-input"
            >
              <option value="all">All</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Coverage
            <select
              value={filters.coverage}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  coverage: event.target.value as StructureComponentCoverageFilter
                }));
              }}
              className="control-input"
            >
              <option value="all">All structures</option>
              <option value="empty">Empty structures</option>
              <option value="light">Light mapping 1-2 components</option>
              <option value="medium">Medium mapping 3-5 components</option>
              <option value="heavy">Heavy mapping 6+ components</option>
            </select>
          </label>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Total structures</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{structureKpis.total}</p>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Active structures</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{structureKpis.active}</p>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Empty structures</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{structureKpis.empty}</p>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Avg. components</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {structureKpis.averageComponents.toFixed(1)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {filteredStructures.length === 0 ? (
          <div className="rounded-[1.75rem] border border-dashed border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
            {salaryStructures.length === 0
              ? 'No salary structures yet. Use Add structure to create the first one.'
              : 'No salary structures match the current filters.'}
          </div>
        ) : null}

        {filteredStructures.map((structure) => (
          <div key={structure.id} className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">{structure.name}</p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  {structure.description || 'No description provided'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className={structure.isActive ? 'status-pill-success' : 'status-pill-neutral'}>
                  {structure.isActive ? 'Active' : 'Inactive'}
                </span>
                <span className="status-pill-neutral">{formatProrationMethodLabel(structure.prorationMethod)}</span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    openEditDrawer(structure);
                  }}
                >
                  {pending ? 'Processing...' : 'Edit'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    remove(structure);
                  }}
                >
                  {pending ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
            <div className="mt-3 text-sm text-[color:var(--text-muted)]">
              {structure.components.length === 0 ? (
                <p>No components mapped yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {structure.components
                    .slice()
                    .sort((left, right) => left.sortOrder - right.sortOrder)
                    .map((component) => (
                    <span key={component.id} className="status-pill-brand">
                      {toSortOrderLabel(component.sortOrder)}. {component.salaryComponent.name}:{' '}
                      {component.amountOrPercent} {component.valueMode}
                    </span>
                    ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close salary structure drawer"
            className="app-drawer-backdrop"
            onClick={closeDrawer}
          />
          <aside
            className="app-drawer-panel xl:max-w-5xl"
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? 'Edit salary structure' : 'Create salary structure'}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Salary structure</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {editingId ? 'Edit salary structure' : 'Create salary structure'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Edit the structure metadata and add mapped components from a searchable library.
                </p>
              </div>
              <button type="button" onClick={closeDrawer} className="btn-secondary !rounded-full !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 rounded-[1.5rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Structure name
                  <input
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Description
                  <input
                    value={description}
                    onChange={(event) => {
                      setDescription(event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Proration method
                  <select
                    value={prorationMethod}
                    onChange={(event) => {
                      setProrationMethod(event.target.value as SalaryStructure['prorationMethod']);
                    }}
                    className="control-input"
                  >
                    <option value="working_days">Working days</option>
                    <option value="calendar_days">Calendar days</option>
                    <option value="fixed_30_days">Fixed 30 days</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Preview salary
                  <input
                    value={previewSalary}
                    onChange={(event) => {
                      setPreviewSalary(event.target.value);
                    }}
                    className="control-input"
                    inputMode="decimal"
                    placeholder="e.g. 10000.00"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(event) => {
                      setIsActive(event.target.checked);
                    }}
                  />
                  Active
                </label>
              </div>

              <div className="mt-5 space-y-3">
                {selectedComponentRows.map(({ component, row }, index) => (
                  <div
                    key={component.id}
                    className="grid min-w-0 gap-3 rounded-2xl border border-[color:var(--border)] bg-white p-3 md:grid-cols-[minmax(0,1fr)_8.5rem_10rem_10rem_minmax(0,12rem)]"
                  >
                    <div className="flex min-w-0 items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900">{component.name}</span>
                        <span className="ml-2 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          {component.code}
                        </span>
                        <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                          {component.componentType} / {component.calculationMode}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-secondary !rounded-full !px-3 !py-1 text-xs"
                        disabled={pending}
                        onClick={() => {
                          removeComponent(component.id);
                        }}
                      >
                        {pending ? 'Removing...' : 'Remove'}
                      </button>
                    </div>
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Move ${component.name} up`}
                        disabled={index === 0 || pending}
                        onClick={() => {
                          moveComponentOrder(component.id, -1);
                        }}
                      >
                        ^
                      </button>
                      <button
                        type="button"
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--border)] bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Move ${component.name} down`}
                        disabled={index === selectedComponentRows.length - 1 || pending}
                        onClick={() => {
                          moveComponentOrder(component.id, 1);
                        }}
                      >
                        v
                      </button>
                      <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600">
                        {row.selected ? toSortOrderLabel(Number(row.sortOrder || index + 1) - 1) : '-'}
                      </span>
                    </div>
                    <input
                      value={row.amountOrPercent}
                      onChange={(event) => {
                        setComponentForm((current) => ({
                          ...usableComponentForm,
                          ...current,
                          [component.id]: {
                            ...row,
                            amountOrPercent: event.target.value
                          }
                        }));
                      }}
                      className="control-input"
                      placeholder="0.00"
                    />
                    <select
                      value={row.valueMode}
                      onChange={(event) => {
                        setComponentForm((current) => ({
                          ...usableComponentForm,
                          ...current,
                          [component.id]: {
                            ...row,
                            valueMode: event.target.value as 'amount' | 'percent'
                          }
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="amount">Amount</option>
                      <option value="percent">Percent</option>
                    </select>
                    <label className="grid min-w-0 gap-2 text-sm text-[color:var(--text-muted)]">
                      Calculated value
                      <input
                        value={
                          row.selected
                            ? (calculatedValueDrafts[component.id] ?? getPreviewAmount(row).toFixed(2))
                            : ''
                        }
                        onChange={(event) => {
                          updateCalculatedValue(component.id, event.target.value);
                        }}
                        onBlur={() => {
                          commitCalculatedValue(component.id);
                        }}
                        className="control-input"
                        inputMode="decimal"
                        placeholder={row.selected ? '0.00' : 'Select component'}
                        disabled={!row.selected}
                      />
                      {row.selected && row.valueMode === 'percent' && previewSalaryAmount <= 0 ? (
                        <span className="text-xs text-[color:var(--text-soft)]">
                          Enter preview salary to reverse-calculate percentages.
                        </span>
                      ) : null}
                    </label>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-2xl border border-[color:var(--border)] bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="section-label">Component library</p>
                    <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                      Search the library and add components into this structure.
                    </p>
                  </div>
                  <span className="status-pill-neutral">{availableComponentRows.length} available</span>
                </div>

                <input
                  value={componentSearch}
                  onChange={(event) => {
                    setComponentSearch(event.target.value);
                  }}
                  className="control-input mt-4"
                  placeholder="Search by name, code, type, or mode"
                />

                <div className="mt-4 space-y-2">
                  {availableComponentRows.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4 text-sm text-[color:var(--text-muted)]">
                      {salaryComponents.length === 0
                        ? 'No salary components are available yet.'
                        : 'No components match your search.'}
                    </div>
                  ) : (
                    availableComponentRows.map(({ component }) => (
                      <div
                        key={component.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{component.name}</p>
                          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                            {component.code} / {component.componentType} / {component.calculationMode}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn-primary !rounded-full !px-3 !py-1.5 text-xs"
                          disabled={pending}
                          onClick={() => {
                            addComponent(component.id);
                          }}
                        >
                          {pending ? 'Adding...' : 'Add'}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-3 rounded-2xl border border-[color:var(--border)] bg-white p-4 md:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Preview total
                  </p>
                  <p className="text-lg font-semibold text-slate-900">{selectedPreviewTotal.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Difference vs preview salary
                  </p>
                  <p className="text-lg font-semibold text-slate-900">
                    {previewDifference === null ? 'Enter preview salary' : previewDifference.toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-[color:var(--border)] pt-5">
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={save} disabled={pending} className="btn-primary">
                  {pending ? 'Saving...' : editingId ? 'Update structure' : 'Create structure'}
                </button>
                <button type="button" onClick={closeDrawer} className="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}
    </SectionCard>
    <ActionFeedbackModal
      open={Boolean(statusMessage || error)}
      kind={error ? 'error' : 'success'}
      title={error ? 'Payroll structure action failed' : 'Payroll structure action completed'}
      message={error ?? statusMessage ?? ''}
      onClose={() => {
        setStatusMessage(null);
        setError(null);
      }}
    />
    </>
  );
}
