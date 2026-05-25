'use client';

import { useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { FormLabel, SectionCard } from '@/components/ui/workspace-primitives';
import {
  DEFAULT_TIMEZONE,
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';

const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+'
] as const;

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

type CompanyInfoSettingsProps = {
  initialSettings?: TenantSettingsState | null;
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

export function CompanyInfoSettings({ initialSettings }: CompanyInfoSettingsProps) {
  const router = useRouter();
  const [settings, setSettings] = useState<TenantSettingsState | null>(initialSettings ?? null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() => getInitialTimezoneOptions());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [pending, startTransition] = useTransition();
  const [logoPending, startLogoTransition] = useTransition();

  const loadData = () => {
    startTransition(async () => {
      setError(null);
      try {
        const settingsResponse = await requestJson<{ settings: TenantSettingsState }>('/api/tenant/settings');
        setSettings({
          ...settingsResponse.settings,
          defaultTimezone: normalizeTimezone(settingsResponse.settings.defaultTimezone) || DEFAULT_TIMEZONE
        });
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load company settings');
      }
    });
  };

  useEffect(() => {
    if (initialSettings) {
      setSettings({
        ...initialSettings,
        defaultTimezone: normalizeTimezone(initialSettings.defaultTimezone) || DEFAULT_TIMEZONE
      });
      return;
    }

    loadData();
  }, [initialSettings]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl(null);
      return;
    }

    const nextPreviewUrl = URL.createObjectURL(logoFile);
    setLogoPreviewUrl(nextPreviewUrl);

    return () => {
      URL.revokeObjectURL(nextPreviewUrl);
    };
  }, [logoFile]);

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

        setSettings({
          ...response.settings,
          defaultTimezone: normalizeTimezone(response.settings.defaultTimezone) || DEFAULT_TIMEZONE
        });
        setStatusMessage('Company information saved.');
        router.refresh();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save company info');
      }
    });
  };

  const uploadLogo = () => {
    if (!logoFile) {
      setError('Select a logo file before uploading.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startLogoTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('file', logoFile);

        const response = await fetch('/api/tenant/settings/logo', {
          method: 'POST',
          body: formData,
          credentials: 'include'
        });
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(data?.error?.message ?? 'Unable to upload logo');
        }

        setSettings((current) =>
          current
            ? { ...current, logoUrl: data?.logo?.logoUrl ?? null }
            : current
        );
        setLogoFile(null);
        setStatusMessage('Logo uploaded.');
        router.refresh();
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload logo');
      }
    });
  };

  const removeLogo = () => {
    setStatusMessage(null);
    setError(null);
    startLogoTransition(async () => {
      try {
        const response = await fetch('/api/tenant/settings/logo', {
          method: 'DELETE',
          credentials: 'include'
        });
        const data = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(data?.error?.message ?? 'Unable to remove logo');
        }

        setSettings((current) =>
          current
            ? { ...current, logoUrl: null }
            : current
        );
        setLogoFile(null);
        setStatusMessage('Logo removed.');
        router.refresh();
      } catch (removeError) {
        setError(removeError instanceof Error ? removeError.message : 'Unable to remove logo');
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
      <SectionCard
        title="Company information"
        actions={
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-strong)] bg-white text-lg font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
            aria-label="Open company info guide"
            title="Help"
          >
            i
          </button>
        }
      >
        <div className="grid gap-4">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            <FormLabel required>Legal company name</FormLabel>
            <input
              value={settings?.legalCompanyName ?? ''}
              onChange={(event) => updateField('legalCompanyName', event.target.value)}
              className="control-input"
            />
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Industry type</FormLabel>
              <input
                value={settings?.industryType ?? ''}
                onChange={(event) => updateField('industryType', event.target.value)}
                className="control-input"
                placeholder="IT, Manufacturing, Healthcare..."
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Company size</FormLabel>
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
            <FormLabel required>Registered address</FormLabel>
            <textarea
              value={settings?.registeredAddress ?? ''}
              onChange={(event) => updateField('registeredAddress', event.target.value)}
              className="control-textarea"
            />
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Primary contact number</FormLabel>
              <input
                value={settings?.adminMobileNumber ?? ''}
                onChange={(event) => updateField('adminMobileNumber', event.target.value)}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Business timezone</FormLabel>
              <select
                value={normalizeTimezone(settings?.defaultTimezone) || DEFAULT_TIMEZONE}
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

          <section className="surface-muted p-5">
            <div>
              <p className="section-label">Branding and compliance</p>
              <h3 className="mt-2 text-xl font-semibold text-slate-900">
                Branding and business details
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
              <div className="grid gap-3 text-sm text-[color:var(--text-muted)]">
                <p className="text-sm font-medium text-slate-900">Company logo</p>
                <div className="surface-card p-4">
                  <div className="flex flex-wrap items-center gap-4">
                    {logoPreviewUrl || settings?.logoUrl ? (
                      <Image
                        src={logoPreviewUrl ?? settings?.logoUrl ?? ''}
                        alt="Company logo"
                        width={64}
                        height={64}
                        unoptimized
                        className="h-16 w-16 rounded-xl border border-[color:var(--border)] bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                        No logo
                      </div>
                    )}
                    <div className="min-w-[15rem] flex-1">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        <span className="text-sm font-medium text-slate-900">Upload logo file</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="control-input"
                          onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)}
                        />
                      </label>
                      <p className="mt-2 text-xs text-[color:var(--text-soft)]">
                        Accepted: PNG, JPEG, WebP, SVG. Max size: 2 MB.
                      </p>
                      {logoFile ? (
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                          Selected: {logoFile.name}
                        </p>
                      ) : null}
                      {logoPreviewUrl ? (
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                          Previewing selected file before upload.
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={uploadLogo}
                      disabled={logoPending || !logoFile}
                      className="btn-secondary"
                    >
                      {logoPending ? 'Uploading...' : 'Upload logo'}
                    </button>
                    <button
                      type="button"
                      onClick={removeLogo}
                      disabled={logoPending || !settings?.logoUrl}
                      className="btn-accent"
                    >
                      {logoPending ? 'Processing...' : 'Remove logo'}
                    </button>
                  </div>
                </div>
              </div>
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
                      value={settings?.secondaryColor ?? '#f97316'}
                      onChange={(event) => updateField('secondaryColor', event.target.value)}
                      className="h-10 w-14 rounded border-0 bg-transparent p-0"
                    />
                    <span className="text-sm text-slate-900">
                      {settings?.secondaryColor ?? '#f97316'}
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
              Onboarding is already complete for this tenant.
            </p>
          ) : null}
          {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
          {error ? <p className="feedback-error">{error}</p> : null}
        </div>
      </SectionCard>

      {showGuide ? (
        <>
          <button
            type="button"
            aria-label="Close company guide"
            className="app-drawer-backdrop"
            onClick={() => setShowGuide(false)}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">User guide</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  Company information guide
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Use this screen to manage company details, branding, and business information used across the tenant.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-6 text-sm leading-7 text-[color:var(--text-muted)]">
              <section>
                <p className="text-sm font-semibold text-slate-900">Required fields</p>
                <ul className="mt-3 space-y-2 pl-4">
                  <li>Legal company name</li>
                  <li>Industry type</li>
                  <li>Company size</li>
                  <li>Registered address</li>
                  <li>Primary contact number</li>
                  <li>Business timezone</li>
                </ul>
              </section>

              <section>
                <p className="text-sm font-semibold text-slate-900">Optional fields</p>
                <ul className="mt-3 space-y-2 pl-4">
                  <li>Branding name</li>
                  <li>Company logo upload</li>
                  <li>Primary and secondary colors</li>
                  <li>PAN and GST</li>
                </ul>
              </section>

              <section>
                <p className="text-sm font-semibold text-slate-900">When to mark onboarding complete</p>
                <p className="mt-3">
                  Use <strong className="text-slate-900">Mark onboarding complete</strong> only after all required company fields are correct. This confirms that the tenant has finished the core company setup.
                </p>
              </section>

              <section>
                <p className="text-sm font-semibold text-slate-900">What belongs here</p>
                <p className="mt-3">
                  Use this page for company-level details such as legal information, branding, contact details, and timezone. Manage offices, job titles, and work schedules in their own settings pages.
                </p>
              </section>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
