'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  FormLabel,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { BirthdaySummary } from '@/modules/birthdays';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';

type BirthdaySettings = BirthdaySummary['settings'];
type BirthdayRecord = BirthdaySummary['today'][number];

type BirthdayManagerProps = {
  initialData: BirthdaySummary;
  filters: {
    departments: Array<{
      id: string;
      name: string;
    }>;
    offices: string[];
    jobTitles: string[];
  };
};

type SettingsForm = {
  enabled: boolean;
  employeeVisibility: BirthdaySettings['employeeVisibility'];
  hrVisibilityEnabled: boolean;
  upcomingDays: number;
  inAppNotificationsEnabled: boolean;
  emailGreetingsEnabled: boolean;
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
    if (typeof data === 'object' && data !== null && 'message' in data) {
      throw new Error(String((data as { message: unknown }).message));
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const toSettingsForm = (settings: BirthdaySettings): SettingsForm => ({
  enabled: settings.enabled,
  employeeVisibility: settings.employeeVisibility,
  hrVisibilityEnabled: settings.hrVisibilityEnabled,
  upcomingDays: settings.upcomingDays,
  inAppNotificationsEnabled: settings.inAppNotificationsEnabled,
  emailGreetingsEnabled: settings.emailGreetingsEnabled
});

const BirthdayRows = ({ rows }: { rows: BirthdayRecord[] }) => {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[color:var(--border)] bg-white px-4 py-6 text-sm text-[color:var(--text-muted)]">
        No birthdays found for this view.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[color:var(--border)] bg-white">
      <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          <tr>
            <th className="px-4 py-3">Employee</th>
            <th className="px-4 py-3">Birthday</th>
            <th className="px-4 py-3">Department</th>
            <th className="px-4 py-3">Office</th>
            <th className="px-4 py-3">Job title</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--border)]">
          {rows.map((row) => (
            <tr key={row.employeeId}>
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <EmployeeAvatar
                    displayName={row.displayName}
                    profilePhotoUrl={row.profilePhotoUrl}
                    className="h-10 w-10 text-xs"
                  />
                  <div>
                    <p className="font-semibold text-slate-900">{row.displayName}</p>
                    {row.employeeCode ? (
                      <p className="text-xs text-[color:var(--text-muted)]">{row.employeeCode}</p>
                    ) : null}
                  </div>
                </div>
              </td>
              <td className="px-4 py-3">
                <p className="font-semibold text-slate-900">{row.birthdayLabel}</p>
                <p className="text-xs text-[color:var(--text-muted)]">
                  {row.isToday
                    ? 'Today'
                    : `${String(row.daysUntil)} day${row.daysUntil === 1 ? '' : 's'}`}
                </p>
              </td>
              <td className="px-4 py-3 text-[color:var(--text-muted)]">
                {row.department?.name ?? 'Not linked'}
              </td>
              <td className="px-4 py-3 text-[color:var(--text-muted)]">
                {row.office ?? 'Not linked'}
              </td>
              <td className="px-4 py-3 text-[color:var(--text-muted)]">
                {row.jobTitle ?? 'Not set'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export function BirthdayManager({ initialData, filters }: BirthdayManagerProps) {
  const [data, setData] = useState(initialData);
  const [settingsForm, setSettingsForm] = useState(() => toSettingsForm(initialData.settings));
  const [departmentId, setDepartmentId] = useState('');
  const [office, setOffice] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const allRows = useMemo(() => [...data.today, ...data.upcoming], [data]);

  const refreshBirthdays = () => {
    startTransition(async () => {
      setError(null);
      const params = new URLSearchParams();
      if (departmentId) params.set('departmentId', departmentId);
      if (office) params.set('office', office);
      if (jobTitle) params.set('jobTitle', jobTitle);

      try {
        const response = await requestJson<{ birthdays: BirthdaySummary }>(
          `/api/tenant/birthdays${params.size ? `?${params.toString()}` : ''}`
        );
        setData(response.birthdays);
      } catch (refreshError) {
        setError(refreshError instanceof Error ? refreshError.message : 'Unable to refresh birthdays');
      }
    });
  };

  const saveSettings = () => {
    startTransition(async () => {
      setError(null);
      setMessage(null);

      try {
        const response = await requestJson<{ settings: BirthdaySettings }>(
          '/api/tenant/birthday-settings',
          {
            method: 'PATCH',
            body: JSON.stringify({
              birthdayFeatureEnabled: settingsForm.enabled,
              birthdayEmployeeVisibility: settingsForm.employeeVisibility,
              birthdayHrVisibilityEnabled: settingsForm.hrVisibilityEnabled,
              birthdayUpcomingDays: settingsForm.upcomingDays,
              birthdayInAppNotificationsEnabled: settingsForm.inAppNotificationsEnabled,
              birthdayEmailGreetingsEnabled: settingsForm.emailGreetingsEnabled
            })
          }
        );
        setData((current) => ({ ...current, settings: response.settings }));
        setMessage('Birthday settings saved.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save settings');
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Today" value={String(data.today.length)} hint="Birthdays matching the tenant timezone today." />
        <StatCard label="Upcoming" value={String(data.upcoming.length)} hint="Birthdays inside the configured look-ahead window." />
        <StatCard label="Window" value={`${String(data.settings.upcomingDays)} days`} hint="Current upcoming birthday window." />
      </div>

      <SectionCard
        title="Birthday Settings"
        description="Control how birthdays appear in ESS and whether automated greetings are generated."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <input
              type="checkbox"
              checked={settingsForm.enabled}
              onChange={(event) => {
                setSettingsForm((current) => ({
                  ...current,
                  enabled: event.target.checked
                }));
              }}
            />
            Enable birthdays
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <input
              type="checkbox"
              checked={settingsForm.hrVisibilityEnabled}
              onChange={(event) => {
                setSettingsForm((current) => ({
                  ...current,
                  hrVisibilityEnabled: event.target.checked
                }));
              }}
            />
            HR visibility
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <input
              type="checkbox"
              checked={settingsForm.inAppNotificationsEnabled}
              onChange={(event) => {
                setSettingsForm((current) => ({
                  ...current,
                  inAppNotificationsEnabled: event.target.checked
                }));
              }}
            />
            In-app greetings
          </label>
          <div>
            <FormLabel>ESS visibility</FormLabel>
            <select
              value={settingsForm.employeeVisibility}
              onChange={(event) => {
                setSettingsForm((current) => ({
                  ...current,
                  employeeVisibility: event.target.value as SettingsForm['employeeVisibility']
                }));
              }}
              className="input-field mt-1"
            >
              <option value="hidden">Hidden from ESS</option>
              <option value="name_day_month">Name and day/month</option>
              <option value="name_day_month_department_office">Name, day/month, department and office</option>
            </select>
          </div>
          <div>
            <FormLabel>Upcoming window</FormLabel>
            <input
              type="number"
              min={1}
              max={120}
              value={settingsForm.upcomingDays}
              onChange={(event) => {
                setSettingsForm((current) => ({
                  ...current,
                  upcomingDays: Number(event.target.value)
                }));
              }}
              className="input-field mt-1"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-900">
            <input
              type="checkbox"
              checked={settingsForm.emailGreetingsEnabled}
              onChange={(event) => {
                setSettingsForm((current) => ({
                  ...current,
                  emailGreetingsEnabled: event.target.checked
                }));
              }}
            />
            Email greetings
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={isPending} onClick={saveSettings}>
            Save settings
          </button>
          {message ? <span className="text-sm text-emerald-700">{message}</span> : null}
          {error ? <span className="text-sm text-rose-700">{error}</span> : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Birthday List"
        description="Review today's and upcoming birthdays for active employees."
      >
        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <FormLabel>Department</FormLabel>
            <select
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
              }}
              className="input-field mt-1"
            >
              <option value="">All departments</option>
              {filters.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FormLabel>Office</FormLabel>
            <select
              value={office}
              onChange={(event) => {
                setOffice(event.target.value);
              }}
              className="input-field mt-1"
            >
              <option value="">All offices</option>
              {filters.offices.map((officeName) => (
                <option key={officeName} value={officeName}>
                  {officeName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FormLabel>Job title</FormLabel>
            <select
              value={jobTitle}
              onChange={(event) => {
                setJobTitle(event.target.value);
              }}
              className="input-field mt-1"
            >
              <option value="">All job titles</option>
              {filters.jobTitles.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button type="button" className="btn-secondary w-full" disabled={isPending} onClick={refreshBirthdays}>
              Apply filters
            </button>
          </div>
        </div>

        <div className="mt-5">
          <BirthdayRows rows={allRows} />
        </div>
      </SectionCard>
    </div>
  );
}
