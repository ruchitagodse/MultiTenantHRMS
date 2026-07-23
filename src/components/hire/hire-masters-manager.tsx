'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type HireMasterRegistryItem = {
  key: string;
  label: string;
  uniqueFields: string[];
  fields: string[];
};

type HireMasterRegistry = {
  masters: HireMasterRegistryItem[];
};

type HireMasterValue = Record<string, unknown> & {
  id: string;
  status?: 'active' | 'inactive';
};

type HireMasterValueResponse = {
  master: {
    key: string;
    label: string;
  };
  values: HireMasterValue[];
};

type LoadingAction = 'load' | 'seed' | 'create' | 'deactivate';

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

const buildEmptyPayload = (master: HireMasterRegistryItem) =>
  Object.fromEntries(
    master.fields
      .filter((field) => field !== 'status')
      .map((field) => {
        if (field === 'behaviorFlags') {
          return [field, {}];
        }

        if (field === 'mergeFields') {
          return [field, []];
        }

        if (field === 'noteRequired' || field === 'supportsVersions') {
          return [field, false];
        }

        if (['approxDays', 'tdsRate'].includes(field)) {
          return [field, null];
        }

        if (field === 'gstRate') {
          return [field, 18];
        }

        if (field === 'gstSplitKind') {
          return [field, 'cgst_sgst'];
        }

        if (field === 'reasonKind') {
          return [field, 'rejection'];
        }

        return [field, ''];
      })
  );

const formatPayloadTemplate = (master: HireMasterRegistryItem) =>
  JSON.stringify(buildEmptyPayload(master), null, 2);

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  return String(value as string | number | boolean);
};

const visibleValueEntries = (value: HireMasterValue) =>
  Object.entries(value).filter(
    ([key]) =>
      !['id', 'tenantId', 'createdAt', 'updatedAt', 'systemSeeded'].includes(key)
  );

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

export function HireMastersManager({ registry }: { registry: HireMasterRegistry }) {
  const [selectedKey, setSelectedKey] = useState(registry.masters[0]?.key ?? '');
  const [values, setValues] = useState<HireMasterValue[]>([]);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [reasonKind, setReasonKind] = useState('');
  const [payloadText, setPayloadText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<LoadingAction | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedMaster = useMemo(
    () => registry.masters.find((master) => master.key === selectedKey),
    [registry.masters, selectedKey]
  );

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

    setPayloadText(formatPayloadTemplate(selectedMaster));
    loadValues(true);
  }, [selectedKey, includeInactive, reasonKind]);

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

  const createValue = () => {
    if (!selectedMaster) {
      return;
    }

    setLoadingAction('create');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const payload = JSON.parse(payloadText) as Record<string, unknown>;
        await requestJson<{ value: HireMasterValue }>(
          `/api/v1/hire/masters/${selectedMaster.key}`,
          {
            method: 'POST',
            body: JSON.stringify(payload)
          }
        );
        setStatusMessage(`${selectedMaster.label} value created.`);
        setPayloadText(formatPayloadTemplate(selectedMaster));
        loadValues(false);
      } catch (createError) {
        setError(createError instanceof Error ? createError.message : 'Unable to create value');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const deactivateValue = (valueId: string) => {
    if (!selectedMaster) {
      return;
    }

    setLoadingAction('deactivate');
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ value: HireMasterValue }>(
          `/api/v1/hire/masters/${selectedMaster.key}/${valueId}`,
          { method: 'DELETE' }
        );
        setStatusMessage(`${selectedMaster.label} value deactivated.`);
        loadValues(false);
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to deactivate value');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const activeCount = values.filter((value) => value.status !== 'inactive').length;
  const inactiveCount = values.filter((value) => value.status === 'inactive').length;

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

        <div className="space-y-6">
          <SectionCard
            title={selectedMaster?.label ?? 'Master values'}
            description="Create and deactivate values without changing global HR masters."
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
              </div>
            }
          >
            <div className="table-shell">
              <div className="table-grid-header lg:grid-cols-[minmax(0,1fr)_8rem]">
                <span>Value</span>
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
                    className="table-grid-row lg:grid-cols-[minmax(0,1fr)_8rem]"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {visibleValueEntries(value).map(([key, item]) => (
                          <span
                            key={key}
                            className="rounded-lg border border-[color:var(--border-soft)] bg-white px-3 py-2 text-xs text-slate-700"
                          >
                            <span className="font-semibold">{key}:</span> {formatValue(item)}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      {value.status === 'inactive' ? (
                        <span className="status-pill-neutral">inactive</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            deactivateValue(value.id);
                          }}
                          disabled={pending || Boolean(loadingAction)}
                          className="btn-secondary !px-4 !py-2"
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

          {selectedMaster ? (
            <SectionCard
              title="Create value"
              description={`Required fields: ${selectedMaster.fields.join(', ')}`}
            >
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Payload</FormLabel>
                <textarea
                  value={payloadText}
                  onChange={(event) => {
                    setPayloadText(event.target.value);
                  }}
                  rows={10}
                  className="control-input min-h-[14rem] font-mono text-xs"
                />
              </label>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={createValue}
                  disabled={pending || Boolean(loadingAction)}
                  className="btn-primary inline-flex items-center gap-2"
                >
                  {loadingAction === 'create' ? <InlineSpinner /> : null}
                  {loadingAction === 'create' ? 'Creating...' : 'Create value'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPayloadText(formatPayloadTemplate(selectedMaster));
                  }}
                  disabled={pending || Boolean(loadingAction)}
                  className="btn-secondary"
                >
                  Reset
                </button>
              </div>
            </SectionCard>
          ) : null}
        </div>
      </div>
    </div>
  );
}
