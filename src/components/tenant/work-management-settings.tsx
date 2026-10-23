'use client';

import { useState, useTransition } from 'react';
import { FormLabel, SectionCard } from '@/components/ui/workspace-primitives';

type WorkManagementSettings = {
  timeLogEditRestrictionEnabled: boolean;
  timeLogEditWindowDays: number;
};

type WorkManagementSettingsProps = {
  initialSettings: WorkManagementSettings;
  timeZone: string;
};

const PRESET_WINDOWS = [0, 1, 2, 3, 7, 14, 30, 90, 365];

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers }
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof data === 'object' && data !== null
      ? (data as { error?: { message?: unknown } }).error?.message
      : null;
    throw new Error(typeof message === 'string' ? message : 'Unable to save Work Management settings');
  }
  return data as T;
};

export function WorkManagementSettings({ initialSettings, timeZone }: WorkManagementSettingsProps) {
  const [settings, setSettings] = useState(initialSettings);
  const [customWindow, setCustomWindow] = useState(!PRESET_WINDOWS.includes(initialSettings.timeLogEditWindowDays));
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setFeedback(null);
    startTransition(async () => {
      try {
        const saved = await requestJson<WorkManagementSettings>('/api/tenant/settings/work-management', {
          method: 'PUT',
          body: JSON.stringify(settings)
        });
        setSettings(saved);
        setCustomWindow(!PRESET_WINDOWS.includes(saved.timeLogEditWindowDays));
        setFeedback({ tone: 'success', message: 'Time Log settings saved.' });
      } catch (error) {
        setFeedback({ tone: 'error', message: error instanceof Error ? error.message : 'Unable to save settings' });
      }
    });
  };

  return (
    <div className="space-y-6">
      <SectionCard
        label="Work Management"
        title="Time Log"
        description="Choose whether employees can edit their own time-log entries. If restricted, the window uses the tenant timezone and the original entry date."
      >
        <label className="mb-5 flex items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-1"
            checked={settings.timeLogEditRestrictionEnabled}
            disabled={pending}
            onChange={(event) => setSettings((current) => ({ ...current, timeLogEditRestrictionEnabled: event.target.checked }))}
          />
          <span><span className="font-semibold text-slate-900">Restrict employee time-log editing</span><span className="mt-1 block text-xs leading-5 text-slate-500">When enabled, employees can edit only within the configured window after creating the entry.</span></span>
        </label>
        <div className="grid gap-5 md:grid-cols-2">
          <label className="space-y-2 text-sm font-medium text-slate-700">
            <FormLabel required>Employee edit window</FormLabel>
            <select
              className="control-input"
              value={customWindow ? 'custom' : String(settings.timeLogEditWindowDays)}
              disabled={pending || !settings.timeLogEditRestrictionEnabled}
              onChange={(event) => {
                if (event.target.value === 'custom') {
                  setCustomWindow(true);
                  return;
                }
                setCustomWindow(false);
                setSettings((current) => ({ ...current, timeLogEditWindowDays: Number(event.target.value) }));
              }}
            >
              <option value="0">No post-creation editing</option>
              <option value="1">1 calendar day</option>
              <option value="2">2 calendar days</option>
              <option value="3">3 calendar days</option>
              <option value="7">7 calendar days</option>
              <option value="14">14 calendar days</option>
              <option value="30">30 calendar days</option>
              <option value="90">90 calendar days</option>
              <option value="365">365 calendar days</option>
              <option value="custom">Custom value</option>
            </select>
          </label>

          {customWindow ? (
            <label className="space-y-2 text-sm font-medium text-slate-700">
              <FormLabel required>Custom calendar days</FormLabel>
              <input
                className="control-input"
                type="number"
                min={0}
                max={365}
                step={1}
                value={settings.timeLogEditWindowDays}
                disabled={pending || !settings.timeLogEditRestrictionEnabled}
                onChange={(event) => setSettings((current) => ({ ...current, timeLogEditWindowDays: Number(event.target.value) }))}
              />
            </label>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs leading-5 text-slate-500">Calendar-day boundaries use {timeZone}. Turning restriction off applies immediately; when enabled, each log uses its captured window.</p>
          <button type="button" className="btn-primary" disabled={pending || settings.timeLogEditWindowDays < 0 || settings.timeLogEditWindowDays > 365} onClick={save}>
            {pending ? 'Saving…' : 'Save settings'}
          </button>
        </div>
        {feedback ? <p className={feedback.tone === 'success' ? 'feedback-success mt-4' : 'feedback-error mt-4'} role="alert">{feedback.message}</p> : null}
      </SectionCard>
    </div>
  );
}
