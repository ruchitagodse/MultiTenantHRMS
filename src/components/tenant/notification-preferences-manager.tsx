'use client';

import { useEffect, useState, useTransition } from 'react';
import { PushNotificationEnabler } from '@/components/shared/push-notification-enabler';
import { InfoCard, SectionCard, SplitPanel } from '@/components/ui/workspace-primitives';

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
};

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
  initialPreferences
}: NotificationPreferencesManagerProps) {
  const [preferences, setPreferences] = useState<Preference[]>(initialPreferences ?? []);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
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
            <li>These settings do not alter historical notification records.</li>
            <li>The bell inbox and delivery records remain owned by the notifications module.</li>
          </ul>
        </InfoCard>
      }
    />
  );
}
