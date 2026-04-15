'use client';

import { useEffect, useState, useTransition } from 'react';
import { InfoCard, SplitPanel } from '@/components/ui/workspace-primitives';

const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+'
] as const;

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

export function CompanyInfoSettings() {
  const [settings, setSettings] = useState<TenantSettingsState | null>(null);
  const [tenant, setTenant] = useState<TenantState | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>([
    ...DEFAULT_TIMEZONE_OPTIONS
  ]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadData = () => {
    setError(null);
    startTransition(async () => {
      try {
        const [sessionResponse, settingsResponse] = await Promise.all([
          requestJson<{ session: SessionState | null; tenant: TenantState | null }>('/api/auth/session'),
          requestJson<{ settings: TenantSettingsState }>('/api/tenant/settings')
        ]);

        setTenant(sessionResponse.tenant);
        setSession(sessionResponse.session);
        setSettings(settingsResponse.settings);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load company settings');
      }
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setTimezoneOptions(getTimezoneOptions());
  }, []);

  const updateField = <K extends keyof TenantSettingsState>(key: K, value: TenantSettingsState[K]) => {
    setSettings((current) => (current ? { ...current, [key]: value } : current));
  };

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
            defaultTimezone: settings.defaultTimezone
          })
        });

        setSettings(response.settings);
        setStatusMessage('Company information saved.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save company info');
      }
    });
  };

  const completeOnboarding = () => {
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
    <SplitPanel
      main={
        <section className="surface-card overflow-hidden">
          <div className="border-b border-[color:var(--border)] px-6 py-5">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="status-pill-brand">Company profile</span>
              <span className="status-pill-neutral">Branding</span>
              <span className="status-pill-neutral">Onboarding</span>
            </div>
          </div>

          <div className="space-y-8 p-6">
            <section className="space-y-4">
              <div>
                <p className="section-label">Required organization details</p>
                <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  Maintain the company information used across the tenant
                </h3>
              </div>
              <div className="grid gap-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Legal company name <span className="text-[color:var(--danger)]">*</span>
                  <input
                    value={settings?.legalCompanyName ?? ''}
                    onChange={(event) => updateField('legalCompanyName', event.target.value)}
                    className="control-input"
                  />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Industry type <span className="text-[color:var(--danger)]">*</span>
                    <input
                      value={settings?.industryType ?? ''}
                      onChange={(event) => updateField('industryType', event.target.value)}
                      className="control-input"
                      placeholder="IT, Manufacturing, Healthcare..."
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Company size <span className="text-[color:var(--danger)]">*</span>
                    <select
                      value={settings?.companySize ?? ''}
                      onChange={(event) => updateField('companySize', event.target.value)}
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
                  Registered address <span className="text-[color:var(--danger)]">*</span>
                  <textarea
                    value={settings?.registeredAddress ?? ''}
                    onChange={(event) => updateField('registeredAddress', event.target.value)}
                    className="control-textarea"
                  />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Primary contact number <span className="text-[color:var(--danger)]">*</span>
                    <input
                      value={settings?.adminMobileNumber ?? ''}
                      onChange={(event) => updateField('adminMobileNumber', event.target.value)}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Business timezone <span className="text-[color:var(--danger)]">*</span>
                    <select
                      value={settings?.defaultTimezone ?? 'Asia/Calcutta'}
                      onChange={(event) => updateField('defaultTimezone', event.target.value)}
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
              </div>
            </section>

            <section className="surface-muted p-5">
              <div>
                <p className="section-label">Branding and compliance</p>
                <h3 className="mt-2 text-xl font-semibold text-slate-900">
                  Keep editable settings here until the later modules land
                </h3>
              </div>
              <div className="mt-5 grid gap-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Branding name
                  <input
                    value={settings?.brandingName ?? ''}
                    onChange={(event) => updateField('brandingName', event.target.value)}
                    className="control-input"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Logo URL
                  <input
                    value={settings?.logoUrl ?? ''}
                    onChange={(event) => updateField('logoUrl', event.target.value || null)}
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
                        onChange={(event) => updateField('primaryColor', event.target.value)}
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
                        onChange={(event) => updateField('secondaryColor', event.target.value)}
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
                      onChange={(event) => updateField('panNumber', event.target.value || null)}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    GST
                    <input
                      value={settings?.gstNumber ?? ''}
                      onChange={(event) => updateField('gstNumber', event.target.value || null)}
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
                {pending ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={completeOnboarding}
                disabled={pending || !settings}
                className="btn-accent"
              >
                Mark onboarding complete
              </button>
            </div>
            {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
            {error ? <p className="feedback-error">{error}</p> : null}
          </div>
        </section>
      }
      aside={
        <>
          <InfoCard label="Current tenant">
            <p>
              <strong className="text-slate-900">Tenant:</strong> {tenant?.name ?? 'Unknown'}
            </p>
            <p>
              <strong className="text-slate-900">Status:</strong> {tenant?.status ?? 'Unknown'}
            </p>
            <p>
              <strong className="text-slate-900">Workspace:</strong> {tenant?.subdomain ?? 'Unknown'}
            </p>
          </InfoCard>
          <InfoCard label="Operator context">
            <p>
              <strong className="text-slate-900">Session user:</strong>{' '}
              {session?.displayName ?? 'Unknown'}
            </p>
            <p>
              <strong className="text-slate-900">Email:</strong> {session?.email ?? 'Unknown'}
            </p>
            <p>
              <strong className="text-slate-900">Onboarding:</strong>{' '}
              {settings?.onboardingCompleted ? 'Complete' : 'Pending'}
            </p>
          </InfoCard>
          <InfoCard label="Why only this is live now">
            <ul className="space-y-2 pl-4">
              <li>Company Info stays inside the existing `tenant-settings` contract.</li>
              <li>Offices, Job Titles, and Work Schedules are next modules in dependency order.</li>
              <li>Settings navigation is visible now so the long-term workspace is testable.</li>
            </ul>
          </InfoCard>
        </>
      }
    />
  );
}
