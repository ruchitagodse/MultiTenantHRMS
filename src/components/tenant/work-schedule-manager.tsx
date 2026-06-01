'use client';

import { useEffect, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import {
  DEFAULT_TIMEZONE,
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';

type WorkScheduleDay = {
  id: string;
  dayOfWeek: string;
  label: string;
  enabled: boolean;
  dailyMinutes: number | null;
  dailyHoursLabel: string;
  startTime: string | null;
  endTime: string | null;
};

type WorkSchedule = {
  id: string;
  tenantId: string;
  name: string;
  effectiveFrom: string;
  timezone: string;
  standardHoursPerDayMinutes: number;
  standardHoursPerDayLabel: string;
  scheduleType: 'duration_based' | 'clock_based';
  isDefault: boolean;
  status: 'active' | 'archived';
  activeDayCount: number;
  totalWeeklyMinutes: number;
  totalWeeklyHoursLabel: string;
  saturdayPattern: string;
  occurrenceRules: Array<{
    id: string;
    dayOfWeek: string;
    label: string;
    occurrenceNumber: number;
    enabled: boolean;
  }>;
  createdAt: string;
  updatedAt: string;
  days: WorkScheduleDay[];
};

type WorkScheduleDayFormState = {
  dayOfWeek: string;
  label: string;
  enabled: boolean;
  dailyMinutes: number;
  startTime: string;
  endTime: string;
};

type WorkScheduleFormState = {
  name: string;
  effectiveFrom: string;
  timezone: string;
  standardHoursPerDayMinutes: number;
  scheduleType: 'duration_based' | 'clock_based';
  isDefault: boolean;
  saturdayPattern:
    | 'all_off'
    | 'all_working'
    | 'first_third_fifth'
    | 'second_fourth'
    | 'second_fourth_fifth';
  days: WorkScheduleDayFormState[];
};

const WEEKDAY_OPTIONS = [
  { dayOfWeek: 'monday', label: 'Monday' },
  { dayOfWeek: 'tuesday', label: 'Tuesday' },
  { dayOfWeek: 'wednesday', label: 'Wednesday' },
  { dayOfWeek: 'thursday', label: 'Thursday' },
  { dayOfWeek: 'friday', label: 'Friday' },
  { dayOfWeek: 'saturday', label: 'Saturday' },
  { dayOfWeek: 'sunday', label: 'Sunday' }
] as const;

const buildDefaultDays = (): WorkScheduleDayFormState[] =>
  WEEKDAY_OPTIONS.map((day, index) => ({
    dayOfWeek: day.dayOfWeek,
    label: day.label,
    enabled: index < 5,
    dailyMinutes: index === 4 ? 420 : 480,
    startTime: '09:00',
    endTime: index === 4 ? '16:00' : '17:00'
  }));

const DEFAULT_FORM_STATE: WorkScheduleFormState = {
  name: '',
  effectiveFrom: new Date().toISOString().slice(0, 10),
  timezone: DEFAULT_TIMEZONE,
  standardHoursPerDayMinutes: 480,
  scheduleType: 'duration_based',
  isDefault: false,
  saturdayPattern: 'all_off',
  days: buildDefaultDays()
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

const minutesToDisplay = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${hours}h ${remainder.toString().padStart(2, '0')}m`;
};

const parseTimeToMinutes = (value: string) => {
  const [hours, minutes] = value.split(':').map((part) => Number(part));

  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return 0;
  }

  return hours * 60 + minutes;
};

const deriveDailyMinutes = (
  scheduleType: WorkScheduleFormState['scheduleType'],
  day: WorkScheduleDayFormState
) => {
  if (!day.enabled) {
    return 0;
  }

  if (scheduleType === 'duration_based') {
    return day.dailyMinutes;
  }

  const startMinutes = parseTimeToMinutes(day.startTime);
  const endMinutes = parseTimeToMinutes(day.endTime);
  return endMinutes > startMinutes ? endMinutes - startMinutes : 0;
};

const deriveWeeklyMinutes = (
  scheduleType: WorkScheduleFormState['scheduleType'],
  days: WorkScheduleDayFormState[]
) => days.reduce((sum, day) => sum + deriveDailyMinutes(scheduleType, day), 0);

const isSaturdayEnabledForPattern = (
  pattern: WorkScheduleFormState['saturdayPattern']
) => pattern === 'all_working' || pattern === 'first_third_fifth';

const buildOccurrenceRules = (pattern: WorkScheduleFormState['saturdayPattern']) => {
  switch (pattern) {
    case 'all_off':
    case 'all_working':
      return [];
    case 'first_third_fifth':
      return [
        { dayOfWeek: 'saturday', occurrenceNumber: 2, enabled: false },
        { dayOfWeek: 'saturday', occurrenceNumber: 4, enabled: false }
      ];
    case 'second_fourth':
      return [
        { dayOfWeek: 'saturday', occurrenceNumber: 2, enabled: true },
        { dayOfWeek: 'saturday', occurrenceNumber: 4, enabled: true }
      ];
    case 'second_fourth_fifth':
      return [
        { dayOfWeek: 'saturday', occurrenceNumber: 2, enabled: true },
        { dayOfWeek: 'saturday', occurrenceNumber: 4, enabled: true },
        { dayOfWeek: 'saturday', occurrenceNumber: 5, enabled: true }
      ];
  }
};

const toSaturdayPattern = (
  value: string
): WorkScheduleFormState['saturdayPattern'] => {
  if (
    value === 'all_working' ||
    value === 'first_third_fifth' ||
    value === 'second_fourth' ||
    value === 'second_fourth_fifth'
  ) {
    return value;
  }

  return 'all_off';
};

const deriveSaturdayPatternFromSchedule = (
  schedule: Pick<WorkSchedule, 'saturdayPattern' | 'days' | 'occurrenceRules'>
): WorkScheduleFormState['saturdayPattern'] => {
  const saturday = schedule.days.find((day) => day.dayOfWeek === 'saturday');
  const saturdayEnabled = saturday?.enabled ?? false;
  const saturdayOccurrences = schedule.occurrenceRules
    .filter((rule) => rule.dayOfWeek === 'saturday')
    .map((rule) => ({
      occurrenceNumber: rule.occurrenceNumber,
      enabled: rule.enabled
    }));

  const enabledOccurrences = saturdayOccurrences
    .filter((rule) => rule.enabled)
    .map((rule) => rule.occurrenceNumber)
    .sort((left, right) => left - right)
    .join(',');
  const disabledOccurrences = saturdayOccurrences
    .filter((rule) => !rule.enabled)
    .map((rule) => rule.occurrenceNumber)
    .sort((left, right) => left - right)
    .join(',');

  if (!saturdayOccurrences.length) {
    return saturdayEnabled ? 'all_working' : 'all_off';
  }

  if (saturdayEnabled && disabledOccurrences === '2,4') {
    return 'first_third_fifth';
  }

  if (saturdayEnabled && enabledOccurrences === '2,4') {
    return 'second_fourth';
  }

  if (saturdayEnabled && enabledOccurrences === '2,4,5') {
    return 'second_fourth_fifth';
  }

  if (!saturdayEnabled && enabledOccurrences === '2,4') {
    return 'second_fourth';
  }

  if (!saturdayEnabled && enabledOccurrences === '2,4,5') {
    return 'second_fourth_fifth';
  }

  return toSaturdayPattern(schedule.saturdayPattern);
};

const formatSaturdayPatternLabel = (
  pattern: WorkScheduleFormState['saturdayPattern']
) => {
  switch (pattern) {
    case 'all_working':
      return 'All Saturdays working';
    case 'first_third_fifth':
      return '1st / 3rd / 5th working';
    case 'second_fourth':
      return '2nd / 4th working';
    case 'second_fourth_fifth':
      return '2nd / 4th / 5th working';
    default:
      return 'All Saturdays off';
  }
};

export function WorkScheduleManager({ initialWorkSchedules }: { initialWorkSchedules?: WorkSchedule[] }) {
  const [workSchedules, setWorkSchedules] = useState<WorkSchedule[]>(
    (initialWorkSchedules ?? []).map((schedule) => ({
      ...schedule,
      timezone: normalizeTimezone(schedule.timezone) ?? DEFAULT_TIMEZONE
    }))
  );
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<WorkSchedule | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [formState, setFormState] = useState<WorkScheduleFormState>(DEFAULT_FORM_STATE);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadWorkSchedules = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ workSchedules: WorkSchedule[] }>(
          '/api/tenant/work-schedules'
        );
        setWorkSchedules(
          response.workSchedules.map((schedule) => ({
            ...schedule,
            timezone: normalizeTimezone(schedule.timezone) ?? DEFAULT_TIMEZONE
          }))
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load work schedules'
        );
      }
    });
  };

  useEffect(() => {
    if (initialWorkSchedules) {
      return;
    }

    loadWorkSchedules();
  }, [initialWorkSchedules]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const visibleSchedules = workSchedules.filter((schedule) => {
    if (!search.trim()) {
      return true;
    }

    const term = search.trim().toLowerCase();
    return schedule.name.toLowerCase().includes(term);
  });

  const activeSchedules = workSchedules.filter((schedule) => schedule.status === 'active');
  const defaultSchedule = activeSchedules.find((schedule) => schedule.isDefault);
  const workingDayCount = formState.days.filter((day) => day.enabled).length;
  const weeklyMinutes = deriveWeeklyMinutes(formState.scheduleType, formState.days);
  const scheduleTypeLabel =
    formState.scheduleType === 'duration_based' ? 'Duration-based' : 'Clock-based';
  const saturdayPatternLabel = formatSaturdayPatternLabel(formState.saturdayPattern);

  const resetForm = () => {
    setEditingScheduleId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingScheduleId(null);
    setFormState(DEFAULT_FORM_STATE);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const startEdit = (schedule: WorkSchedule) => {
    setEditingScheduleId(schedule.id);
    setFormState({
      name: schedule.name,
      effectiveFrom: schedule.effectiveFrom.slice(0, 10),
      timezone: normalizeTimezone(schedule.timezone) ?? DEFAULT_TIMEZONE,
      standardHoursPerDayMinutes: schedule.standardHoursPerDayMinutes,
      scheduleType: schedule.scheduleType,
      isDefault: schedule.isDefault,
      saturdayPattern: deriveSaturdayPatternFromSchedule(schedule),
      days: schedule.days.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        label: day.label,
        enabled: day.enabled,
        dailyMinutes: day.dailyMinutes ?? schedule.standardHoursPerDayMinutes,
        startTime: day.startTime ?? '09:00',
        endTime: day.endTime ?? '17:00'
      }))
    });
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const updateDay = (
    dayOfWeek: string,
    nextValues: Partial<Omit<WorkScheduleDayFormState, 'dayOfWeek' | 'label'>>
  ) => {
    setFormState((current) => ({
      ...current,
      days: current.days.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...nextValues } : day
      )
    }));
  };

  const saveSchedule = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const saturdayEnabled = isSaturdayEnabledForPattern(formState.saturdayPattern);
        const payload = {
          name: formState.name,
          effectiveFrom: formState.effectiveFrom,
          timezone: formState.timezone,
          standardHoursPerDayMinutes: formState.standardHoursPerDayMinutes,
          scheduleType: formState.scheduleType,
          isDefault: formState.isDefault,
          occurrenceRules: buildOccurrenceRules(formState.saturdayPattern),
          days: formState.days.map((day) => ({
            dayOfWeek: day.dayOfWeek,
            enabled:
              day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled,
            dailyMinutes:
              (day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled)
                ? day.dailyMinutes
                : null,
            startTime:
              formState.scheduleType === 'clock_based' &&
              (day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled)
                ? day.startTime
                : null,
            endTime:
              formState.scheduleType === 'clock_based' &&
              (day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled)
                ? day.endTime
                : null
          }))
        };

        if (editingScheduleId) {
          await requestJson<{ workSchedule: WorkSchedule }>(
            `/api/tenant/work-schedules/${editingScheduleId}`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload)
            }
          );
          setStatusMessage('Work schedule updated.');
        } else {
          await requestJson<{ workSchedule: WorkSchedule }>('/api/tenant/work-schedules', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Work schedule created.');
        }

        resetForm();
        loadWorkSchedules();
      } catch (saveError) {
        setError(
          saveError instanceof Error ? saveError.message : 'Unable to save work schedule'
        );
      }
    });
  };

  const archiveSchedule = (schedule: WorkSchedule) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ workSchedule: WorkSchedule }>(
          `/api/tenant/work-schedules/${schedule.id}`,
          { method: 'DELETE' }
        );
        setStatusMessage(`Work schedule "${schedule.name}" archived.`);
        if (editingScheduleId === schedule.id) {
          resetForm();
        }
        loadWorkSchedules();
      } catch (archiveError) {
        setError(
          archiveError instanceof Error ? archiveError.message : 'Unable to archive work schedule'
        );
      }
    });
  };

  const openArchiveModal = (schedule: WorkSchedule) => {
    setArchiveTarget(schedule);
    setStatusMessage(null);
    setError(null);
  };

  const closeArchiveModal = () => {
    if (pending) {
      return;
    }
    setArchiveTarget(null);
  };

  const confirmArchiveSchedule = () => {
    if (!archiveTarget) {
      return;
    }
    const target = archiveTarget;
    setArchiveTarget(null);
    archiveSchedule(target);
  };

  const makeDefault = (schedule: WorkSchedule) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ workSchedule: WorkSchedule }>(
          `/api/tenant/work-schedules/${schedule.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ action: 'set_default' })
          }
        );
        setStatusMessage(`"${schedule.name}" is now the default work schedule.`);
        loadWorkSchedules();
      } catch (defaultError) {
        setError(
          defaultError instanceof Error
            ? defaultError.message
            : 'Unable to change the default work schedule'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total schedules"
          value={workSchedules.length}
          hint="All reusable work-schedule templates in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active"
          value={activeSchedules.length}
          hint="Work schedules currently available to use."
          tone="success"
        />
        <StatCard
          label="Default"
          value={defaultSchedule?.name ?? 'Not set'}
          hint="Only one active work schedule can be the default."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadWorkSchedules} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add work schedule
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Work schedule list">
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="control-input min-w-[16rem]">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search work schedules"
              />
            </div>
          </div>

          <div className="grid gap-4">
            {visibleSchedules.length === 0 ? (
              <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No work schedules match the current search.
              </div>
            ) : (
              visibleSchedules.map((schedule) => (
                <article key={schedule.id} className="surface-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xl font-semibold text-slate-900">{schedule.name}</h3>
                        {schedule.isDefault ? <span className="status-pill-brand">Default</span> : null}
                        <span
                          className={
                            schedule.status === 'active'
                              ? 'status-pill-success'
                              : 'status-pill-neutral'
                          }
                        >
                          {schedule.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {schedule.scheduleType === 'duration_based'
                          ? 'Duration-based schedule'
                          : 'Clock-based schedule'}{' '}
                        Effective {formatDisplayDate(schedule.effectiveFrom)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!schedule.isDefault && schedule.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => makeDefault(schedule)}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          Set Default
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => startEdit(schedule)}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Edit
                      </button>
                      {schedule.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => openArchiveModal(schedule)}
                          className="btn-accent !rounded-full !px-4 !py-2"
                        >
                          Archive
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Timezone
                      </p>
                      <p className="mt-2 text-sm text-slate-900">{schedule.timezone}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Standard hours/day
                      </p>
                      <p className="mt-2 text-sm text-slate-900">
                        {schedule.standardHoursPerDayLabel}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Working days
                      </p>
                      <p className="mt-2 text-sm text-slate-900">{schedule.activeDayCount}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Weekly total
                      </p>
                      <p className="mt-2 text-sm text-slate-900">{schedule.totalWeeklyHoursLabel}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Saturday pattern
                      </p>
                      <p className="mt-2 text-sm text-slate-900">{schedule.saturdayPattern}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                        Updated
                      </p>
                      <p className="mt-2 text-sm text-slate-900">
                        {formatDisplayDate(schedule.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    {schedule.days.map((day) => (
                      <div key={day.id} className="rounded-2xl border border-[color:var(--border-soft)] p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-slate-900">{day.label}</p>
                          <span
                            className={day.enabled ? 'status-pill-success' : 'status-pill-neutral'}
                          >
                            {day.enabled ? 'On' : 'Off'}
                          </span>
                        </div>
                        <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                          {day.enabled
                            ? schedule.scheduleType === 'duration_based'
                              ? day.dailyHoursLabel
                              : `${day.startTime} - ${day.endTime}`
                            : 'No working hours'}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </SectionCard>

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive work schedule"
        message={
          archiveTarget
            ? (
                <>
                  This will archive{' '}
                  <strong className="text-slate-900">{archiveTarget.name}</strong>. Archived
                  schedules cannot be used for new assignments.
                </>
              )
            : ''
        }
        confirmLabel={pending ? 'Archiving...' : 'Archive schedule'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={confirmArchiveSchedule}
        onCancel={closeArchiveModal}
      />

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close work schedule drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Work schedule details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingScheduleId ? 'Update work schedule' : 'Add work schedule'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Add a reusable work schedule, choose how time is tracked, and set the working days.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-3xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Schedule mode
                  </p>
                  <p className="mt-3 text-lg font-semibold text-slate-900">{scheduleTypeLabel}</p>
                </div>
                <div className="rounded-3xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Weekly total
                  </p>
                  <p className="mt-3 text-lg font-semibold text-slate-900">
                    {minutesToDisplay(weeklyMinutes)}
                  </p>
                </div>
                <div className="rounded-3xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Working days
                  </p>
                  <p className="mt-3 text-lg font-semibold text-slate-900">{workingDayCount}</p>
                </div>
                <div className="rounded-3xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    Saturday rule
                  </p>
                  <p className="mt-3 text-lg font-semibold text-slate-900">{saturdayPatternLabel}</p>
                </div>
              </div>

              <section className="surface-card p-5">
                <p className="section-label">Basics</p>
                <div className="mt-4 grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>Schedule name</FormLabel>
                    <input
                      value={formState.name}
                      onChange={(event) =>
                        setFormState((current) => ({ ...current, name: event.target.value }))
                      }
                      className="control-input"
                      placeholder="Mon-Fri, Duration 40h/week"
                    />
                  </label>

                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Effective from</FormLabel>
                      <input
                        type="date"
                        value={formState.effectiveFrom}
                        onChange={(event) =>
                          setFormState((current) => ({
                            ...current,
                            effectiveFrom: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Timezone</FormLabel>
                      <select
                        value={formState.timezone}
                        onChange={(event) =>
                          setFormState((current) => ({
                            ...current,
                            timezone: event.target.value
                          }))
                        }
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

                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:max-w-xs">
                    <FormLabel required>Standard hours/day</FormLabel>
                    <input
                      type="number"
                      min={30}
                      step={30}
                      value={formState.standardHoursPerDayMinutes}
                      onChange={(event) =>
                        setFormState((current) => ({
                          ...current,
                          standardHoursPerDayMinutes: Number(event.target.value || 0)
                        }))
                      }
                      className="control-input"
                    />
                  </label>
                </div>
              </section>

              <section className="surface-card p-5">
                <p className="section-label">Tracking Model</p>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((current) => ({
                        ...current,
                        scheduleType: 'duration_based'
                      }))
                    }
                    className={
                      formState.scheduleType === 'duration_based'
                        ? 'surface-card border-[color:var(--brand)] px-4 py-4 text-left shadow-sm'
                        : 'surface-muted px-4 py-4 text-left'
                    }
                  >
                    <p className="text-sm font-semibold text-slate-900">Duration-based</p>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Track paid working time by total minutes per day.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((current) => ({
                        ...current,
                        scheduleType: 'clock_based'
                      }))
                    }
                    className={
                      formState.scheduleType === 'clock_based'
                        ? 'surface-card border-[color:var(--brand)] px-4 py-4 text-left shadow-sm'
                        : 'surface-muted px-4 py-4 text-left'
                    }
                  >
                    <p className="text-sm font-semibold text-slate-900">Clock-based</p>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Track paid time using fixed start and end times for each day.
                    </p>
                  </button>
                </div>
              </section>

              <section className="surface-card p-5">
                <p className="section-label">Rules</p>
                <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Saturday pattern</FormLabel>
                    <select
                      value={formState.saturdayPattern}
                      onChange={(event) =>
                        setFormState((current) => ({
                          ...current,
                          saturdayPattern: event.target.value as WorkScheduleFormState['saturdayPattern'],
                          days: current.days.map((day) =>
                            day.dayOfWeek === 'saturday'
                              ? {
                                  ...day,
                                  enabled: isSaturdayEnabledForPattern(
                                    event.target.value as WorkScheduleFormState['saturdayPattern']
                                  )
                                }
                              : day
                          )
                        }))
                      }
                      className="control-input"
                    >
                      <option value="all_off">All Saturdays off</option>
                      <option value="all_working">All Saturdays working</option>
                      <option value="first_third_fifth">1st / 3rd / 5th Saturday working</option>
                      <option value="second_fourth">2nd / 4th Saturday working</option>
                      <option value="second_fourth_fifth">2nd / 4th / 5th Saturday working</option>
                    </select>
                  </label>

                  <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border-soft)] px-4 py-3 text-sm font-semibold text-slate-900">
                    <input
                      type="checkbox"
                      checked={formState.isDefault}
                      onChange={(event) =>
                        setFormState((current) => ({ ...current, isDefault: event.target.checked }))
                      }
                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                    />
                    Mark as default work schedule
                  </label>
                </div>
              </section>

              <section className="surface-muted p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="section-label">Working Days</p>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      Turn each day on or off, then define minutes or fixed time windows.
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    Weekly total: {minutesToDisplay(weeklyMinutes)}
                  </p>
                </div>

                <div className="mt-5 space-y-3">
                  {formState.days.map((day) => (
                    <div
                      key={day.dayOfWeek}
                      className="rounded-2xl border border-[color:var(--border-soft)] bg-white p-4"
                    >
                      <div className="grid gap-3 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] md:items-end">
                        <div className="space-y-2">
                          <label className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={day.enabled}
                              onChange={(event) =>
                                updateDay(day.dayOfWeek, { enabled: event.target.checked })
                              }
                              className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                            />
                            <span className="text-sm font-semibold text-slate-900">{day.label}</span>
                          </label>
                          <p className="text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                            {day.enabled
                              ? formState.scheduleType === 'duration_based'
                                ? minutesToDisplay(deriveDailyMinutes(formState.scheduleType, day))
                                : `${day.startTime} - ${day.endTime}`
                              : 'Off day'}
                          </p>
                        </div>

                        {formState.scheduleType === 'duration_based' ? (
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)] md:max-w-xs">
                            <FormLabel>Minutes</FormLabel>
                            <input
                              type="number"
                              min={30}
                              step={30}
                              disabled={!day.enabled}
                              value={day.dailyMinutes}
                              onChange={(event) =>
                                updateDay(day.dayOfWeek, {
                                  dailyMinutes: Number(event.target.value || 0)
                                })
                              }
                              className="control-input"
                            />
                          </label>
                        ) : (
                          <div className="grid gap-3 md:grid-cols-2">
                            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                              <FormLabel>Start</FormLabel>
                              <input
                                type="time"
                                disabled={!day.enabled}
                                value={day.startTime}
                                onChange={(event) =>
                                  updateDay(day.dayOfWeek, { startTime: event.target.value })
                                }
                                className="control-input"
                              />
                            </label>
                            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                              <FormLabel>End</FormLabel>
                              <input
                                type="time"
                                disabled={!day.enabled}
                                value={day.endTime}
                                onChange={(event) =>
                                  updateDay(day.dayOfWeek, { endTime: event.target.value })
                                }
                                className="control-input"
                              />
                            </label>
                          </div>
                        )}

                        <div className="flex items-center justify-end">
                          <span className={day.enabled ? 'status-pill-success' : 'status-pill-neutral'}>
                            {day.enabled ? 'Working' : 'Off'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveSchedule}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending
                    ? 'Saving...'
                    : editingScheduleId
                      ? 'Update work schedule'
                      : 'Create work schedule'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Cancel
                </button>
              </div>

              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
