'use client';

import { useEffect, useState, useTransition } from 'react';
import { FormLabel, InfoCard, PageHeader, SplitPanel } from '@/components/ui/workspace-primitives';
import {
  DISPLAY_DATE_FORMATS,
  DISPLAY_TIME_FORMATS,
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';
import {
  DEFAULT_TIMEZONE,
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';
import { applyTenantDateTimeFormatState } from '@/components/shared/tenant-date-time-format-state';

const DEFAULT_DATE_FORMAT = 'dd-mm-yyyy';
const DEFAULT_TIME_FORMAT = '12h';
const DATE_PREVIEW_SAMPLE = new Date('2026-06-30T15:45:00.000Z');

const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+'
] as const;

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

const normalizeDateFormat = (value: string | null | undefined) =>
  DISPLAY_DATE_FORMATS.includes(value as (typeof DISPLAY_DATE_FORMATS)[number])
    ? (value as (typeof DISPLAY_DATE_FORMATS)[number])
    : DEFAULT_DATE_FORMAT;

const normalizeTimeFormat = (value: string | null | undefined) =>
  DISPLAY_TIME_FORMATS.includes(value as (typeof DISPLAY_TIME_FORMATS)[number])
    ? (value as (typeof DISPLAY_TIME_FORMATS)[number])
    : DEFAULT_TIME_FORMAT;

type TenantSettingsState = {
  tenantId: string;
  legalCompanyName: string | null;
  industryType: string | null;
  companySize: string | null;
  registeredAddress: string | null;
  adminMobileNumber: string | null;
  brandingName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  panNumber: string | null;
  gstNumber: string | null;
  defaultTimezone: string;
  dateFormat: string;
  timeFormat: string;
  onboardingCompleted: boolean;
};

type TenantState = {
  tenantId: string;
  slug: string;
  subdomain: string;
  name: string;
  status: string;
};

type SessionState = {
  scope: 'tenant';
  role: string;
  email: string;
  displayName: string;
  onboardingState?: string;
  onboardingCompleted?: boolean;
  tenantStatus?: string;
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
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

export function TenantDashboard() {
  const [settings, setSettings] = useState<TenantSettingsState | null>(null);
  const [tenant, setTenant] = useState<TenantState | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadData = () => {
    startTransition(async () => {
      setError(null);
      try {
        const [sessionResponse, settingsResponse] = await Promise.all([
          requestJson<{ session: SessionState | null; tenant: TenantState | null }>('/api/auth/session'),
          requestJson<{ settings: TenantSettingsState }>('/api/tenant/settings')
        ]);

        setTenant(sessionResponse.tenant);
        setSession(sessionResponse.session);
        setSettings({
          ...settingsResponse.settings,
          defaultTimezone: normalizeTimezone(settingsResponse.settings.defaultTimezone) || DEFAULT_TIMEZONE,
          dateFormat: normalizeDateFormat(settingsResponse.settings.dateFormat),
          timeFormat: normalizeTimeFormat(settingsResponse.settings.timeFormat)
        });
        applyTenantDateTimeFormatState(settingsResponse.settings);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load tenant workspace');
      }
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  const updateField = <K extends keyof TenantSettingsState>(key: K, value: TenantSettingsState[K]) => {
    setSettings((current) => (current ? { ...current, [key]: value } : current));
  };

  const previewSettings: DateDisplaySettings = {
    dateFormat: normalizeDateFormat(settings?.dateFormat),
    timeFormat: normalizeTimeFormat(settings?.timeFormat)
  };
  const previewDate = formatDisplayDate(DATE_PREVIEW_SAMPLE, '--', previewSettings);
  const previewDateTime = formatDisplayDateTimeInTimeZone(
    DATE_PREVIEW_SAMPLE,
    normalizeTimezone(settings?.defaultTimezone) || DEFAULT_TIMEZONE,
    '--',
    previewSettings
  );

  const saveSettings = () => {
    if (!settings) {
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<{ settings: TenantSettingsState }>('/api/tenant/settings', {
          method: 'PUT',
          body: JSON.stringify({
            legalCompanyName: settings.legalCompanyName,
            industryType: settings.industryType,
            companySize: settings.companySize,
            registeredAddress: settings.registeredAddress,
            adminMobileNumber: settings.adminMobileNumber,
            brandingName: settings.brandingName,
            logoUrl: settings.logoUrl,
            primaryColor: settings.primaryColor,
            secondaryColor: settings.secondaryColor,
            panNumber: settings.panNumber,
            gstNumber: settings.gstNumber,
            defaultTimezone: settings.defaultTimezone,
            dateFormat: settings.dateFormat,
            timeFormat: settings.timeFormat
          })
        });

        setSettings({
          ...response.settings,
          defaultTimezone: normalizeTimezone(response.settings.defaultTimezone) || DEFAULT_TIMEZONE,
          dateFormat: normalizeDateFormat(response.settings.dateFormat),
          timeFormat: normalizeTimeFormat(response.settings.timeFormat)
        });
        applyTenantDateTimeFormatState(response.settings);
        setStatusMessage('Tenant settings saved.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save settings');
      }
    });
  };

  const completeOnboarding = () => {
    if (settings?.onboardingCompleted) {
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<{ settings: TenantSettingsState }>(
          '/api/tenant/settings/onboarding-complete',
          { method: 'POST' }
        );

        setSettings((current) =>
          current
            ? { ...current, onboardingCompleted: response.settings.onboardingCompleted }
            : response.settings
        );
        setStatusMessage('Onboarding completed and tenant activated.');
        loadData();
      } catch (onboardingError) {
        setError(onboardingError instanceof Error ? onboardingError.message : 'Unable to complete onboarding');
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Organization settings"
        title="Company profile and business defaults"
        subtitle="This page now follows the detail pattern: quieter surfaces, grouped fields, and a supporting side rail instead of competing dark cards."
        actions={
          <button type="button" onClick={loadData} className="btn-secondary">
            Refresh
          </button>
        }
      />

      <SplitPanel
        main={
          <section className="surface-card overflow-hidden">
            <div className="border-b border-[color:var(--border)] px-6 py-5">
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <span className="status-pill-brand">General</span>
                <span className="status-pill-neutral">Branding</span>
                <span className="status-pill-neutral">Compliance</span>
              </div>
            </div>

            <div className="space-y-8 p-6">
              <section className="space-y-4">
                <div>
                  <p className="section-label">Required organization details</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Maintain the business identity used across the tenant
                  </h2>
                </div>
                <div className="grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Legal company name</FormLabel>
                    <input
                      value={settings?.legalCompanyName ?? ''}
                      onChange={(event) => {
                        updateField('legalCompanyName', event.target.value);
                      }}
                      className="control-input"
                    />
                  </label>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Industry type</FormLabel>
                      <input
                        value={settings?.industryType ?? ''}
                        onChange={(event) => {
                          updateField('industryType', event.target.value);
                        }}
                        className="control-input"
                        placeholder="IT, Manufacturing, Healthcare..."
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Company size</FormLabel>
                      <select
                        value={settings?.companySize ?? ''}
                        onChange={(event) => {
                          updateField('companySize', event.target.value);
                        }}
                        className="control-input"
                      >
                        <option value="">Select company size</option>
                        {COMPANY_SIZE_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Registered address</FormLabel>
                    <textarea
                      value={settings?.registeredAddress ?? ''}
                      onChange={(event) => {
                        updateField('registeredAddress', event.target.value);
                      }}
                      className="control-textarea"
                    />
                  </label>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Admin mobile number</FormLabel>
                      <input
                        value={settings?.adminMobileNumber ?? ''}
                        onChange={(event) => {
                          updateField('adminMobileNumber', event.target.value);
                        }}
                        className="control-input"
                      />
                    </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Business timezone</FormLabel>
                    <select
                      value={normalizeTimezone(settings?.defaultTimezone) || DEFAULT_TIMEZONE}
                      onChange={(event) => {
                          updateField('defaultTimezone', event.target.value);
                        }}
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

                  <div className="grid gap-4 md:grid-cols-3">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Date format</FormLabel>
                      <select
                        value={settings?.dateFormat ?? DEFAULT_DATE_FORMAT}
                        onChange={(event) => {
                          updateField('dateFormat', event.target.value);
                        }}
                        className="control-input"
                      >
                        {DISPLAY_DATE_FORMATS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Time format</FormLabel>
                      <select
                        value={settings?.timeFormat ?? DEFAULT_TIME_FORMAT}
                        onChange={(event) => {
                          updateField('timeFormat', event.target.value);
                        }}
                        className="control-input"
                      >
                        {DISPLAY_TIME_FORMATS.map((option) => (
                          <option key={option} value={option}>
                            {option === '12h' ? '12-hour' : '24-hour'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4 text-sm text-[color:var(--text-muted)]">
                      <p className="font-medium text-slate-900">Preview</p>
                      <p className="mt-2 text-slate-700">{previewDate}</p>
                      <p className="text-slate-700">{previewDateTime}</p>
                    </div>
                  </div>
                </div>
              </section>

              <section className="surface-muted p-5">
                <div>
                  <p className="section-label">Optional now, editable later</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    Branding and compliance details
                  </h3>
                </div>
                <div className="mt-5 grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Branding name
                    <input
                      value={settings?.brandingName ?? ''}
                      onChange={(event) => {
                        updateField('brandingName', event.target.value);
                      }}
                      className="control-input"
                    />
                  </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Logo URL
                      <input
                        value={settings?.logoUrl ?? ''}
                        onChange={(event) => {
                          updateField('logoUrl', event.target.value || null);
                        }}
                        className="control-input"
                        placeholder="https://..."
                      />
                  </label>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Primary color
                      <div className="control-input flex items-center gap-3">
                        <input
                          type="color"
                          value={settings?.primaryColor ?? '#0b6e69'}
                          onChange={(event) => {
                            updateField('primaryColor', event.target.value);
                          }}
                          className="h-10 w-14 rounded border-0 bg-transparent p-0"
                        />
                        <span className="text-sm text-slate-900">
                          {settings?.primaryColor ?? '#0b6e69'}
                        </span>
                      </div>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Secondary color
                      <div className="control-input flex items-center gap-3">
                        <input
                          type="color"
                          value={settings?.secondaryColor ?? '#1f1b16'}
                          onChange={(event) => {
                            updateField('secondaryColor', event.target.value);
                          }}
                          className="h-10 w-14 rounded border-0 bg-transparent p-0"
                        />
                        <span className="text-sm text-slate-900">
                          {settings?.secondaryColor ?? '#1f1b16'}
                        </span>
                      </div>
                    </label>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      PAN
                      <input
                        value={settings?.panNumber ?? ''}
                        onChange={(event) => {
                          updateField('panNumber', event.target.value || null);
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      GST
                      <input
                        value={settings?.gstNumber ?? ''}
                        onChange={(event) => {
                          updateField('gstNumber', event.target.value || null);
                        }}
                        className="control-input"
                      />
                    </label>
                  </div>
                </div>
              </section>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveSettings}
                  disabled={pending || !settings}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Save settings'}
                </button>
                <button
                  type="button"
                  onClick={completeOnboarding}
                  disabled={pending || !settings || settings.onboardingCompleted}
                  className="btn-accent"
                >
                  {settings?.onboardingCompleted
                    ? 'Onboarding completed'
                    : 'Mark onboarding complete'}
                </button>
              </div>
              {settings?.onboardingCompleted ? (
                <p className="feedback-success">
                  Onboarding is already completed for this tenant. The tenant stays active unless it is suspended from the platform workspace.
                </p>
              ) : null}
              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </section>
        }
        aside={
          <>
            <InfoCard label="Onboarding context">
              <p>
                <strong className="text-slate-900">Tenant:</strong> {tenant?.name ?? 'Unknown'}
              </p>
              <p>
                <strong className="text-slate-900">Status:</strong> {tenant?.status ?? 'Unknown'}
              </p>
              <p>
                <strong className="text-slate-900">Session user:</strong>{' '}
                {session?.displayName ?? 'Unknown'} ({session?.email ?? 'Unknown'})
              </p>
              <p>
                <strong className="text-slate-900">Onboarding state:</strong>{' '}
                {session?.onboardingState ?? 'Unknown'}
              </p>
            </InfoCard>
            <InfoCard label="Saved output">
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-2xl border border-[color:var(--border)] bg-white p-4 text-xs leading-6 text-slate-900">
                {JSON.stringify(settings, null, 2)}
              </pre>
            </InfoCard>
          </>
        }
      />
    </div>
  );
}
