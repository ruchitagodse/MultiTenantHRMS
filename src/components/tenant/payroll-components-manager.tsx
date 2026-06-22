'use client';

import { useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

type SalaryComponent = {
  id: string;
  name: string;
  code: string;
  componentType: 'earning' | 'deduction';
  calculationMode: 'fixed' | 'formula' | 'input_based';
  isTaxable: boolean;
  isProratable: boolean;
  isActive: boolean;
};

type SalaryComponentForm = {
  name: string;
  code: string;
  componentType: 'earning' | 'deduction';
  calculationMode: 'fixed' | 'formula' | 'input_based';
  isTaxable: boolean;
  isProratable: boolean;
  isActive: boolean;
};

const DEFAULT_FORM: SalaryComponentForm = {
  name: '',
  code: '',
  componentType: 'earning',
  calculationMode: 'fixed',
  isTaxable: false,
  isProratable: false,
  isActive: true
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
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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

  const save = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        if (editingId) {
          await requestJson(`/api/tenant/payroll/salary-components/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(form)
          });
          setStatusMessage('Salary component updated.');
        } else {
          await requestJson('/api/tenant/payroll/salary-components', {
            method: 'POST',
            body: JSON.stringify(form)
          });
          setStatusMessage('Salary component created.');
        }

        setForm(DEFAULT_FORM);
        setEditingId(null);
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
          setEditingId(null);
          setForm(DEFAULT_FORM);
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
    <SectionCard
      title="Salary Component Master"
      description="Configure reusable earning and deduction components for payroll structures."
    >
      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Name
            <input
              value={form.name}
              onChange={(event) => { setForm((current) => ({ ...current, name: event.target.value })); }}
              className="control-input"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Code
            <input
              value={form.code}
              onChange={(event) => { setForm((current) => ({ ...current, code: event.target.value })); }}
              className="control-input"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Type
            <select
              value={form.componentType}
              onChange={(event) =>
                { setForm((current) => ({ ...current, componentType: event.target.value as 'earning' | 'deduction' })); }
              }
              className="control-input"
            >
              <option value="earning">Earning</option>
              <option value="deduction">Deduction</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Calculation mode
            <select
              value={form.calculationMode}
              onChange={(event) =>
                {
                  setForm((current) => ({
                    ...current,
                    calculationMode: event.target.value as 'fixed' | 'formula' | 'input_based'
                  }));
                }
              }
              className="control-input"
            >
              <option value="fixed">Fixed</option>
              <option value="formula">Formula</option>
              <option value="input_based">Input based</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
            <input
              type="checkbox"
              checked={form.isTaxable}
              onChange={(event) => { setForm((current) => ({ ...current, isTaxable: event.target.checked })); }}
            />
            Taxable
          </label>
          <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
            <input
              type="checkbox"
              checked={form.isProratable}
              onChange={(event) =>
                { setForm((current) => ({ ...current, isProratable: event.target.checked })); }
              }
            />
            Proratable
          </label>
          <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => { setForm((current) => ({ ...current, isActive: event.target.checked })); }}
            />
            Active
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={save} disabled={pending} className="btn-primary">
            {editingId ? 'Update component' : 'Create component'}
          </button>
          {editingId ? (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(DEFAULT_FORM);
              }}
              className="btn-secondary"
            >
              Cancel edit
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {salaryComponents.map((component) => (
          <div key={component.id} className="rounded-[var(--radius-lg)] border border-[color:var(--border)] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">{component.name}</p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  {component.code} | {component.componentType} | {component.calculationMode}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className={component.isActive ? 'status-pill-success' : 'status-pill-neutral'}>
                  {component.isActive ? 'Active' : 'Inactive'}
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    setEditingId(component.id);
                    setForm({
                      name: component.name,
                      code: component.code,
                      componentType: component.componentType,
                      calculationMode: component.calculationMode,
                      isTaxable: component.isTaxable,
                      isProratable: component.isProratable,
                      isActive: component.isActive
                    });
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={pending}
                  onClick={() => {
                    remove(component);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
