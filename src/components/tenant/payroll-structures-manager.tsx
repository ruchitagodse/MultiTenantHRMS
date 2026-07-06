'use client';

import { useMemo, useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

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
  isActive: boolean;
  components: SalaryStructureComponent[];
};

type StructureLineForm = {
  salaryComponentId: string;
  amountOrPercent: string;
  valueMode: 'amount' | 'percent';
  selected: boolean;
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
  const [isActive, setIsActive] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [componentForm, setComponentForm] = useState<Record<string, StructureLineForm>>({});
  const [calculatedValueDrafts, setCalculatedValueDrafts] = useState<Record<string, string>>({});
  const [previewSalary, setPreviewSalary] = useState('');

  const baseComponentForm = useMemo(
    () =>
      salaryComponents.reduce<Record<string, StructureLineForm>>((acc, component) => {
        acc[component.id] = {
          salaryComponentId: component.id,
          amountOrPercent: '',
          valueMode: 'amount',
          selected: false
        };
        return acc;
      }, {}),
    [salaryComponents]
  );

  const resetForm = () => {
    setName('');
    setDescription('');
    setIsActive(true);
    setEditingId(null);
    setComponentForm(baseComponentForm);
    setCalculatedValueDrafts({});
    setPreviewSalary('');
  };

  const previewSalaryAmount = Number(previewSalary || 0);

  const getPreviewAmount = (row: StructureLineForm) => {
    const configuredValue = Number(row.amountOrPercent || 0);

    if (row.valueMode === 'amount') {
      return configuredValue;
    }

    return previewSalaryAmount > 0 ? previewSalaryAmount * (configuredValue / 100) : 0;
  };

  const updateCalculatedValue = (componentId: string, nextValue: string) => {
    const row = usableComponentForm[componentId];

    if (!row) {
      return;
    }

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

    if (!row) {
      return;
    }

    setCalculatedValueDrafts((current) => {
      const next = { ...current };

      if (!row.selected) {
        delete next[componentId];
        return next;
      }

      next[componentId] = getPreviewAmount(row).toFixed(2);
      return next;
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

        resetForm();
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
          resetForm();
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

  const selectedPreviewTotal = Number(
    Object.values(usableComponentForm)
      .filter((component) => component.selected)
      .reduce((total, component) => total + getPreviewAmount(component), 0)
      .toFixed(2)
  );
  const previewDifference =
    previewSalaryAmount > 0 ? Number((previewSalaryAmount - selectedPreviewTotal).toFixed(2)) : null;

  return (
    <SectionCard
      title="Salary Structure Master"
      description="Map reusable salary components into structures with amount or percentage values."
    >
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Structure name
            <input value={name} onChange={(event) => { setName(event.target.value); }} className="control-input" />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Description
            <input
              value={description}
              onChange={(event) => { setDescription(event.target.value); }}
              className="control-input"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Preview salary
            <input
              value={previewSalary}
              onChange={(event) => { setPreviewSalary(event.target.value); }}
              className="control-input"
              inputMode="decimal"
              placeholder="e.g. 28000"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)] md:col-span-2">
            <input type="checkbox" checked={isActive} onChange={(event) => { setIsActive(event.target.checked); }} />
            Active
          </label>
        </div>

        <div className="mt-4 space-y-3">
          {salaryComponents.map((component) => {
            const row = usableComponentForm[component.id] ?? {
              salaryComponentId: component.id,
              amountOrPercent: '',
              valueMode: 'amount',
              selected: false
            };

            return (
              <div key={component.id} className="grid gap-3 rounded-2xl border border-[color:var(--border)] p-3 md:grid-cols-[1fr_10rem_10rem_12rem]">
                <label className="flex items-center gap-3 text-sm text-[color:var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    onChange={(event) => {
                      setComponentForm((current) => ({
                        ...usableComponentForm,
                        ...current,
                        [component.id]: {
                          ...row,
                          selected: event.target.checked
                        }
                      }));
                    }}
                  />
                  <span>
                    <span className="font-medium text-slate-900">{component.name}</span>
                    <span className="ml-2 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      {component.code}
                    </span>
                  </span>
                </label>
                <input
                  value={row.amountOrPercent}
                  onChange={(event) =>
                    {
                      setComponentForm((current) => ({
                        ...usableComponentForm,
                        ...current,
                        [component.id]: {
                          ...row,
                          amountOrPercent: event.target.value
                        }
                      }));
                    }
                  }
                  className="control-input"
                  placeholder="0.00"
                />
                <select
                  value={row.valueMode}
                  onChange={(event) =>
                    {
                      setComponentForm((current) => ({
                        ...usableComponentForm,
                        ...current,
                        [component.id]: {
                          ...row,
                          valueMode: event.target.value as 'amount' | 'percent'
                        }
                      }));
                    }
                  }
                  className="control-input"
                >
                  <option value="amount">Amount</option>
                  <option value="percent">Percent</option>
                </select>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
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
            );
          })}
        </div>

        <div className="mt-4 grid gap-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4 md:grid-cols-2">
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

        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={save} disabled={pending} className="btn-primary">
            {editingId ? 'Update structure' : 'Create structure'}
          </button>
          {editingId ? (
            <button type="button" onClick={resetForm} className="btn-secondary">
              Cancel edit
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {salaryStructures.map((structure) => (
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
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    setEditingId(structure.id);
                    setName(structure.name);
                    setDescription(structure.description ?? '');
                    setIsActive(structure.isActive);
                    const nextForm = { ...baseComponentForm };
                    structure.components.forEach((component) => {
                      nextForm[component.salaryComponent.id] = {
                        salaryComponentId: component.salaryComponent.id,
                        amountOrPercent: String(component.amountOrPercent),
                        valueMode: component.valueMode,
                        selected: true
                      };
                    });
                    setComponentForm(nextForm);
                    setCalculatedValueDrafts({});
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    remove(structure);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
            <div className="mt-3 text-sm text-[color:var(--text-muted)]">
              {structure.components.length === 0 ? (
                <p>No components mapped yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {structure.components.map((component) => (
                    <span key={component.id} className="status-pill-brand">
                      {component.salaryComponent.name}: {component.amountOrPercent} {component.valueMode}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
