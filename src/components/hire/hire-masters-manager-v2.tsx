'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type HireMasterField = {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'checkbox' | 'textarea' | 'key_value' | 'csv';
  required?: boolean;
  options?: { label: string; value: string }[];
};

type HireMasterRegistryItem = {
  key: string;
  label: string;
  uniqueFields: string[];
  fields: string[];
  fieldDefinitions: HireMasterField[];
};

type HireMasterRegistry = {
  masters: HireMasterRegistryItem[];
};

type HireMasterValue = Record<string, unknown> & {
  id: string;
  status?: 'active' | 'inactive';
};

type HireMasterValueResponse = {
  master: { key: string; label: string };
  values: HireMasterValue[];
};

type LoadingAction = 'load' | 'seed' | 'save' | 'status';
type FormMode = 'create' | 'edit';
type FormValues = Record<string, string | boolean>;
type StatusTarget = {
  value: HireMasterValue;
  action: 'deactivate' | 'restore';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    cache: init?.cache ?? 'no-store',
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value as string | number | boolean);
};

const valueToKeyValueLines = (value: unknown) => {
  if (!isRecord(value)) {
    return '';
  }

  return Object.entries(value)
    .map(([key, item]) => `${key}=${formatValue(item)}`)
    .join('\n');
};

const valueToCsvLines = (value: unknown) =>
  Array.isArray(value) ? value.map((item) => String(item)).join('\n') : '';

const parseKeyValueLines = (value: string) =>
  Object.fromEntries(
    value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const separatorIndex = line.indexOf('=');
        const key = separatorIndex >= 0 ? line.slice(0, separatorIndex).trim() : line;
        const rawValue = separatorIndex >= 0 ? line.slice(separatorIndex + 1).trim() : 'true';

        if (rawValue === 'true') {
          return [key, true];
        }

        if (rawValue === 'false') {
          return [key, false];
        }

        const numericValue = Number(rawValue);
        return [key, rawValue !== '' && Number.isFinite(numericValue) ? numericValue : rawValue];
      })
  );

const parseCsvLines = (value: string) =>
  value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);

const fieldDefaultValue = (field: HireMasterField): string | boolean => {
  if (field.type === 'checkbox') {
    return field.key === 'supportsVersions';
  }

  if (field.key === 'status') {
    return 'active';
  }

  if (field.key === 'gstRate') {
    return '18';
  }

  if (field.key === 'gstSplitKind') {
    return 'cgst_sgst';
  }

  if (field.key === 'reasonKind') {
    return 'rejection';
  }

  return '';
};

const buildInitialFormValues = (
  master: HireMasterRegistryItem,
  value?: HireMasterValue
): FormValues =>
  Object.fromEntries(
    master.fieldDefinitions.map((field) => {
      const rawValue = value?.[field.key];

      if (rawValue === undefined || rawValue === null) {
        return [field.key, fieldDefaultValue(field)];
      }

      if (field.type === 'checkbox') {
        return [field.key, Boolean(rawValue)];
      }

      if (field.type === 'key_value') {
        return [field.key, valueToKeyValueLines(rawValue)];
      }

      if (field.type === 'csv') {
        return [field.key, valueToCsvLines(rawValue)];
      }

      return [field.key, String(rawValue as string | number | boolean)];
    })
  );

const buildPayload = (master: HireMasterRegistryItem, formValues: FormValues) =>
  Object.fromEntries(
    master.fieldDefinitions.map((field) => {
      const value = formValues[field.key];

      if (field.type === 'checkbox') {
        return [field.key, Boolean(value)];
      }

      if (field.type === 'number') {
        const textValue = String(value ?? '').trim();
        return [field.key, textValue ? Number(textValue) : null];
      }

      if (field.type === 'key_value') {
        return [field.key, parseKeyValueLines(String(value ?? ''))];
      }

      if (field.type === 'csv') {
        return [field.key, parseCsvLines(String(value ?? ''))];
      }

      const textValue = String(value ?? '').trim();
      return [field.key, textValue || null];
    })
  );

const displayFieldsFor = (master: HireMasterRegistryItem) => {
  const fields = master.fieldDefinitions.filter(
    (field) =>
      !['behaviorFlags', 'bodyTemplate', 'mergeFields', 'status', 'roleFamilyId'].includes(field.key)
  );
  return master.key === 'roles'
    ? [{ key: 'roleFamilyName', label: 'Role family', type: 'text' as const }, ...fields]
    : fields;
};

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

function MasterFieldControl({
  field,
  value,
  onChange
}: {
  field: HireMasterField;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
}) {
  if (field.type === 'checkbox') {
    return (
      <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
          className="h-4 w-4 rounded border-[color:var(--border)]"
        />
        {field.label}
      </label>
    );
  }

  if (field.type === 'select') {
    return (
      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
        <FormLabel required={field.required}>{field.label}</FormLabel>
        <select
          value={String(value ?? '')}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="control-input"
        >
          {!field.required ? <option value="">Not set</option> : null}
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (field.type === 'textarea' || field.type === 'key_value' || field.type === 'csv') {
    const placeholder =
      field.type === 'key_value'
        ? 'auto_release_on_reopen=true\nescalate_after_days=7'
        : field.type === 'csv'
          ? 'candidateName\njoiningDate\nclientName'
          : '';

    return (
      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
        <FormLabel required={field.required}>{field.label}</FormLabel>
        <textarea
          value={String(value ?? '')}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          rows={field.type === 'textarea' ? 8 : 4}
          className="control-input min-h-[7rem]"
          placeholder={placeholder}
        />
      </label>
    );
  }

  return (
    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
      <FormLabel required={field.required}>{field.label}</FormLabel>
      <input
        type={field.type === 'number' ? 'number' : 'text'}
        value={String(value ?? '')}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="control-input"
      />
    </label>
  );
}

export function HireMastersManagerV2({ registry }: { registry: HireMasterRegistry }) {
  const [selectedKey, setSelectedKey] = useState(registry.masters[0]?.key ?? '');
  const [values, setValues] = useState<HireMasterValue[]>([]);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [reasonKind, setReasonKind] = useState('');
  const [formMode, setFormMode] = useState<FormMode>('create');
  const [editingValueId, setEditingValueId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formValues, setFormValues] = useState<FormValues>({});
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<LoadingAction | null>(null);
  const [roleFamilies, setRoleFamilies] = useState<Array<{ id: string; code: string; roleFamily: string }>>([]);
  const [pending, startTransition] = useTransition();

  const selectedMaster = useMemo(
    () => registry.masters.find((master) => master.key === selectedKey),
    [registry.masters, selectedKey]
  );

  const resetForm = () => {
    setDrawerOpen(false);
    setFormMode('create');
    setEditingValueId(null);
    setFormValues(selectedMaster ? buildInitialFormValues(selectedMaster) : {});
  };

  const loadValues = (showSpinner = true) => {
    if (!selectedMaster) {
      return;
    }

    if (showSpinner) {
      setLoadingAction('load');
    }
    setError(null);

    startTransition(async () => {
      try {
        const params = new URLSearchParams();
        if (includeInactive) {
          params.set('includeInactive', 'true');
        }
        if (selectedMaster.key === 'reasons' && reasonKind) {
          params.set('reasonKind', reasonKind);
        }

        const response = await requestJson<HireMasterValueResponse>(
          `/api/v1/hire/masters/${selectedMaster.key}${params.size ? `?${params.toString()}` : ''}`
        );
        setValues(response.values);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load master values');
      } finally {
        if (showSpinner) {
          setLoadingAction(null);
        }
      }
    });
  };

  useEffect(() => {
    if (!selectedMaster) {
      return;
    }

    setFormValues(buildInitialFormValues(selectedMaster));
    setDrawerOpen(false);
    setStatusTarget(null);
    loadValues(true);
  }, [selectedKey, includeInactive, reasonKind]);

  useEffect(() => {
    if (selectedMaster?.key !== 'roles') return;
    requestJson<HireMasterValueResponse>('/api/v1/hire/masters/designations')
      .then((response) => setRoleFamilies(response.values.map((value) => ({
        id: String(value.id), code: String(value.code), roleFamily: String(value.roleFamily)
      }))))
      .catch(() => setRoleFamilies([]));
  }, [selectedMaster?.key]);

  const openCreateDrawer = () => {
    if (!selectedMaster) {
      return;
    }

    setFormMode('create');
    setEditingValueId(null);
    setFormValues(buildInitialFormValues(selectedMaster));
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (value: HireMasterValue) => {
    if (!selectedMaster) {
      return;
    }

    setFormMode('edit');
    setEditingValueId(value.id);
    setFormValues(buildInitialFormValues(selectedMaster, value));
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const seedDefaults = () => {
    setLoadingAction('seed');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const response = await requestJson<{ seededCount: number }>('/api/v1/hire/masters/seed', {
          method: 'POST',
          body: JSON.stringify({})
        });
        setStatusMessage(`Seeded ${response.seededCount} default master values.`);
        loadValues(false);
      } catch (seedError) {
        setError(seedError instanceof Error ? seedError.message : 'Unable to seed masters');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const saveValue = () => {
    if (!selectedMaster) {
      return;
    }

    setLoadingAction('save');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const payload = buildPayload(selectedMaster, formValues);
        if (formMode === 'edit' && editingValueId) {
          await requestJson<{ value: HireMasterValue }>(
            `/api/v1/hire/masters/${selectedMaster.key}/${editingValueId}`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload)
            }
          );
          setStatusMessage(`${selectedMaster.label} value updated.`);
        } else {
          await requestJson<{ value: HireMasterValue }>(
            `/api/v1/hire/masters/${selectedMaster.key}`,
            {
              method: 'POST',
              body: JSON.stringify(payload)
            }
          );
          setStatusMessage(`${selectedMaster.label} value created.`);
        }
        resetForm();
        loadValues(false);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save value');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const changeStatus = (target: StatusTarget) => {
    if (!selectedMaster) {
      return;
    }

    setStatusTarget(null);
    setLoadingAction('status');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        if (target.action === 'deactivate') {
          await requestJson<{ value: HireMasterValue }>(
            `/api/v1/hire/masters/${selectedMaster.key}/${target.value.id}`,
            { method: 'DELETE' }
          );
          setStatusMessage(`${selectedMaster.label} value deactivated.`);
        } else {
          await requestJson<{ value: HireMasterValue }>(
            `/api/v1/hire/masters/${selectedMaster.key}/${target.value.id}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ status: 'active' })
            }
          );
          setStatusMessage(`${selectedMaster.label} value restored.`);
        }
        loadValues(false);
      } catch (statusError) {
        setError(statusError instanceof Error ? statusError.message : 'Unable to update value');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const activeCount = values.filter((value) => value.status !== 'inactive').length;
  const inactiveCount = values.filter((value) => value.status === 'inactive').length;
  const displayFields = selectedMaster ? displayFieldsFor(selectedMaster).slice(0, 4) : [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Masters"
          value={registry.masters.length}
          hint="Independent Hire configuration lists registered for this tenant."
          tone="brand"
        />
        <StatCard
          label="Active values"
          value={activeCount}
          hint="Values currently available to downstream Hire workflows."
          tone="success"
        />
        <StatCard
          label="Inactive values"
          value={inactiveCount}
          hint="Retained for history but hidden from normal selection."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="grid gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <SectionCard
          title="Master lists"
          description="Choose the Hire master to manage for this tenant."
          actions={
            <button
              type="button"
              onClick={seedDefaults}
              disabled={pending || Boolean(loadingAction)}
              className="btn-secondary inline-flex items-center gap-2"
            >
              {loadingAction === 'seed' ? <InlineSpinner /> : null}
              {loadingAction === 'seed' ? 'Seeding...' : 'Seed defaults'}
            </button>
          }
        >
          <div className="space-y-2">
            {registry.masters.map((master) => (
              <button
                key={master.key}
                type="button"
                onClick={() => {
                  setSelectedKey(master.key);
                }}
                className={
                  master.key === selectedKey
                    ? 'w-full rounded-lg border border-[color:var(--brand)] bg-[color:var(--brand-soft)] px-4 py-3 text-left text-sm font-semibold text-[color:var(--brand-strong)]'
                    : 'w-full rounded-lg border border-[color:var(--border-soft)] bg-white px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50'
                }
              >
                {master.label}
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title={selectedMaster?.label ?? 'Master values'}
          description="Add, edit, deactivate, and restore Hire-specific master values."
          actions={
            <div className="flex flex-wrap items-center gap-3">
              {selectedMaster?.key === 'reasons' ? (
                <select
                  value={reasonKind}
                  onChange={(event) => {
                    setReasonKind(event.target.value);
                  }}
                  className="control-input"
                >
                  <option value="">All reasons</option>
                  <option value="rejection">Rejection</option>
                  <option value="hold">Hold</option>
                  <option value="offer_decline">Offer decline</option>
                  <option value="offboarding">Offboarding</option>
                </select>
              ) : null}
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(event) => {
                    setIncludeInactive(event.target.checked);
                  }}
                  className="h-4 w-4 rounded border-[color:var(--border)]"
                />
                Include inactive
              </label>
              <button
                type="button"
                onClick={() => {
                  loadValues(true);
                }}
                disabled={pending || Boolean(loadingAction)}
                className="btn-secondary inline-flex items-center gap-2"
              >
                {loadingAction === 'load' ? <InlineSpinner /> : null}
                {loadingAction === 'load' ? 'Refreshing...' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={openCreateDrawer}
                disabled={pending || Boolean(loadingAction) || !selectedMaster}
                className="btn-primary"
              >
                Add value
              </button>
            </div>
          }
        >
          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[minmax(0,1fr)_7rem_12rem]">
              <span>Value</span>
              <span>Status</span>
              <span>Action</span>
            </div>
            {values.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No values found for this master.
              </div>
            ) : (
              values.map((value) => (
                <div
                  key={value.id}
                  className="table-grid-row lg:grid-cols-[minmax(0,1fr)_7rem_12rem]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap gap-2">
                      {displayFields.map((field) => (
                        <span
                          key={field.key}
                          className="rounded-lg border border-[color:var(--border-soft)] bg-white px-3 py-2 text-xs text-slate-700"
                        >
                          <span className="font-semibold">{field.label}:</span>{' '}
                          {formatValue(value[field.key])}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span
                      className={
                        value.status === 'inactive'
                          ? 'status-pill-neutral'
                          : 'status-pill-success'
                      }
                    >
                      {value.status ?? 'active'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        openEditDrawer(value);
                      }}
                      disabled={pending || Boolean(loadingAction)}
                      className="btn-secondary !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {value.status === 'inactive' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusTarget({ value, action: 'restore' });
                        }}
                        disabled={pending || Boolean(loadingAction)}
                        className="btn-secondary !px-4 !py-2"
                      >
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusTarget({ value, action: 'deactivate' });
                        }}
                        disabled={pending || Boolean(loadingAction)}
                        className="btn-accent !px-4 !py-2"
                      >
                        Deactivate
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      </div>

      <ConfirmModal
        open={Boolean(statusTarget)}
        title={statusTarget?.action === 'restore' ? 'Restore value' : 'Deactivate value'}
        message={
          statusTarget
            ? statusTarget.action === 'restore'
              ? 'This value will become available again for Hire workflows.'
              : 'This value will be hidden from normal Hire selections but kept for historical records.'
            : ''
        }
        confirmLabel={
          loadingAction === 'status'
            ? 'Updating...'
            : statusTarget?.action === 'restore'
              ? 'Restore value'
              : 'Deactivate value'
        }
        pending={loadingAction === 'status'}
        confirmButtonClassName={statusTarget?.action === 'restore' ? 'btn-primary' : 'btn-accent'}
        onConfirm={() => {
          if (statusTarget) {
            changeStatus(statusTarget);
          }
        }}
        onCancel={() => {
          setStatusTarget(null);
        }}
      />

      {drawerOpen && selectedMaster ? (
        <>
          <button
            type="button"
            aria-label="Close master drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">{selectedMaster.label}</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {formMode === 'edit' ? 'Edit value' : 'Add value'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Keep this Hire setup list separate from global employee masters.
                </p>
              </div>
              <button
                type="button"
                onClick={resetForm}
                disabled={loadingAction === 'save'}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              {selectedMaster.fieldDefinitions.map((field) => (
                <MasterFieldControl
                  key={field.key}
                  field={selectedMaster.key === 'roles' && field.key === 'roleFamilyId'
                    ? { ...field, label: 'Role family', type: 'select', required: true, options: roleFamilies.map((family) => ({ label: `${family.roleFamily} (${family.code})`, value: family.id })) }
                    : field}
                  value={formValues[field.key] ?? fieldDefaultValue(field)}
                  onChange={(nextValue) => {
                    setFormValues((current) => ({
                      ...current,
                      [field.key]: nextValue
                    }));
                  }}
                />
              ))}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveValue}
                  disabled={loadingAction === 'save'}
                  className="btn-primary inline-flex items-center gap-2"
                >
                  {loadingAction === 'save' ? <InlineSpinner /> : null}
                  {loadingAction === 'save'
                    ? 'Saving...'
                    : formMode === 'edit'
                      ? 'Update value'
                      : 'Create value'}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={loadingAction === 'save'}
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
