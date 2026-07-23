'use client';

import { useEffect, useState, useTransition } from 'react';
import { PushNotificationEnabler } from '@/components/shared/push-notification-enabler';
import { FormLabel, InfoCard, SectionCard, SplitPanel } from '@/components/ui/workspace-primitives';

type Preference = {
  category: string;
  label: string;
  description: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  emailSupported?: boolean;
};

type NotificationPreferencesResponse = {
  preferences: Preference[];
};

type NotificationPreferencesManagerProps = {
  initialPreferences?: NotificationPreferencesResponse['preferences'] | null;
  initialHireSettings?: {
    firstSubmissionSlaDays: number;
    firstSubmissionEscalationDays: number;
    offerExpiryReminderDays: number[];
    joiningReminderDays: number[];
    contractEndReminderDays: number[];
    conversionWindowReminderDays: number[];
    invoiceOverdueEscalationDays: number;
  } | null;
};

type HireNotificationSettings = NonNullable<
  NotificationPreferencesManagerProps['initialHireSettings']
>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error: unknown = body.error;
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

export function NotificationPreferencesManager({
  initialPreferences,
  initialHireSettings
}: NotificationPreferencesManagerProps) {
  const [preferences, setPreferences] = useState<Preference[]>(initialPreferences ?? []);
  const [hireSettings, setHireSettings] = useState<HireNotificationSettings | null>(
    initialHireSettings ?? null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [hireStatusMessage, setHireStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hireError, setHireError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadPreferences = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<NotificationPreferencesResponse>(
          '/api/tenant/notification-preferences'
        );
        setPreferences(response.preferences);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load notification preferences');
      }
    });
  };

  useEffect(() => {
    if (initialPreferences) {
      return;
    }

    loadPreferences();
  }, [initialPreferences]);

  const formatDays = (values: number[]) => values.join(', ');

  const parseDays = (value: string) =>
    value
      .split(',')
      .map((entry) => Number(entry.trim()))
      .filter((entry) => Number.isFinite(entry) && entry > 0);

  const updateReminderDays = (
    key:
      | 'offerExpiryReminderDays'
      | 'joiningReminderDays'
      | 'contractEndReminderDays'
      | 'conversionWindowReminderDays',
    value: string
  ) => {
    setHireSettings((current) =>
      current
        ? {
            ...current,
            [key]: parseDays(value)
          }
        : current
    );
  };

  const savePreferences = () => {
    startTransition(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        const response = await requestJson<NotificationPreferencesResponse>(
          '/api/tenant/notification-preferences',
          {
            method: 'PATCH',
            body: JSON.stringify({
              preferences: preferences.map((preference) => ({
                category: preference.category,
                inAppEnabled: preference.inAppEnabled,
                emailEnabled:
                  preference.emailSupported === false ? false : preference.emailEnabled
              }))
            })
          }
        );
        setPreferences(response.preferences);
        setStatusMessage('Notification preferences saved.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save notification preferences');
      }
    });
  };

  const saveHireSettings = () => {
    if (!hireSettings) {
      return;
    }

    startTransition(async () => {
      setHireError(null);
      setHireStatusMessage(null);
      try {
        const response = await requestJson<{ settings: HireNotificationSettings }>(
          '/api/tenant/settings/hire-notifications',
          {
            method: 'PUT',
            body: JSON.stringify(hireSettings)
          }
        );
        setHireSettings(response.settings);
        setHireStatusMessage('Hire notification timing saved.');
      } catch (saveError) {
        setHireError(
          saveError instanceof Error ? saveError.message : 'Unable to save hire notification timing'
        );
      }
    });
  };

  return (
    <SplitPanel
      main={
        <div className="space-y-6">
          <SectionCard
            title="Device push notifications"
            description="Allow this browser or installed app to receive notifications even when the UJustGrow tab is not active."
          >
            <PushNotificationEnabler />
          </SectionCard>

          <SectionCard
            title="Notification channels"
            description="Configure tenant-level delivery channels per notification category."
            actions={
              <button
                type="button"
                onClick={savePreferences}
                disabled={pending}
                className="btn-primary"
              >
                {pending ? 'Saving...' : 'Save preferences'}
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-[color:var(--border)] text-left text-sm text-[color:var(--text-muted)]">
                    <th className="px-3 py-3 font-medium">Category</th>
                    <th className="px-3 py-3 text-center font-medium">In App</th>
                    <th className="px-3 py-3 text-center font-medium">Email</th>
                  </tr>
                </thead>
                <tbody>
                  {preferences.map((preference) => (
                    <tr
                      key={preference.category}
                      className="border-b border-[color:var(--border)] last:border-b-0"
                    >
                      <td className="px-3 py-4">
                        <p className="text-sm font-semibold text-slate-900">{preference.label}</p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          {preference.description}
                        </p>
                        {preference.emailSupported === false ? (
                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                            Email is not available for this category.
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={preference.inAppEnabled}
                          onChange={(event) => {
                            setPreferences((current) => {
                              return current.map((item) =>
                                item.category === preference.category
                                  ? { ...item, inAppEnabled: event.target.checked }
                                  : item
                              );
                            });
                          }}
                          className="h-5 w-5 rounded border-[color:var(--border-strong)]"
                        />
                      </td>
                      <td className="px-3 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={
                            preference.emailSupported === false
                              ? false
                              : preference.emailEnabled
                          }
                          disabled={pending || preference.emailSupported === false}
                          onChange={(event) => {
                            setPreferences((current) => {
                              return current.map((item) =>
                                item.category === preference.category
                                  ? {
                                      ...item,
                                      emailEnabled:
                                        preference.emailSupported === false
                                          ? false
                                          : event.target.checked
                                    }
                                  : item
                              );
                            });
                          }}
                          className="h-5 w-5 rounded border-[color:var(--border-strong)]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
            {error ? <p className="feedback-error mt-4">{error}</p> : null}
          </SectionCard>

          {hireSettings ? (
            <SectionCard
              title="Hire SLA & reminder timing"
              description="Control the reminder cadence used by Hire requisition, offer, onboarding, contract, conversion, and finance notification jobs."
              actions={
                <button
                  type="button"
                  onClick={saveHireSettings}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Save hire timing'}
                </button>
              }
            >
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2 text-sm text-slate-700">
                  <FormLabel>First submission SLA days</FormLabel>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={hireSettings.firstSubmissionSlaDays}
                    onChange={(event) =>
                      { setHireSettings((current) =>
                        current
                          ? {
                              ...current,
                              firstSubmissionSlaDays: Number(event.target.value || 0)
                            }
                          : current
                      ); }
                    }
                    className="control-input"
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <FormLabel>First submission escalation days</FormLabel>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={hireSettings.firstSubmissionEscalationDays}
                    onChange={(event) =>
                      { setHireSettings((current) =>
                        current
                          ? {
                              ...current,
                              firstSubmissionEscalationDays: Number(event.target.value || 0)
                            }
                          : current
                      ); }
                    }
                    className="control-input"
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <FormLabel>Offer expiry reminder days</FormLabel>
                  <input
                    type="text"
                    value={formatDays(hireSettings.offerExpiryReminderDays)}
                    onChange={(event) => { updateReminderDays('offerExpiryReminderDays', event.target.value); }}
                    className="control-input"
                    placeholder="7, 3, 1"
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <FormLabel>Joining reminder days</FormLabel>
                  <input
                    type="text"
                    value={formatDays(hireSettings.joiningReminderDays)}
                    onChange={(event) => { updateReminderDays('joiningReminderDays', event.target.value); }}
                    className="control-input"
                    placeholder="7, 3, 1"
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <FormLabel>Contract end reminder days</FormLabel>
                  <input
                    type="text"
                    value={formatDays(hireSettings.contractEndReminderDays)}
                    onChange={(event) => { updateReminderDays('contractEndReminderDays', event.target.value); }}
                    className="control-input"
                    placeholder="45, 15"
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700">
                  <FormLabel>Conversion window reminder days</FormLabel>
                  <input
                    type="text"
                    value={formatDays(hireSettings.conversionWindowReminderDays)}
                    onChange={(event) =>
                      { updateReminderDays('conversionWindowReminderDays', event.target.value); }
                    }
                    className="control-input"
                    placeholder="30"
                  />
                </label>
                <label className="space-y-2 text-sm text-slate-700 md:col-span-2">
                  <FormLabel>Invoice overdue escalation days</FormLabel>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={hireSettings.invoiceOverdueEscalationDays}
                    onChange={(event) =>
                      { setHireSettings((current) =>
                        current
                          ? {
                              ...current,
                              invoiceOverdueEscalationDays: Number(event.target.value || 0)
                            }
                          : current
                      ); }
                    }
                    className="control-input md:max-w-sm"
                  />
                </label>
              </div>
              <p className="mt-3 text-xs text-[color:var(--text-muted)]">
                Use comma-separated day offsets like <span className="font-semibold">7, 3, 1</span>.
              </p>
              {hireStatusMessage ? <p className="feedback-success mt-4">{hireStatusMessage}</p> : null}
              {hireError ? <p className="feedback-error mt-4">{hireError}</p> : null}
            </SectionCard>
          ) : null}
        </div>
      }
      aside={
        <InfoCard label="Preference rules">
          <ul className="space-y-3 pl-4">
            <li>In App controls bell, dropdown, and notifications page delivery.</li>
            <li>Email controls email-capable delivery for supported events.</li>
            <li>Announcements are delivered in-app only in v1.</li>
            <li>Onboarding channel settings apply to onboarding lifecycle notification events.</li>
            <li>Asset management channel settings apply to allocation, replacement, and return events.</li>
            <li>Hire timing controls affect future scheduled reminders, not historical notification records.</li>
            <li>These settings do not alter historical notification records.</li>
            <li>The bell inbox and delivery records remain owned by the notifications module.</li>
          </ul>
        </InfoCard>
      }
    />
  );
}
