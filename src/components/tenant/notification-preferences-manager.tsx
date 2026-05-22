'use client';

import { useEffect, useState, useTransition } from 'react';
import { InfoCard, SectionCard, SplitPanel } from '@/components/ui/workspace-primitives';

type Preference = {
  category: string;
  label: string;
  description: string;
  enabled: boolean;
  locked: boolean;
};

type NotificationPreferencesResponse = {
  preferences: {
    mandatory: Preference[];
    optional: Preference[];
  };
};

type NotificationPreferencesManagerProps = {
  initialPreferences?: NotificationPreferencesResponse['preferences'] | null;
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

export function NotificationPreferencesManager({
  initialPreferences
}: NotificationPreferencesManagerProps) {
  const [mandatoryPreferences, setMandatoryPreferences] = useState<Preference[]>(
    initialPreferences?.mandatory ?? []
  );
  const [optionalPreferences, setOptionalPreferences] = useState<Preference[]>(
    initialPreferences?.optional ?? []
  );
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
        setMandatoryPreferences(response.preferences.mandatory);
        setOptionalPreferences(response.preferences.optional);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load notification preferences');
      }
    });
  };

  useEffect(() => {
    if (initialPreferences) {
      setMandatoryPreferences(initialPreferences.mandatory);
      setOptionalPreferences(initialPreferences.optional);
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
              preferences: optionalPreferences.map((preference) => ({
                category: preference.category,
                enabled: preference.enabled
              }))
            })
          }
        );
        setMandatoryPreferences(response.preferences.mandatory);
        setOptionalPreferences(response.preferences.optional);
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
            title="Mandatory workflow notifications"
            description="These stay active so employees, managers, and admins do not miss operational decisions."
          >
            <div className="space-y-3">
              {mandatoryPreferences.map((preference) => (
                <div
                  key={preference.category}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[color:var(--border)] bg-white px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{preference.label}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {preference.description}
                    </p>
                  </div>
                  <span className="status-pill-success">Always on</span>
                </div>
              ))}
            </div>
          </SectionCard>

          <SectionCard
            title="Optional notifications"
            description="These preferences are tenant-level switches for non-critical notification categories."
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
            <div className="space-y-3">
              {optionalPreferences.map((preference) => (
                <label
                  key={preference.category}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[color:var(--border)] bg-white px-4 py-3"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">
                      {preference.label}
                    </span>
                    <span className="mt-1 block text-sm text-[color:var(--text-muted)]">
                      {preference.description}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={preference.enabled}
                    onChange={(event) =>
                      setOptionalPreferences((current) =>
                        current.map((item) =>
                          item.category === preference.category
                            ? { ...item, enabled: event.target.checked }
                            : item
                        )
                      )
                    }
                    className="h-5 w-5 rounded border-[color:var(--border-strong)]"
                  />
                </label>
              ))}
            </div>

            {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
            {error ? <p className="feedback-error mt-4">{error}</p> : null}
          </SectionCard>
        </div>
      }
      aside={
        <InfoCard label="Preference rules">
          <ul className="space-y-3 pl-4">
            <li>Leave workflow notifications remain in-app and cannot be disabled.</li>
            <li>These settings do not alter historical notification records.</li>
            <li>The bell inbox and delivery records remain owned by the notifications module.</li>
          </ul>
        </InfoCard>
      }
    />
  );
}
