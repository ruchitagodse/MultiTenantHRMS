'use client';

import { useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, SectionCard } from '@/components/ui/workspace-primitives';
import { StructuredAddressFields } from '@/components/shared/structured-address-fields';
import { applyTenantDateTimeFormatState } from '@/components/shared/tenant-date-time-format-state';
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
import {
  createEmptyStructuredAddress,
  normalizeStructuredAddress,
  parseLegacyAddressText,
  type StructuredAddressForm
} from '@/shared/structured-address';

const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+'
] as const;

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const DEFAULT_DATE_FORMAT = 'dd-mm-yyyy';
const DEFAULT_TIME_FORMAT = '12h';
const DATE_PREVIEW_SAMPLE = new Date('2026-06-30T15:45:00.000Z');

type TenantSettingsState = {
  tenantId: string;
  legalCompanyName: string | null;
  industryType: string | null;
  companySize: string | null;
  registeredAddress: string | null;
  officeAddress: StructuredAddressForm;
  commuteAddress: StructuredAddressForm;
  commuteAddressSameAsOffice: boolean;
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

type CompanyInfoSettingsProps = {
  initialSettings?: TenantSettingsState | null;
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
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const readErrorMessage = (data: unknown, fallback: string) => {
  if (typeof data !== 'object' || data === null) {
    return fallback;
  }

  const response = data as { error?: { message?: unknown } };
  const message = response.error?.message;

  return typeof message === 'string' ? message : fallback;
};

const normalizeCompanyAddress = (
  officeAddress: StructuredAddressForm | undefined,
  registeredAddress: string | null | undefined
) => {
  const normalizedOfficeAddress = officeAddress
    ? normalizeStructuredAddress({
        streetName: officeAddress.streetName,
        landmark: officeAddress.landmark,
        city: officeAddress.city,
        state: officeAddress.state,
        postalCode: officeAddress.postalCode,
        country: officeAddress.country
      })
    : createEmptyStructuredAddress();

  if (
    normalizedOfficeAddress.streetName ||
    normalizedOfficeAddress.landmark ||
    normalizedOfficeAddress.city ||
    normalizedOfficeAddress.state ||
    normalizedOfficeAddress.postalCode ||
    normalizedOfficeAddress.country
  ) {
    return normalizedOfficeAddress;
  }

  return parseLegacyAddressText(registeredAddress);
};

const normalizeDateFormat = (value: string | null | undefined) =>
  DISPLAY_DATE_FORMATS.includes(value as (typeof DISPLAY_DATE_FORMATS)[number])
    ? (value as (typeof DISPLAY_DATE_FORMATS)[number])
    : DEFAULT_DATE_FORMAT;

const normalizeTimeFormat = (value: string | null | undefined) =>
  DISPLAY_TIME_FORMATS.includes(value as (typeof DISPLAY_TIME_FORMATS)[number])
    ? (value as (typeof DISPLAY_TIME_FORMATS)[number])
    : DEFAULT_TIME_FORMAT;

export function CompanyInfoSettings({ initialSettings }: CompanyInfoSettingsProps) {
  applyTenantDateTimeFormatState(initialSettings);

  const router = useRouter();
  const [settings, setSettings] = useState<TenantSettingsState | null>(
    initialSettings
      ? {
          ...initialSettings,
          officeAddress: normalizeCompanyAddress(
            initialSettings.officeAddress,
            initialSettings.registeredAddress
          ),
          commuteAddress: initialSettings.commuteAddressSameAsOffice
            ? normalizeCompanyAddress(
                initialSettings.officeAddress,
                initialSettings.registeredAddress
              )
            : normalizeCompanyAddress(initialSettings.commuteAddress, null),
          dateFormat: normalizeDateFormat(initialSettings.dateFormat),
          timeFormat: normalizeTimeFormat(initialSettings.timeFormat)
      }
      : null
  );
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() => getInitialTimezoneOptions());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showLogoPreviewModal, setShowLogoPreviewModal] = useState(false);
  const [showRemoveLogoModal, setShowRemoveLogoModal] = useState(false);
  const [pending, startTransition] = useTransition();
  const [logoPending, startLogoTransition] = useTransition();

  const loadData = () => {
    startTransition(async () => {
      setError(null);
      try {
        const settingsResponse = await requestJson<{ settings: TenantSettingsState }>('/api/tenant/settings');
        setSettings({
          ...settingsResponse.settings,
          officeAddress: normalizeCompanyAddress(
            settingsResponse.settings.officeAddress,
            settingsResponse.settings.registeredAddress
          ),
          commuteAddress: settingsResponse.settings.commuteAddressSameAsOffice
            ? normalizeCompanyAddress(
                settingsResponse.settings.officeAddress,
                settingsResponse.settings.registeredAddress
              )
            : normalizeCompanyAddress(settingsResponse.settings.commuteAddress, null),
          defaultTimezone: normalizeTimezone(settingsResponse.settings.defaultTimezone) || DEFAULT_TIMEZONE,
          dateFormat: normalizeDateFormat(settingsResponse.settings.dateFormat),
          timeFormat: normalizeTimeFormat(settingsResponse.settings.timeFormat)
        });
        applyTenantDateTimeFormatState(settingsResponse.settings);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load company settings');
      }
    });
  };

  useEffect(() => {
    if (initialSettings) {
      setSettings({
        ...initialSettings,
        defaultTimezone: normalizeTimezone(initialSettings.defaultTimezone) || DEFAULT_TIMEZONE,
        dateFormat: normalizeDateFormat(initialSettings.dateFormat),
        timeFormat: normalizeTimeFormat(initialSettings.timeFormat)
      });
      applyTenantDateTimeFormatState(initialSettings);
      return;
    }

    loadData();
  }, [initialSettings]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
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

  useEffect(() => {
    if (!showLogoPreviewModal) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowLogoPreviewModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showLogoPreviewModal]);

  const currentLogoSrc = logoPreviewUrl ?? settings?.logoUrl ?? null;
  const previewSettings: DateDisplaySettings = {
    dateFormat: normalizeDateFormat(settings?.dateFormat),
    timeFormat: normalizeTimeFormat(settings?.timeFormat)
  };
  const previewTimezone = normalizeTimezone(settings?.defaultTimezone) || DEFAULT_TIMEZONE;
  const previewDate = formatDisplayDate(DATE_PREVIEW_SAMPLE, '--', previewSettings);
  const previewDateTime = formatDisplayDateTimeInTimeZone(
    DATE_PREVIEW_SAMPLE,
    previewTimezone,
    '--',
    previewSettings
  );

  const openLogoPreview = () => {
    if (!currentLogoSrc) {
      return;
    }
    setShowLogoPreviewModal(true);
  };

  const updateField = <K extends keyof TenantSettingsState>(key: K, value: TenantSettingsState[K]) => {
    setSettings((current) => (current ? { ...current, [key]: value } : current));
  };

  const saveSettings = () => {
    if (!settings) {
      return;
    }

    const normalizedPan = settings.panNumber?.trim().toUpperCase() ?? '';
    const normalizedGst = settings.gstNumber?.trim().toUpperCase() ?? '';

    if (normalizedPan && !PAN_REGEX.test(normalizedPan)) {
      setStatusMessage(null);
      setError('PAN must be in format AAAAA9999A.');
      return;
    }

    if (normalizedGst && !GST_REGEX.test(normalizedGst)) {
      setStatusMessage(null);
      setError('GST must be a valid 15-character GSTIN.');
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
            officeAddressStreetName: settings.officeAddress.streetName || null,
            officeAddressLandmark: settings.officeAddress.landmark || null,
            officeAddressCity: settings.officeAddress.city || null,
            officeAddressState: settings.officeAddress.state || null,
            officeAddressPostalCode: settings.officeAddress.postalCode || null,
            officeAddressCountry: settings.officeAddress.country || null,
            commuteAddressStreetName: settings.commuteAddressSameAsOffice
              ? settings.officeAddress.streetName || null
              : settings.commuteAddress.streetName || null,
            commuteAddressLandmark: settings.commuteAddressSameAsOffice
              ? settings.officeAddress.landmark || null
              : settings.commuteAddress.landmark || null,
            commuteAddressCity: settings.commuteAddressSameAsOffice
              ? settings.officeAddress.city || null
              : settings.commuteAddress.city || null,
            commuteAddressState: settings.commuteAddressSameAsOffice
              ? settings.officeAddress.state || null
              : settings.commuteAddress.state || null,
            commuteAddressPostalCode: settings.commuteAddressSameAsOffice
              ? settings.officeAddress.postalCode || null
              : settings.commuteAddress.postalCode || null,
            commuteAddressCountry: settings.commuteAddressSameAsOffice
              ? settings.officeAddress.country || null
              : settings.commuteAddress.country || null,
            commuteAddressSameAsOffice: settings.commuteAddressSameAsOffice,
            adminMobileNumber: settings.adminMobileNumber,
            brandingName: settings.brandingName,
            logoUrl: settings.logoUrl,
            primaryColor: settings.primaryColor,
            secondaryColor: settings.secondaryColor,
            panNumber: normalizedPan || null,
            gstNumber: normalizedGst || null,
            defaultTimezone: settings.defaultTimezone,
            dateFormat: settings.dateFormat,
            timeFormat: settings.timeFormat
          })
        });

        setSettings({
          ...response.settings,
          officeAddress: normalizeCompanyAddress(
            response.settings.officeAddress,
            response.settings.registeredAddress
          ),
          commuteAddress: response.settings.commuteAddressSameAsOffice
            ? normalizeCompanyAddress(
                response.settings.officeAddress,
                response.settings.registeredAddress
              )
            : normalizeCompanyAddress(response.settings.commuteAddress, null),
          defaultTimezone: normalizeTimezone(response.settings.defaultTimezone) || DEFAULT_TIMEZONE,
          dateFormat: normalizeDateFormat(response.settings.dateFormat),
          timeFormat: normalizeTimeFormat(response.settings.timeFormat)
        });
        applyTenantDateTimeFormatState(response.settings);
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
        const data: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(readErrorMessage(data, 'Unable to upload logo'));
        }

        setSettings((current) =>
          current
            ? {
                ...current,
                logoUrl: (() => {
                  if (typeof data !== 'object' || data === null) {
                    return null;
                  }

                  const response = data as { logo?: { logoUrl?: unknown } };
                  return typeof response.logo?.logoUrl === 'string'
                    ? response.logo.logoUrl
                    : null;
                })()
              }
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
        const data: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(readErrorMessage(data, 'Unable to remove logo'));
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

  const downloadLogo = () => {
    const logoUrl = logoPreviewUrl ?? settings?.logoUrl ?? null;
    if (!logoUrl) {
      setError('No logo available to download.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startLogoTransition(async () => {
      try {
        const response = await fetch(logoUrl, { credentials: 'include' });
        if (!response.ok) {
          throw new Error('Unable to download logo');
        }
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        const ext = blob.type.includes('png')
          ? 'png'
          : blob.type.includes('jpeg')
            ? 'jpg'
            : blob.type.includes('webp')
              ? 'webp'
              : blob.type.includes('svg')
                ? 'svg'
                : 'bin';
        link.download = `company-logo.${ext}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(objectUrl);
      } catch (downloadError) {
        setError(downloadError instanceof Error ? downloadError.message : 'Unable to download logo');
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
            onClick={() => {
              setShowGuide(true);
            }}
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
          <div className="space-y-6">
            <SectionCard
              title="Office address"
              description="Use the company office address in structured form."
            >
              <StructuredAddressFields
                title="Office address"
                value={settings?.officeAddress ?? createEmptyStructuredAddress()}
                onChange={(value) => {
                  updateField('officeAddress', value);
                  if (settings?.commuteAddressSameAsOffice) {
                    updateField('commuteAddress', value);
                  }
                }}
                sameAsChecked={false}
              />
            </SectionCard>

            <SectionCard
              title="Commute address"
              description="Use this when the commute address differs from the office address."
            >
              <StructuredAddressFields
                title="Commute address"
                value={settings?.commuteAddress ?? createEmptyStructuredAddress()}
                onChange={(value) => {
                  updateField('commuteAddress', value);
                }}
                sameAsChecked={settings?.commuteAddressSameAsOffice ?? true}
                sameAsLabel="Same as office address"
                onSameAsChange={(checked) => {
                  updateField('commuteAddressSameAsOffice', checked);
                  if (checked && settings?.officeAddress) {
                    updateField('commuteAddress', settings.officeAddress);
                  }
                }}
                disabled={settings?.commuteAddressSameAsOffice ?? true}
              />
            </SectionCard>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <FormLabel required>Primary contact number</FormLabel>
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

          <SectionCard
            title="Date and time format"
            description="Controls how dates and timestamps are displayed in this tenant. Storage remains canonical."
          >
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
                <p className="mt-2 text-xs text-[color:var(--text-soft)]">
                  Timezone: {previewTimezone}
                </p>
              </div>
            </div>
          </SectionCard>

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
                onChange={(event) => {
                  updateField('brandingName', event.target.value);
                }}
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
                          onChange={(event) => {
                            setLogoFile(event.target.files?.[0] ?? null);
                          }}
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
                      onClick={() => {
                        openLogoPreview();
                      }}
                      disabled={logoPending || !currentLogoSrc}
                      className="btn-secondary"
                    >
                      Preview logo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadLogo();
                      }}
                      disabled={logoPending || !currentLogoSrc}
                      className="btn-secondary"
                    >
                      {logoPending ? 'Processing...' : 'Download logo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        uploadLogo();
                      }}
                      disabled={logoPending || !logoFile}
                      className="btn-secondary"
                    >
                      {logoPending ? 'Uploading...' : 'Upload logo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowRemoveLogoModal(true);
                      }}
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
                        value={settings?.secondaryColor ?? '#f97316'}
                        onChange={(event) => {
                          updateField('secondaryColor', event.target.value);
                        }}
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
                onChange={(event) => {
                  updateField(
                    'panNumber',
                    event.target.value.toUpperCase().replace(/\s+/g, '') || null
                  );
                }}
                className="control-input"
                placeholder="AAAAA9999A"
                maxLength={10}
              />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  GST
              <input
                value={settings?.gstNumber ?? ''}
                onChange={(event) => {
                  updateField(
                    'gstNumber',
                    event.target.value.toUpperCase().replace(/\s+/g, '') || null
                  );
                }}
                className="control-input"
                placeholder="22AAAAA0000A1Z5"
                maxLength={15}
              />
                </label>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                saveSettings();
              }}
              disabled={pending || !settings}
              className="btn-primary"
            >
              {pending ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => {
                completeOnboarding();
              }}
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

      <ConfirmModal
        open={showRemoveLogoModal}
        title="Remove company logo"
        message="This will remove the current company logo from branding settings. You can upload a new logo anytime."
        confirmLabel={logoPending ? 'Removing...' : 'Remove logo'}
        confirmButtonClassName="btn-primary"
        pending={logoPending}
        onConfirm={() => {
          setShowRemoveLogoModal(false);
          removeLogo();
        }}
        onCancel={() => {
          if (logoPending) {
            return;
          }
          setShowRemoveLogoModal(false);
        }}
      />

      {showLogoPreviewModal && currentLogoSrc ? (
        <>
          <button
            type="button"
            aria-label="Close logo preview"
            className="app-drawer-backdrop"
            onClick={() => {
              setShowLogoPreviewModal(false);
            }}
          />
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Logo preview"
          >
            <section className="w-full max-w-2xl rounded-3xl border border-[color:var(--border)] bg-white p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Preview</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    Company logo
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowLogoPreviewModal(false);
                  }}
                  className="btn-secondary !px-4 !py-2"
                >
                  Close
                </button>
              </div>
              <div className="mt-6 flex items-center justify-center rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-6">
                {logoPreviewUrl || settings?.logoUrl ? (
                  <Image
                    src={currentLogoSrc}
                    alt="Company logo preview"
                    width={640}
                    height={360}
                    unoptimized
                    className="max-h-[60vh] w-auto max-w-full rounded-xl object-contain"
                  />
                ) : (
                  <p className="text-sm text-[color:var(--text-muted)]">No logo to preview.</p>
                )}
              </div>
            </section>
          </div>
        </>
      ) : null}

      {showGuide ? (
        <>
          <button
            type="button"
            aria-label="Close company guide"
            className="app-drawer-backdrop"
            onClick={() => {
              setShowGuide(false);
            }}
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
                onClick={() => {
                  setShowGuide(false);
                }}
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
