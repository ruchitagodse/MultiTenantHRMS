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
  inputBehavior: 'per_payroll' | 'employee_recurring' | null;
  isTaxable: boolean;
  isProratable: boolean;
  isActive: boolean;
};

type SalaryComponentForm = {
  name: string;
  code: string;
  componentType: 'earning' | 'deduction';
  calculationMode: 'fixed' | 'formula' | 'input_based';
  inputBehavior: 'per_payroll' | 'employee_recurring' | null;
  isTaxable: boolean;
  isProratable: boolean;
  isActive: boolean;
};

type ComponentStatusFilter = 'all' | 'active' | 'inactive';
type ComponentTypeFilter = 'all' | 'earning' | 'deduction';
type ComponentModeFilter = 'all' | 'fixed' | 'formula' | 'input_based';
type ComponentInputBehaviorFilter = 'all' | 'per_payroll' | 'employee_recurring';

type ComponentFilters = {
  search: string;
  status: ComponentStatusFilter;
  componentType: ComponentTypeFilter;
  calculationMode: ComponentModeFilter;
  inputBehavior: ComponentInputBehaviorFilter;
};

const DEFAULT_FORM: SalaryComponentForm = {
  name: '',
  code: '',
  componentType: 'earning',
  calculationMode: 'fixed',
  inputBehavior: null,
  isTaxable: false,
  isProratable: false,
  isActive: true
};

const DEFAULT_FILTERS: ComponentFilters = {
  search: '',
  status: 'all',
  componentType: 'all',
  calculationMode: 'all',
  inputBehavior: 'all'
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

export function PayrollComponentsManager({
  initialData
}: {
  initialData?: SalaryComponent[] | null;
}) {
  const [salaryComponents, setSalaryComponents] = useState<SalaryComponent[]>(initialData ?? []);
  const [form, setForm] = useState<SalaryComponentForm>(DEFAULT_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filters, setFilters] = useState<ComponentFilters>(DEFAULT_FILTERS);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filteredComponents = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    return salaryComponents.filter((component) => {
      if (filters.status === 'active' && !component.isActive) {
        return false;
      }

      if (filters.status === 'inactive' && component.isActive) {
        return false;
      }

      if (filters.componentType !== 'all' && component.componentType !== filters.componentType) {
        return false;
      }

      if (filters.calculationMode !== 'all' && component.calculationMode !== filters.calculationMode) {
        return false;
      }

      if (
        filters.inputBehavior !== 'all' &&
        component.inputBehavior !== filters.inputBehavior
      ) {
        return false;
      }

      if (!search) {
        return true;
      }

      const haystack = [component.name, component.code, component.componentType, component.calculationMode]
        .concat(component.inputBehavior ? [component.inputBehavior] : [])
        .join(' ')
        .toLowerCase();

      return haystack.includes(search);
    });
  }, [filters, salaryComponents]);

  const componentKpis = useMemo(
    () => ({
      total: salaryComponents.length,
      active: salaryComponents.filter((component) => component.isActive).length,
      inputBased: salaryComponents.filter((component) => component.calculationMode === 'input_based').length,
      recurring: salaryComponents.filter(
        (component) =>
          component.calculationMode === 'input_based' && component.inputBehavior === 'employee_recurring'
      ).length,
      taxable: salaryComponents.filter((component) => component.isTaxable).length
    }),
    [salaryComponents]
  );

  const hasComponentFilters =
    filters.search.trim().length > 0 ||
    filters.status !== 'all' ||
    filters.componentType !== 'all' ||
    filters.calculationMode !== 'all' ||
    filters.inputBehavior !== 'all';

  const resetComponentFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const loadSalaryComponents = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ salaryComponents: SalaryComponent[] }>(
          '/api/tenant/payroll/salary-components'
        );
        setSalaryComponents(response.salaryComponents);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load salary components');
      }
    });
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setDrawerOpen(true);
  };

  const openEditDrawer = (component: SalaryComponent) => {
    setStatusMessage(null);
    setError(null);
    setEditingId(component.id);
    setForm({
      name: component.name,
      code: component.code,
      componentType: component.componentType,
      calculationMode: component.calculationMode,
      inputBehavior: component.calculationMode === 'input_based' ? component.inputBehavior : null,
      isTaxable: component.isTaxable,
      isProratable: component.isProratable,
      isActive: component.isActive
    });
    setDrawerOpen(true);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditingId(null);
    setForm(DEFAULT_FORM);
  };

  const save = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          ...form,
          inputBehavior:
            form.calculationMode === 'input_based' ? form.inputBehavior ?? 'per_payroll' : null
        };

        if (editingId) {
          await requestJson(`/api/tenant/payroll/salary-components/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Salary component updated.');
        } else {
          await requestJson('/api/tenant/payroll/salary-components', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Salary component created.');
        }

        closeDrawer();
        loadSalaryComponents();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save salary component');
      }
    });
  };

  const remove = (component: SalaryComponent) => {
    const confirmed = window.confirm(
      `Delete salary component "${component.name}"? This action cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/payroll/salary-components/${component.id}`, {
          method: 'DELETE'
        });
        setStatusMessage('Salary component deleted.');
        if (editingId === component.id) {
          closeDrawer();
        }
        setSalaryComponents((current) => current.filter((entry) => entry.id !== component.id));
      } catch (deleteError) {
        setError(
          deleteError instanceof Error ? deleteError.message : 'Unable to delete salary component'
        );
      }
    });
  };

  return (
    <>
    <SectionCard
      title="Salary Component Master"
      description="Configure reusable earning and deduction components for payroll structures."
    >
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="space-y-4">
        <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white/90 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="section-label">Component library</p>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                Reusable payroll building blocks
              </h3>
              <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                Keep the master list clean and open the system drawer when you need to create or edit a
                component.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="status-pill-brand">{componentKpis.total} components</span>
              <span className="status-pill-neutral">{componentKpis.active} active</span>
              <span className="status-pill-neutral">{filteredComponents.length} shown</span>
              <button type="button" className="btn-primary !rounded-full !px-4 !py-2" onClick={openCreateDrawer}>
                Add component
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="section-label">Filters and KPI</p>
              <h4 className="mt-2 text-lg font-semibold text-slate-900">See the component mix at a glance</h4>
              <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                Use filters to narrow the master list by status, type, and input behavior.
              </p>
            </div>
            {hasComponentFilters ? (
              <button type="button" className="btn-secondary !rounded-full !px-4 !py-2" onClick={resetComponentFilters}>
                Clear filters
              </button>
            ) : null}
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Search
              <input
                value={filters.search}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, search: event.target.value }));
                }}
                className="control-input"
                placeholder="Search name or code"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Status
              <select
                value={filters.status}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, status: event.target.value as ComponentStatusFilter }));
                }}
                className="control-input"
              >
                <option value="all">All</option>
                <option value="active">Active only</option>
                <option value="inactive">Inactive only</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Type
              <select
                value={filters.componentType}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    componentType: event.target.value as ComponentTypeFilter
                  }));
                }}
                className="control-input"
              >
                <option value="all">All types</option>
                <option value="earning">Earning</option>
                <option value="deduction">Deduction</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Calculation mode
              <select
                value={filters.calculationMode}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    calculationMode: event.target.value as ComponentModeFilter
                  }));
                }}
                className="control-input"
              >
                <option value="all">All modes</option>
                <option value="fixed">Fixed</option>
                <option value="formula">Formula</option>
                <option value="input_based">Input based</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Input subtype
              <select
                value={filters.inputBehavior}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    inputBehavior: event.target.value as ComponentInputBehaviorFilter
                  }));
                }}
                className="control-input"
              >
                <option value="all">All subtypes</option>
                <option value="per_payroll">Per payroll</option>
                <option value="employee_recurring">Employee recurring</option>
              </select>
            </label>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Total components</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{componentKpis.total}</p>
            </div>
            <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Active components</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{componentKpis.active}</p>
            </div>
            <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Input-based</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{componentKpis.inputBased}</p>
            </div>
            <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Recurring subtype</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{componentKpis.recurring}</p>
            </div>
            <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Taxable</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{componentKpis.taxable}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {filteredComponents.length === 0 ? (
            <div className="rounded-[1.75rem] border border-dashed border-[color:var(--border)] bg-white p-6 text-sm text-[color:var(--text-muted)]">
              {salaryComponents.length === 0
                ? 'No salary components yet. Use the add button to create the first one.'
                : 'No salary components match the current filters.'}
            </div>
          ) : null}

          {filteredComponents.map((component) => {
          const modeLabel =
            component.calculationMode === 'input_based' && component.inputBehavior
              ? `${component.calculationMode} - ${component.inputBehavior}`
              : component.calculationMode;

            const isSelected = editingId === component.id && drawerOpen;

            return (
              <div
                key={component.id}
                className={`group rounded-[1.75rem] border bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                  isSelected ? 'border-[color:var(--accent-strong)] ring-1 ring-[color:var(--accent-strong)]/20' : 'border-[color:var(--border)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-semibold text-slate-900">{component.name}</p>
                      <span className={component.isActive ? 'status-pill-success' : 'status-pill-neutral'}>
                        {component.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">{component.code}</span>
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">
                        {component.componentType}
                      </span>
                      <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">{modeLabel}</span>
                      <span
                        className={
                          component.isProratable
                            ? 'rounded-full bg-emerald-50 px-3 py-1 text-emerald-700'
                            : 'rounded-full bg-slate-100 px-3 py-1 text-slate-600'
                        }
                      >
                        {component.isProratable ? 'LOP proratable' : 'Not proratable'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={pending}
                      onClick={() => {
                        openEditDrawer(component);
                      }}
                    >
                      {pending ? 'Processing...' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={pending}
                      onClick={() => {
                        remove(component);
                      }}
                    >
                      {pending ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close salary component drawer"
            className="app-drawer-backdrop"
            onClick={closeDrawer}
          />
          <aside
            className="app-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? 'Edit salary component' : 'Create salary component'}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Salary component</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {editingId ? 'Edit salary component' : 'Create salary component'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Use this drawer to update the component definition without leaving the master list.
                </p>
              </div>
              <button type="button" onClick={closeDrawer} className="btn-secondary !rounded-full !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="rounded-[1.5rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                <div className="grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <span className="font-semibold text-slate-800">Name</span>
                    <input
                      value={form.name}
                      onChange={(event) => {
                        setForm((current) => ({ ...current, name: event.target.value }));
                      }}
                      className="control-input"
                      placeholder="e.g. House Rent Allowance"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <span className="font-semibold text-slate-800">Code</span>
                    <input
                      value={form.code}
                      onChange={(event) => {
                        setForm((current) => ({ ...current, code: event.target.value }));
                      }}
                      className="control-input"
                      placeholder="e.g. HRA"
                    />
                  </label>
                </div>
              </div>

              <div className="rounded-[1.5rem] border border-[color:var(--border)] bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--text-soft)]">
                  Classification
                </p>
                <div className="mt-4 grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <span className="font-semibold text-slate-800">Component type</span>
                    <select
                      value={form.componentType}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          componentType: event.target.value as 'earning' | 'deduction'
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="earning">Earning</option>
                      <option value="deduction">Deduction</option>
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <span className="font-semibold text-slate-800">Calculation mode</span>
                    <select
                      value={form.calculationMode}
                      onChange={(event) => {
                        const nextMode = event.target.value as 'fixed' | 'formula' | 'input_based';
                        setForm((current) => ({
                          ...current,
                          calculationMode: nextMode,
                          inputBehavior: nextMode === 'input_based' ? current.inputBehavior ?? 'per_payroll' : null
                        }));
                      }}
                      className="control-input"
                    >
                      <option value="fixed">Fixed</option>
                      <option value="formula">Formula</option>
                      <option value="input_based">Input based</option>
                    </select>
                  </label>
                  {form.calculationMode === 'input_based' ? (
                    <div className="rounded-[1.25rem] border border-sky-100 bg-sky-50/70 p-4">
                      <label className="grid gap-2 text-sm text-slate-700">
                        <span className="font-semibold text-slate-800">Input subtype</span>
                        <select
                          value={form.inputBehavior ?? 'per_payroll'}
                          onChange={(event) => {
                            setForm((current) => ({
                              ...current,
                              inputBehavior: event.target.value as 'per_payroll' | 'employee_recurring'
                            }));
                          }}
                          className="control-input"
                        >
                          <option value="per_payroll">Per payroll</option>
                          <option value="employee_recurring">Employee recurring</option>
                        </select>
                      </label>
                      <p className="mt-3 text-xs leading-6 text-sky-900/70">
                        Per payroll values are entered each month. Employee recurring values are stored with the
                        salary assignment and reused automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-[1.25rem] border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-3 text-xs leading-6 text-[color:var(--text-muted)]">
                      Calculation mode is not input based, so no subtype is needed.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[1.5rem] border border-[color:var(--border)] bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--text-soft)]">
                  Controls
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-3 rounded-[1.25rem] border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.isTaxable}
                      onChange={(event) => {
                        setForm((current) => ({ ...current, isTaxable: event.target.checked }));
                      }}
                    />
                    Taxable
                  </label>
                  <label className="flex items-center gap-3 rounded-[1.25rem] border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.isProratable}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          isProratable: event.target.checked
                        }));
                      }}
                    />
                    Include in LOP per-day calculation
                  </label>
                  <label className="flex items-center gap-3 rounded-[1.25rem] border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(event) => {
                        setForm((current) => ({ ...current, isActive: event.target.checked }));
                      }}
                    />
                    Active
                  </label>
                </div>
              </div>
            </div>

            <div className="mt-8 border-t border-[color:var(--border)] pt-5">
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={save} disabled={pending} className="btn-primary">
                  {pending ? 'Saving...' : editingId ? 'Update component' : 'Create component'}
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
      title={error ? 'Payroll component action failed' : 'Payroll component action completed'}
      message={error ?? statusMessage ?? ''}
      onClose={() => {
        setStatusMessage(null);
        setError(null);
      }}
    />
    </>
  );
}
