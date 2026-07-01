'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  FormLabel,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type {
  BirthdaySummary,
  CelebrationReadinessRecord
} from '@/modules/birthdays';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';

type BirthdaySettings = BirthdaySummary['settings'];
type BirthdayRecord = BirthdaySummary['today'][number];

type BirthdayManagerProps = {
  initialData: BirthdaySummary;
  initialReadiness: CelebrationReadinessRecord[];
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

type CelebrationKind = 'birthday' | 'work_anniversary';

type CelebrationRow = BirthdayRecord & {
  celebrationType?: CelebrationKind;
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

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    credentials: 'include',
    body: formData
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

const getCelebrationLabel = (row: CelebrationRow) => {
  if (row.celebrationType === 'work_anniversary') {
    return row.yearsCompleted
      ? `${String(row.yearsCompleted)} year${row.yearsCompleted === 1 ? '' : 's'} work anniversary`
      : 'Work anniversary';
  }

  return 'Birthday';
};

const CelebrationRows = ({
  rows,
  emptyText
}: {
  rows: CelebrationRow[];
  emptyText: string;
}) => {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[color:var(--border)] bg-white px-4 py-6 text-sm text-[color:var(--text-muted)]">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[color:var(--border)] bg-white">
      <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          <tr>
            <th className="px-4 py-3">Employee</th>
            <th className="px-4 py-3">Celebration</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Department</th>
            <th className="px-4 py-3">Office</th>
            <th className="px-4 py-3">Job title</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--border)]">
          {rows.map((row) => (
            <tr key={`${row.celebrationType ?? 'birthday'}-${row.employeeId}`}>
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
                <span className={row.celebrationType === 'work_anniversary' ? 'status-pill-success' : 'status-pill-warning'}>
                  {getCelebrationLabel(row)}
                </span>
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

const StatusPill = ({
  complete,
  completeLabel,
  missingLabel
}: {
  complete: boolean;
  completeLabel: string;
  missingLabel: string;
}) => (
  <span className={complete ? 'status-pill-success' : 'status-pill-warning'}>
    {complete ? completeLabel : missingLabel}
  </span>
);

const ReadinessRows = ({
  rows,
  onView
}: {
  rows: CelebrationReadinessRecord[];
  onView: (row: CelebrationReadinessRecord) => void;
}) => {
  if (rows.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[color:var(--border)] bg-white px-4 py-6 text-sm text-[color:var(--text-muted)]">
        No employees found for these filters.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[color:var(--border)] bg-white">
      <table className="w-full min-w-[62rem] table-fixed divide-y divide-[color:var(--border)] text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
          <tr>
            <th className="w-[32%] px-5 py-3">Employee</th>
            <th className="w-[31%] px-5 py-3">Profile readiness</th>
            <th className="w-[25%] px-5 py-3">Card images</th>
            <th className="w-[12%] px-5 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--border)]">
          {rows.map((row) => (
            <tr key={row.employeeId} className="align-top">
              <td className="px-5 py-4">
                <div className="flex items-center gap-3">
                  <EmployeeAvatar
                    displayName={row.displayName}
                    profilePhotoUrl={row.profilePhotoUrl}
                    className="h-12 w-12 text-xs"
                  />
                  <div>
                    <p className="font-semibold text-slate-900">{row.displayName}</p>
                    <p className="mt-0.5 text-xs text-[color:var(--text-muted)]">
                      {[row.jobTitle, row.department?.name].filter(Boolean).join(' / ') || 'No work context'}
                    </p>
                    {row.employeeCode ? (
                      <p className="text-xs text-[color:var(--text-muted)]">{row.employeeCode}</p>
                    ) : null}
                  </div>
                </div>
              </td>
              <td className="px-5 py-4">
                <div className="flex flex-wrap gap-2">
                  <StatusPill
                    complete={row.hasProfilePhoto}
                    completeLabel="Photo added"
                    missingLabel="Missing photo"
                  />
                  <StatusPill
                    complete={row.hasBirthday}
                    completeLabel="DOB added"
                    missingLabel="Missing DOB"
                  />
                  <StatusPill
                    complete={row.hasJoinDate}
                    completeLabel="Join date added"
                    missingLabel="Missing join date"
                  />
                </div>
              </td>
              <td className="px-5 py-4">
                <div className="flex flex-wrap gap-2">
                  <StatusPill
                    complete={Boolean(row.birthdayCard)}
                    completeLabel="Birthday uploaded"
                    missingLabel="Birthday missing"
                  />
                  <StatusPill
                    complete={Boolean(row.anniversaryCard)}
                    completeLabel="Anniversary uploaded"
                    missingLabel="Anniversary missing"
                  />
                </div>
              </td>
              <td className="px-5 py-4 text-right">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1.5 text-xs"
                  onClick={() => {
                    onView(row);
                  }}
                >
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export function BirthdayManager({ initialData, initialReadiness, filters }: BirthdayManagerProps) {
  const [data, setData] = useState(initialData);
  const [readinessRows, setReadinessRows] = useState(initialReadiness);
  const [settingsForm, setSettingsForm] = useState(() => toSettingsForm(initialData.settings));
  const [departmentId, setDepartmentId] = useState('');
  const [office, setOffice] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingAssetKey, setPendingAssetKey] = useState<string | null>(null);
  const [selectedReadiness, setSelectedReadiness] = useState<CelebrationReadinessRecord | null>(null);
  const [isPending, startTransition] = useTransition();

  const todayCelebrations = useMemo(
    () => [...data.today, ...data.anniversariesToday],
    [data.anniversariesToday, data.today]
  );
  const upcomingCelebrations = useMemo(
    () => [...data.upcoming, ...data.anniversariesUpcoming],
    [data.anniversariesUpcoming, data.upcoming]
  );
  const filteredReadinessRows = useMemo(() => {
    const search = employeeSearch.trim().toLowerCase();

    if (!search) {
      return readinessRows;
    }

    return readinessRows.filter((row) =>
      row.displayName.toLowerCase().includes(search) ||
      (row.employeeCode?.toLowerCase().includes(search) ?? false) ||
      (row.department?.name.toLowerCase().includes(search) ?? false) ||
      (row.jobTitle?.toLowerCase().includes(search) ?? false)
    );
  }, [employeeSearch, readinessRows]);

  const refreshBirthdays = () => {
    startTransition(async () => {
      setError(null);
      const params = new URLSearchParams();
      if (departmentId) params.set('departmentId', departmentId);
      if (office) params.set('office', office);
      if (jobTitle) params.set('jobTitle', jobTitle);

      try {
        const response = await requestJson<{
          birthdays: BirthdaySummary;
          readiness: CelebrationReadinessRecord[];
        }>(
          `/api/tenant/birthdays${params.size ? `?${params.toString()}` : ''}`
        );
        setData(response.birthdays);
        setReadinessRows(response.readiness);
      } catch (refreshError) {
        setError(refreshError instanceof Error ? refreshError.message : 'Unable to refresh birthdays');
      }
    });
  };

  const updateReadinessRow = (row: CelebrationReadinessRecord) => {
    setReadinessRows((current) =>
      current.map((item) => (item.employeeId === row.employeeId ? row : item))
    );
    setSelectedReadiness((current) =>
      current?.employeeId === row.employeeId ? row : current
    );
  };

  const uploadCelebrationAsset = (
    employeeId: string,
    assetType: 'birthday_card' | 'work_anniversary_card',
    file: File
  ) => {
    startTransition(async () => {
      const pendingKey = `${employeeId}:${assetType}`;
      setPendingAssetKey(pendingKey);
      setError(null);
      setMessage(null);

      try {
        const formData = new FormData();
        formData.set('employeeId', employeeId);
        formData.set('assetType', assetType);
        formData.set('file', file);
        const response = await requestForm<{ readiness: CelebrationReadinessRecord }>(
          '/api/tenant/birthdays/assets',
          formData
        );
        updateReadinessRow(response.readiness);
        setMessage('Celebration card uploaded.');
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload celebration card');
      } finally {
        setPendingAssetKey(null);
      }
    });
  };

  const removeCelebrationAsset = (
    employeeId: string,
    assetType: 'birthday_card' | 'work_anniversary_card'
  ) => {
    startTransition(async () => {
      const pendingKey = `${employeeId}:${assetType}`;
      setPendingAssetKey(pendingKey);
      setError(null);
      setMessage(null);

      try {
        const response = await requestJson<{ readiness: CelebrationReadinessRecord }>(
          '/api/tenant/birthdays/assets',
          {
            method: 'DELETE',
            body: JSON.stringify({
              employeeId,
              assetType
            })
          }
        );
        updateReadinessRow(response.readiness);
        setMessage('Celebration card removed.');
      } catch (removeError) {
        setError(removeError instanceof Error ? removeError.message : 'Unable to remove celebration card');
      } finally {
        setPendingAssetKey(null);
      }
    });
  };

  const renderAssetEditor = (
    row: CelebrationReadinessRecord,
    assetType: 'birthday_card' | 'work_anniversary_card'
  ) => {
    const asset = assetType === 'birthday_card' ? row.birthdayCard : row.anniversaryCard;
    const key = `${row.employeeId}:${assetType}`;
    const isBusy = pendingAssetKey === key;
    const title = assetType === 'birthday_card' ? 'Birthday card' : 'Anniversary card';

    return (
      <section className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
              Upload JPG, PNG, or WebP card image.
            </p>
          </div>
          <StatusPill
            complete={Boolean(asset)}
            completeLabel="Uploaded"
            missingLabel="Missing"
          />
        </div>

        {asset ? (
          <a
            href={asset.fileUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 block overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] no-underline"
            aria-label={`Open ${title.toLowerCase()} for ${row.displayName}`}
          >
            <span
              className="block h-56 w-full bg-cover bg-center"
              style={{ backgroundImage: `url(${asset.fileUrl})` }}
            />
          </a>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-10 text-center text-sm text-[color:var(--text-muted)]">
            No {title.toLowerCase()} uploaded yet.
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="btn-primary cursor-pointer">
            {isBusy ? 'Uploading...' : asset ? 'Replace image' : 'Upload image'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              disabled={isBusy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';

                if (file) {
                  uploadCelebrationAsset(row.employeeId, assetType, file);
                }
              }}
            />
          </label>
          {asset ? (
            <>
              <a
                href={asset.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary no-underline"
              >
                Preview
              </a>
              <button
                type="button"
                className="btn-secondary text-rose-700"
                disabled={isBusy}
                onClick={() => {
                  removeCelebrationAsset(row.employeeId, assetType);
                }}
              >
                Remove
              </button>
            </>
          ) : null}
        </div>
      </section>
    );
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
      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Today birthdays"
          value={String(data.today.length)}
          hint="Employees with birthdays today."
          tone="brand"
        />
        <StatCard
          label="Today anniversaries"
          value={String(data.anniversariesToday.length)}
          hint="Employees completing work milestones today."
          tone="success"
        />
        <StatCard
          label="Upcoming birthdays"
          value={String(data.upcoming.length)}
          hint="Birthdays inside the look-ahead window."
          tone="neutral"
        />
        <StatCard
          label="Upcoming anniversaries"
          value={String(data.anniversariesUpcoming.length)}
          hint={`${String(data.settings.upcomingDays)} day look-ahead window.`}
          tone="warning"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="Today's celebrations"
          description="Birthdays and work anniversaries happening today."
        >
          <CelebrationRows
            rows={todayCelebrations}
            emptyText="No birthdays or work anniversaries today."
          />
        </SectionCard>

        <SectionCard
          title="Upcoming celebrations"
          description="Upcoming birthdays and work anniversaries in the configured window."
        >
          <CelebrationRows
            rows={upcomingCelebrations}
            emptyText="No upcoming birthdays or work anniversaries in this window."
          />
        </SectionCard>
      </div>

      <SectionCard
        title="Celebration Settings"
        description="Control how celebrations appear in ESS and whether automated greetings are generated."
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
            Enable celebrations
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
        title="Employee celebration readiness"
        description="Track profile photos, DOB, join dates, and uploaded birthday or anniversary card images."
      >
        <div className="filter-bar">
          <label className="grid min-w-[16rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
            Search
            <input
              value={employeeSearch}
              onChange={(event) => {
                setEmployeeSearch(event.target.value);
              }}
              placeholder="Name, code, department, job title"
              className="control-input"
            />
          </label>
          <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
            Department
            <select
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
              }}
              className="control-input"
            >
              <option value="">All departments</option>
              {filters.departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
            Office
            <select
              value={office}
              onChange={(event) => {
                setOffice(event.target.value);
              }}
              className="control-input"
            >
              <option value="">All offices</option>
              {filters.offices.map((officeName) => (
                <option key={officeName} value={officeName}>
                  {officeName}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-[12rem] flex-1 gap-1 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-muted)]">
            Job title
            <select
              value={jobTitle}
              onChange={(event) => {
                setJobTitle(event.target.value);
              }}
              className="control-input"
            >
              <option value="">All job titles</option>
              {filters.jobTitles.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn-secondary" disabled={isPending} onClick={refreshBirthdays}>
            Apply filters
          </button>
        </div>

        <div className="mt-5">
          <ReadinessRows
            rows={filteredReadinessRows}
            onView={setSelectedReadiness}
          />
        </div>
        {message ? <p className="mt-4 text-sm text-emerald-700">{message}</p> : null}
        {error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
      </SectionCard>

      {selectedReadiness ? (
        <>
          <button
            type="button"
            aria-label="Close celebration detail drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              setSelectedReadiness(null);
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] pb-4">
              <div className="min-w-0">
                <p className="section-label">Celebration detail</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
                  {selectedReadiness.displayName}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {[selectedReadiness.jobTitle, selectedReadiness.department?.name, selectedReadiness.office]
                    .filter(Boolean)
                    .join(' / ') || 'Work context not set'}
                </p>
                {selectedReadiness.employeeCode ? (
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    {selectedReadiness.employeeCode}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--border)] bg-white text-xl text-slate-500"
                aria-label="Close celebration detail"
                onClick={() => {
                  setSelectedReadiness(null);
                }}
              >
                x
              </button>
            </div>

            <div className="mt-5 grid gap-3">
              <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                <p className="text-sm font-semibold text-slate-900">Profile readiness</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <StatusPill
                    complete={selectedReadiness.hasProfilePhoto}
                    completeLabel="Photo added"
                    missingLabel="Missing photo"
                  />
                  <StatusPill
                    complete={selectedReadiness.hasBirthday}
                    completeLabel="DOB added"
                    missingLabel="Missing DOB"
                  />
                  <StatusPill
                    complete={selectedReadiness.hasJoinDate}
                    completeLabel="Join date added"
                    missingLabel="Missing join date"
                  />
                </div>
              </div>
              {renderAssetEditor(selectedReadiness, 'birthday_card')}
              {renderAssetEditor(selectedReadiness, 'work_anniversary_card')}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
