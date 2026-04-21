'use client';

import { useEffect, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type Office = {
  id: string;
  tenantId: string;
  name: string;
  country: string;
  timezone: string;
  contactNumber: string | null;
  contactEmail: string | null;
  isHq: boolean;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
};

type OfficeFormState = {
  name: string;
  country: string;
  timezone: string;
  contactNumber: string;
  contactEmail: string;
  isHq: boolean;
};

const DEFAULT_FORM_STATE: OfficeFormState = {
  name: '',
  country: '',
  timezone: 'Asia/Calcutta',
  contactNumber: '',
  contactEmail: '',
  isHq: false
};

const DEFAULT_TIMEZONE_OPTIONS = [
  'Asia/Calcutta',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles'
] as const;

const getTimezoneOptions = () => {
  if (typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl) {
    return Intl.supportedValuesOf('timeZone');
  }

  return [...DEFAULT_TIMEZONE_OPTIONS];
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

export function OfficeManager() {
  const [offices, setOffices] = useState<Office[]>([]);
  const [formState, setFormState] = useState<OfficeFormState>(DEFAULT_FORM_STATE);
  const [timezoneOptions] = useState<string[]>(() => getTimezoneOptions());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingOfficeId, setEditingOfficeId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadOffices = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ offices: Office[] }>('/api/tenant/offices');
        setOffices(response.offices);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load offices');
      }
    });
  };

  useEffect(() => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ offices: Office[] }>('/api/tenant/offices');
        setOffices(response.offices);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load offices');
      }
    });
  }, []);

  const updateForm = <K extends keyof OfficeFormState>(key: K, value: OfficeFormState[K]) => {
    setFormState((current) => ({
      ...current,
      [key]: value
    }));
  };

  const resetForm = () => {
    setEditingOfficeId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingOfficeId(null);
    setFormState(DEFAULT_FORM_STATE);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const startEdit = (office: Office) => {
    setEditingOfficeId(office.id);
    setFormState({
      name: office.name,
      country: office.country,
      timezone: office.timezone,
      contactNumber: office.contactNumber ?? '',
      contactEmail: office.contactEmail ?? '',
      isHq: office.isHq
    });
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const saveOffice = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          name: formState.name,
          country: formState.country,
          timezone: formState.timezone,
          contactNumber: formState.contactNumber || null,
          contactEmail: formState.contactEmail || null,
          isHq: formState.isHq
        };

        if (editingOfficeId) {
          await requestJson<{ office: Office }>(`/api/tenant/offices/${editingOfficeId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Office updated.');
        } else {
          await requestJson<{ office: Office }>('/api/tenant/offices', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Office created.');
        }

        resetForm();
        loadOffices();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save office');
      }
    });
  };

  const archiveItem = (office: Office) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ office: Office }>(`/api/tenant/offices/${office.id}`, {
          method: 'DELETE'
        });
        setStatusMessage(`Office "${office.name}" archived.`);
        if (editingOfficeId === office.id) {
          resetForm();
        }
        loadOffices();
      } catch (archiveError) {
        setError(
          archiveError instanceof Error ? archiveError.message : 'Unable to archive office'
        );
      }
    });
  };

  const activeOffices = offices.filter((office) => office.status === 'active');
  const hqOffice = offices.find((office) => office.isHq && office.status === 'active');

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total offices"
          value={offices.length}
          hint="All configured office records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active"
          value={activeOffices.length}
          hint="Office records currently available for downstream use."
          tone="success"
        />
        <StatCard
          label="HQ"
          value={hqOffice?.name ?? 'Not set'}
          hint="Only one office can hold the HQ marker at a time."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadOffices} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add New
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Office listing">
        <div className="grid gap-4">
          {offices.length === 0 ? (
            <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No offices yet. Add the first office from the drawer to start building location-aware settings.
            </div>
          ) : (
            offices.map((office) => (
              <article key={office.id} className="surface-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-semibold text-slate-900">{office.name}</h3>
                      {office.isHq ? <span className="status-pill-brand">HQ</span> : null}
                      <span
                        className={
                          office.status === 'active'
                            ? 'status-pill-success'
                            : 'status-pill-neutral'
                        }
                      >
                        {office.status}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      {office.country}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(office)}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {office.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => archiveItem(office)}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        Archive
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Timezone
                    </p>
                    <p className="mt-2 text-sm text-slate-900">{office.timezone}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Contact number
                    </p>
                    <p className="mt-2 text-sm text-slate-900">{office.contactNumber ?? 'Not set'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Contact email
                    </p>
                    <p className="mt-2 text-sm text-slate-900">{office.contactEmail ?? 'Not set'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Updated
                    </p>
                    <p className="mt-2 text-sm text-slate-900">
                      {new Date(office.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close office drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Office editor</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingOfficeId ? 'Update office' : 'Add new office'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Keep the first pass focused on location identity, timezone, contact information, and HQ designation.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Office name</FormLabel>
                <input
                  value={formState.name}
                  onChange={(event) => updateForm('name', event.target.value)}
                  className="control-input"
                  placeholder="Jakarta HQ"
                />
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Country</FormLabel>
                  <input
                    value={formState.country}
                    onChange={(event) => updateForm('country', event.target.value)}
                    className="control-input"
                    placeholder="India"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Timezone</FormLabel>
                  <select
                    value={formState.timezone}
                    onChange={(event) => updateForm('timezone', event.target.value)}
                    className="control-input"
                  >
                    {timezoneOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Contact number
                  <input
                    value={formState.contactNumber}
                    onChange={(event) => updateForm('contactNumber', event.target.value)}
                    className="control-input"
                    placeholder="+91 99999 99999"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Contact email
                  <input
                    value={formState.contactEmail}
                    onChange={(event) => updateForm('contactEmail', event.target.value)}
                    className="control-input"
                    placeholder="office@company.com"
                  />
                </label>
              </div>

              <label className="flex items-center gap-3 text-sm font-semibold text-slate-900">
                <input
                  type="checkbox"
                  checked={formState.isHq}
                  onChange={(event) => updateForm('isHq', event.target.checked)}
                  className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                />
                Mark as HQ office
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveOffice}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : editingOfficeId ? 'Update office' : 'Create office'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Cancel
                </button>
              </div>

              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
