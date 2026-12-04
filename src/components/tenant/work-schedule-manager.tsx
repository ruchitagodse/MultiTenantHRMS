'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useEffect, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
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
  fullDayMinimumMinutes: number | null;
  fullDayMinimumLabel: string | null;
  halfDayMinimumMinutes: number | null;
  halfDayMinimumLabel: string | null;
  inheritsScheduleThresholds: boolean;
  resolvedFullDayMinimumMinutes: number;
  resolvedFullDayMinimumLabel: string;
  resolvedHalfDayMinimumMinutes: number;
  resolvedHalfDayMinimumLabel: string;
  breaks: WorkScheduleDayBreak[];
};

type WorkScheduleDayBreak = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  durationLabel: string;
  sortOrder: number;
  autoApplyOnLogout: boolean;
};

type WorkSchedule = {
  id: string;
  tenantId: string;
  name: string;
  effectiveFrom: string;
  timezone: string;
  standardHoursPerDayMinutes: number;
  standardHoursPerDayLabel: string;
  fullDayMinimumMinutes: number;
  fullDayMinimumLabel: string;
  halfDayMinimumMinutes: number;
  halfDayMinimumLabel: string;
  scheduleType: 'duration_based' | 'clock_based';
  lateMarkEnabled?: boolean;
  lateMarkGraceMinutes?: number | null;
  logoutGraceMinutes?: number | null;
  allowedLateMarksPerMonth?: number | null;
  lateMarkPenaltyMode?: 'lop' | 'lop_half_day' | null;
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

type WorkScheduleStatusAction = 'archive' | 'restore';
type WorkScheduleStatusTarget = {
  schedule: WorkSchedule;
  action: WorkScheduleStatusAction;
};
type WorkScheduleLoadingState =
  | { action: 'refresh' | 'save'; scheduleId?: undefined }
  | { action: 'set_default' | 'archive' | 'restore'; scheduleId: string }
  | null;

type WorkScheduleDayFormState = {
  dayOfWeek: string;
  label: string;
  enabled: boolean;
  dailyMinutes: number;
  startTime: string;
  endTime: string;
  useCustomThresholds: boolean;
  fullDayMinimumMinutes: number;
  halfDayMinimumMinutes: number;
  breaks: WorkScheduleDayBreakFormState[];
};

type WorkScheduleDayBreakFormState = {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  autoApplyOnLogout: boolean;
};

type WorkScheduleFormState = {
  name: string;
  effectiveFrom: string;
  timezone: string;
  standardHoursPerDayMinutes: number;
  fullDayMinimumMinutes: number;
  halfDayMinimumMinutes: number;
  scheduleType: 'duration_based' | 'clock_based';
  lateMarkEnabled: boolean;
  lateMarkGraceMinutes: number;
  logoutGraceMinutes: number;
  allowedLateMarksPerMonth: number;
  lateMarkPenaltyMode: 'lop' | 'lop_half_day';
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
    endTime: index === 4 ? '16:00' : '17:00',
    useCustomThresholds: false,
    fullDayMinimumMinutes: 420,
    halfDayMinimumMinutes: 240,
    breaks: []
  }));

const DEFAULT_FORM_STATE: WorkScheduleFormState = {
  name: '',
  effectiveFrom: new Date().toISOString().slice(0, 10),
  timezone: DEFAULT_TIMEZONE,
  standardHoursPerDayMinutes: 480,
  fullDayMinimumMinutes: 420,
  halfDayMinimumMinutes: 240,
  scheduleType: 'duration_based',
  lateMarkEnabled: false,
  lateMarkGraceMinutes: 30,
  logoutGraceMinutes: 15,
  allowedLateMarksPerMonth: 3,
  lateMarkPenaltyMode: 'lop',
  isDefault: false,
  saturdayPattern: 'all_off',
  days: buildDefaultDays()
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const text = await response.text();
  const data = text ? (JSON.parse(text) as { error?: { message?: string } }) : null;

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const minutesToDisplay = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${String(hours)}h ${remainder.toString().padStart(2, '0')}m`;
};

const parseTimeToMinutes = (value: string) => {
  const [hours, minutes] = value.split(':').map((part) => Number(part));

  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return 0;
  }

  return hours * 60 + minutes;
};

const deriveBreakMinutes = (workBreak: Pick<WorkScheduleDayBreakFormState, 'startTime' | 'endTime'>) => {
  const startMinutes = parseTimeToMinutes(workBreak.startTime);
  const endMinutes = parseTimeToMinutes(workBreak.endTime);
  return endMinutes > startMinutes ? endMinutes - startMinutes : 0;
};

const createDefaultBreak = (sortOrder: number): WorkScheduleDayBreakFormState => ({
  id: `new-${Date.now().toString()}-${sortOrder.toString()}`,
  name: sortOrder === 0 ? 'Lunch' : `Break ${String(sortOrder + 1)}`,
  startTime: '13:00',
  endTime: '14:00',
  autoApplyOnLogout: true
});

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
  const breakMinutes = day.breaks.reduce(
    (sum, workBreak) => sum + deriveBreakMinutes(workBreak),
    0
  );
  return endMinutes > startMinutes ? Math.max(0, endMinutes - startMinutes - breakMinutes) : 0;
};

const deriveWeeklyMinutes = (
  scheduleType: WorkScheduleFormState['scheduleType'],
  days: WorkScheduleDayFormState[]
) => days.reduce((sum, day) => sum + deriveDailyMinutes(scheduleType, day), 0);

const isSaturdayEnabledForPattern = (
  pattern: WorkScheduleFormState['saturdayPattern']
) =>
  pattern === 'all_working' ||
  pattern === 'first_third_fifth' ||
  pattern === 'second_fourth' ||
  pattern === 'second_fourth_fifth';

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

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

export function WorkScheduleManager({ initialWorkSchedules }: { initialWorkSchedules?: WorkSchedule[] }) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [workSchedules, setWorkSchedules] = useState<WorkSchedule[]>(
    (initialWorkSchedules ?? []).map((schedule) => ({
      ...schedule,
      timezone: normalizeTimezone(schedule.timezone)
    }))
  );
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<WorkScheduleStatusTarget | null>(null);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [formState, setFormState] = useState<WorkScheduleFormState>(DEFAULT_FORM_STATE);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingState, setLoadingState] = useState<WorkScheduleLoadingState>(null);
  const [pending, startTransition] = useTransition();

  const loadWorkSchedules = (showSpinner = true) => {
    if (showSpinner) {
      setLoadingState({ action: 'refresh' });
    }
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ workSchedules: WorkSchedule[] }>(
          '/api/tenant/work-schedules'
        );
        setWorkSchedules(
          response.workSchedules.map((schedule) => ({
            ...schedule,
            timezone: normalizeTimezone(schedule.timezone)
          }))
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load work schedules'
        );
      } finally {
        if (showSpinner) {
          setLoadingState(null);
        }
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

    return () => {
      window.clearTimeout(timeoutId);
    };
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
  const lateMarkPolicyEnabled =
    formState.scheduleType === 'clock_based' && formState.lateMarkEnabled;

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
      timezone: normalizeTimezone(schedule.timezone),
      standardHoursPerDayMinutes: schedule.standardHoursPerDayMinutes,
      fullDayMinimumMinutes: schedule.fullDayMinimumMinutes,
      halfDayMinimumMinutes: schedule.halfDayMinimumMinutes,
      scheduleType: schedule.scheduleType,
      lateMarkEnabled: schedule.lateMarkEnabled ?? false,
      lateMarkGraceMinutes: schedule.lateMarkGraceMinutes ?? 30,
      logoutGraceMinutes: schedule.logoutGraceMinutes ?? 15,
      allowedLateMarksPerMonth: schedule.allowedLateMarksPerMonth ?? 3,
      lateMarkPenaltyMode: schedule.lateMarkPenaltyMode ?? 'lop',
      isDefault: schedule.isDefault,
      saturdayPattern: deriveSaturdayPatternFromSchedule(schedule),
      days: schedule.days.map((day) => ({
        dayOfWeek: day.dayOfWeek,
        label: day.label,
        enabled: day.enabled,
        dailyMinutes: day.dailyMinutes ?? schedule.standardHoursPerDayMinutes,
        startTime: day.startTime ?? '09:00',
        endTime: day.endTime ?? '17:00',
        useCustomThresholds: !day.inheritsScheduleThresholds,
        fullDayMinimumMinutes:
          day.fullDayMinimumMinutes ?? schedule.fullDayMinimumMinutes,
        halfDayMinimumMinutes:
          day.halfDayMinimumMinutes ?? schedule.halfDayMinimumMinutes,
        breaks: day.breaks.map((workBreak) => ({
          id: workBreak.id,
          name: workBreak.name,
          startTime: workBreak.startTime,
          endTime: workBreak.endTime,
          autoApplyOnLogout: workBreak.autoApplyOnLogout
        }))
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

  const updateDayBreak = (
    dayOfWeek: string,
    breakId: string,
    nextValues: Partial<Omit<WorkScheduleDayBreakFormState, 'id'>>
  ) => {
    setFormState((current) => ({
      ...current,
      days: current.days.map((day) =>
        day.dayOfWeek === dayOfWeek
          ? {
              ...day,
              breaks: day.breaks.map((workBreak) =>
                workBreak.id === breakId ? { ...workBreak, ...nextValues } : workBreak
              )
            }
          : day
      )
    }));
  };

  const addDayBreak = (dayOfWeek: string) => {
    setFormState((current) => ({
      ...current,
      days: current.days.map((day) =>
        day.dayOfWeek === dayOfWeek
          ? {
              ...day,
              breaks: [...day.breaks, createDefaultBreak(day.breaks.length)]
            }
          : day
      )
    }));
  };

  const removeDayBreak = (dayOfWeek: string, breakId: string) => {
    setFormState((current) => ({
      ...current,
      days: current.days.map((day) =>
        day.dayOfWeek === dayOfWeek
          ? {
              ...day,
              breaks: day.breaks.filter((workBreak) => workBreak.id !== breakId)
            }
          : day
      )
    }));
  };

  const saveSchedule = () => {
    setStatusMessage(null);
    setError(null);
    setLoadingState({ action: 'save' });

    startTransition(async () => {
      try {
        const saturdayEnabled = isSaturdayEnabledForPattern(formState.saturdayPattern);
        const payload = {
          name: formState.name,
          effectiveFrom: formState.effectiveFrom,
          timezone: formState.timezone,
          standardHoursPerDayMinutes: formState.standardHoursPerDayMinutes,
          fullDayMinimumMinutes: formState.fullDayMinimumMinutes,
          halfDayMinimumMinutes: formState.halfDayMinimumMinutes,
          scheduleType: formState.scheduleType,
          lateMarkEnabled:
            formState.scheduleType === 'clock_based' ? formState.lateMarkEnabled : false,
          lateMarkGraceMinutes:
            formState.scheduleType === 'clock_based' && formState.lateMarkEnabled
              ? formState.lateMarkGraceMinutes
              : null,
          logoutGraceMinutes: formState.logoutGraceMinutes,
          allowedLateMarksPerMonth:
            formState.scheduleType === 'clock_based' && formState.lateMarkEnabled
              ? formState.allowedLateMarksPerMonth
              : null,
          lateMarkPenaltyMode:
            formState.scheduleType === 'clock_based' && formState.lateMarkEnabled
              ? formState.lateMarkPenaltyMode
              : null,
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
            fullDayMinimumMinutes:
              (day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled) && day.useCustomThresholds
                ? day.fullDayMinimumMinutes
                : null,
            halfDayMinimumMinutes:
              (day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled) && day.useCustomThresholds
                ? day.halfDayMinimumMinutes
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
                : null,
            breaks:
              (day.dayOfWeek === 'saturday' ? saturdayEnabled : day.enabled)
                ? day.breaks.map((workBreak, index) => ({
                    name: workBreak.name,
                    startTime: workBreak.startTime,
                    endTime: workBreak.endTime,
                    durationMinutes: deriveBreakMinutes(workBreak),
                    sortOrder: index,
                    autoApplyOnLogout: workBreak.autoApplyOnLogout
                  }))
                : []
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
        loadWorkSchedules(false);
      } catch (saveError) {
        setError(
          saveError instanceof Error ? saveError.message : 'Unable to save work schedule'
        );
      } finally {
        setLoadingState(null);
      }
    });
  };

  const changeScheduleStatus = (
    schedule: WorkSchedule,
    action: WorkScheduleStatusAction
  ) => {
    setStatusMessage(null);
    setError(null);
    setLoadingState({ action, scheduleId: schedule.id });

    startTransition(async () => {
      try {
        if (action === 'archive') {
          await requestJson<{ workSchedule: WorkSchedule }>(
            `/api/tenant/work-schedules/${schedule.id}`,
            { method: 'DELETE' }
          );
          setStatusMessage(`Work schedule "${schedule.name}" archived.`);
        } else {
          await requestJson<{ workSchedule: WorkSchedule }>(
            `/api/tenant/work-schedules/${schedule.id}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ action: 'restore' })
            }
          );
          setStatusMessage(`Work schedule "${schedule.name}" restored.`);
        }

        if (editingScheduleId === schedule.id) {
          resetForm();
        }
        loadWorkSchedules(false);
      } catch (statusError) {
        setError(
          statusError instanceof Error
            ? statusError.message
            : action === 'archive'
              ? 'Unable to archive work schedule'
              : 'Unable to restore work schedule'
        );
      } finally {
        setLoadingState(null);
      }
    });
  };

  const openStatusModal = (schedule: WorkSchedule, action: WorkScheduleStatusAction) => {
    setStatusTarget({ schedule, action });
    setStatusMessage(null);
    setError(null);
  };

  const closeStatusModal = () => {
    if (pending || (loadingState?.action === 'archive' || loadingState?.action === 'restore')) {
      return;
    }
    setStatusTarget(null);
  };

  const confirmStatusChange = () => {
    if (!statusTarget) {
      return;
    }
    const target = statusTarget;
    setStatusTarget(null);
    changeScheduleStatus(target.schedule, target.action);
  };

  const makeDefault = (schedule: WorkSchedule) => {
    setStatusMessage(null);
    setError(null);
    setLoadingState({ action: 'set_default', scheduleId: schedule.id });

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
        loadWorkSchedules(false);
      } catch (defaultError) {
        setError(
          defaultError instanceof Error
            ? defaultError.message
            : 'Unable to change the default work schedule'
        );
      } finally {
        setLoadingState(null);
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
        <button
          type="button"
          onClick={() => {
            loadWorkSchedules(true);
          }}
          disabled={Boolean(loadingState)}
          className="btn-secondary inline-flex items-center gap-2"
        >
          {loadingState?.action === 'refresh' ? <InlineSpinner /> : null}
          {loadingState?.action === 'refresh' ? 'Refreshing...' : 'Refresh'}
        </button>
        <button type="button" onClick={openCreateDrawer} disabled={Boolean(loadingState)} className="btn-primary">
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
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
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
                        Effective {formatDisplayDate(schedule.effectiveFrom, '--', dateDisplaySettings)}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="status-pill-neutral">
                          Login grace: {schedule.lateMarkEnabled ? `${String(schedule.lateMarkGraceMinutes ?? 0)} min` : 'Off'}
                        </span>
                        <span className="status-pill-warning">
                          Logout grace: {String(schedule.logoutGraceMinutes ?? 15)} min
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!schedule.isDefault && schedule.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            makeDefault(schedule);
                          }}
                          disabled={Boolean(loadingState)}
                          className="btn-secondary !rounded-full !px-4 !py-2 inline-flex items-center gap-2"
                        >
                          {loadingState?.action === 'set_default' && loadingState.scheduleId === schedule.id ? (
                            <InlineSpinner />
                          ) : null}
                          {loadingState?.action === 'set_default' && loadingState.scheduleId === schedule.id
                            ? 'Setting...'
                            : 'Set Default'}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          startEdit(schedule);
                        }}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Edit
                      </button>
                      {schedule.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            openStatusModal(schedule, 'archive');
                          }}
                          disabled={Boolean(loadingState)}
                          className="btn-accent !rounded-full !px-4 !py-2"
                        >
                          Archive
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            openStatusModal(schedule, 'restore');
                          }}
                          disabled={Boolean(loadingState)}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          Restore
                        </button>
                      )}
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
                        Day count rules
                      </p>
                      <p className="mt-2 text-sm text-slate-900">
                        Full {schedule.fullDayMinimumLabel} / Half {schedule.halfDayMinimumLabel}
                      </p>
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
                        {formatDisplayDate(schedule.updatedAt, '--', dateDisplaySettings)}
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
                              : `${String(day.startTime)} - ${String(day.endTime)} (${day.dailyHoursLabel} net)`
                            : 'No working hours'}
                        </p>
                        {day.enabled && day.breaks.length ? (
                          <div className="mt-3 space-y-1 text-xs text-[color:var(--text-muted)]">
                            {day.breaks.map((workBreak) => (
                              <p key={workBreak.id}>
                                {workBreak.name}: {workBreak.startTime} - {workBreak.endTime}
                                {workBreak.autoApplyOnLogout ? ' · auto logout' : ''}
                              </p>
                            ))}
                          </div>
                        ) : null}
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
        open={Boolean(statusTarget)}
        title={statusTarget?.action === 'restore' ? 'Restore work schedule' : 'Archive work schedule'}
        message={
          statusTarget
            ? (
                <>
                  {statusTarget.action === 'restore' ? (
                    <>
                      This will restore{' '}
                      <strong className="text-slate-900">{statusTarget.schedule.name}</strong> and
                      make it available for new assignments again.
                    </>
                  ) : (
                    <>
                      This will archive{' '}
                      <strong className="text-slate-900">{statusTarget.schedule.name}</strong>. Archived
                      schedules cannot be used for new assignments.
                    </>
                  )}
                </>
              )
            : ''
        }
        confirmLabel={
          loadingState?.action === 'archive' || loadingState?.action === 'restore'
            ? loadingState.action === 'restore'
              ? 'Restoring...'
              : 'Archiving...'
            : statusTarget?.action === 'restore'
              ? 'Restore schedule'
              : 'Archive schedule'
        }
        confirmButtonClassName="btn-primary"
        pending={loadingState?.action === 'archive' || loadingState?.action === 'restore'}
        onConfirm={confirmStatusChange}
        onCancel={closeStatusModal}
      />

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close work schedule drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel xl:max-w-5xl">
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
                      onChange={(event) => {
                        setFormState((current) => ({ ...current, name: event.target.value }));
                      }}
                      className="control-input"
                      placeholder="Mon-Fri, Duration 40h/week"
                    />
                  </label>

                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Effective from</FormLabel>
                      <FormattedDateInput
                                                value={formState.effectiveFrom}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            effectiveFrom: event.target.value
                          }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Timezone</FormLabel>
                      <select
                        value={formState.timezone}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            timezone: event.target.value
                          }));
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

                  <div className="grid gap-4 md:grid-cols-3">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Standard hours/day</FormLabel>
                      <input
                        type="number"
                        min={30}
                        step={30}
                        value={formState.standardHoursPerDayMinutes}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            standardHoursPerDayMinutes: Number(event.target.value || 0)
                          }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Full day if worked at least</FormLabel>
                      <input
                        type="number"
                        min={1}
                        step={30}
                        value={formState.fullDayMinimumMinutes}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            fullDayMinimumMinutes: Number(event.target.value || 0)
                          }));
                        }}
                        className="control-input"
                      />
                      <span className="text-xs text-[color:var(--text-soft)]">
                        Example: 420 minutes means 7h counts as full day.
                      </span>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Half day if worked at least</FormLabel>
                      <input
                        type="number"
                        min={1}
                        step={30}
                        value={formState.halfDayMinimumMinutes}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            halfDayMinimumMinutes: Number(event.target.value || 0)
                          }));
                        }}
                        className="control-input"
                      />
                      <span className="text-xs text-[color:var(--text-soft)]">
                        Below this becomes short day when some work is recorded.
                      </span>
                    </label>
                  </div>
                </div>
              </section>

              <section className="surface-card p-5">
                <p className="section-label">Tracking Model</p>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormState((current) => ({
                        ...current,
                        scheduleType: 'duration_based'
                      }));
                    }}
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
                    onClick={() => {
                      setFormState((current) => ({
                        ...current,
                        scheduleType: 'clock_based'
                      }));
                    }}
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
                      onChange={(event) => {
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
                        }));
                      }}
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
                      onChange={(event) => {
                        setFormState((current) => ({ ...current, isDefault: event.target.checked }));
                      }}
                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                    />
                    Mark as default work schedule
                  </label>
                </div>

                <div className="mt-5 rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Late mark policy</p>
                      <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                        Penalize late marks on the configured count and again on each next matching cycle.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        checked={lateMarkPolicyEnabled}
                        disabled={formState.scheduleType !== 'clock_based'}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            lateMarkEnabled: event.target.checked
                          }));
                        }}
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Enable late mark
                    </label>
                  </div>

                  {formState.scheduleType !== 'clock_based' ? (
                    <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                      Switch this schedule to clock-based tracking to use late mark, because the rule depends on daily start times.
                    </p>
                  ) : null}

                  <div className="mt-4 grid gap-3 md:grid-cols-3">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Grace minutes</FormLabel>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        disabled={!lateMarkPolicyEnabled}
                        value={formState.lateMarkGraceMinutes}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            lateMarkGraceMinutes: Number(event.target.value || 0)
                          }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel required>Allowed late marks</FormLabel>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        disabled={!lateMarkPolicyEnabled}
                        value={formState.allowedLateMarksPerMonth}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            allowedLateMarksPerMonth: Number(event.target.value || 0)
                          }));
                        }}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <FormLabel>Penalty after limit</FormLabel>
                      <select
                        disabled={!lateMarkPolicyEnabled}
                        value={formState.lateMarkPenaltyMode}
                        onChange={(event) => {
                          setFormState((current) => ({
                            ...current,
                            lateMarkPenaltyMode:
                              event.target.value as WorkScheduleFormState['lateMarkPenaltyMode']
                          }));
                        }}
                        className="control-input"
                      >
                        <option value="lop">Mark late day as full-day LOP</option>
                        <option value="lop_half_day">Mark late day as half-day LOP</option>
                      </select>
                    </label>
                  </div>

                  <div className="mt-4 rounded-2xl border border-[color:var(--border)] bg-white p-4">
                    <div className="grid gap-3 md:max-w-sm">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        <FormLabel>Logout grace minutes</FormLabel>
                        <input
                          type="number"
                          min={0}
                          max={1440}
                          step={1}
                          value={formState.logoutGraceMinutes}
                          onChange={(event) => {
                            setFormState((current) => ({
                              ...current,
                              logoutGraceMinutes: Number(event.target.value || 0)
                            }));
                          }}
                          className="control-input"
                        />
                        <span className="text-xs font-normal">
                          Applied when evaluating the scheduled end time.
                        </span>
                      </label>
                    </div>
                  </div>

                  <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                    {lateMarkPolicyEnabled
                      ? `Example: if the limit is ${formState.allowedLateMarksPerMonth}, then the ${formState.allowedLateMarksPerMonth}rd late mark is penalized, then ${String(formState.allowedLateMarksPerMonth * 2)}th, ${String(formState.allowedLateMarksPerMonth * 3)}th, and so on.`
                      : 'Late mark is optional and remains inactive until you enable it for this schedule.'}
                  </p>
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
                              onChange={(event) => {
                                if (day.dayOfWeek !== 'saturday') {
                                  updateDay(day.dayOfWeek, { enabled: event.target.checked });
                                  return;
                                }

                                // Saturday is saved from the Saturday pattern, so the checkbox sets the
                                // pattern too: off means "All Saturdays off", on keeps a partial pattern
                                // (for example 2nd / 4th) or falls back to "All Saturdays working".
                                const checked = event.target.checked;

                                setFormState((current) => {
                                  const nextPattern: WorkScheduleFormState['saturdayPattern'] = checked
                                    ? current.saturdayPattern === 'all_off'
                                      ? 'all_working'
                                      : current.saturdayPattern
                                    : 'all_off';

                                  return {
                                    ...current,
                                    saturdayPattern: nextPattern,
                                    days: current.days.map((formDay) =>
                                      formDay.dayOfWeek === 'saturday'
                                        ? { ...formDay, enabled: checked }
                                        : formDay
                                    )
                                  };
                                });
                              }}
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
                              onChange={(event) => {
                                updateDay(day.dayOfWeek, {
                                  dailyMinutes: Number(event.target.value || 0)
                                });
                              }}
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
                                onChange={(event) => {
                                  updateDay(day.dayOfWeek, { startTime: event.target.value });
                                }}
                                className="control-input"
                              />
                            </label>
                            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                              <FormLabel>End</FormLabel>
                              <input
                                type="time"
                                disabled={!day.enabled}
                                value={day.endTime}
                                onChange={(event) => {
                                  updateDay(day.dayOfWeek, { endTime: event.target.value });
                                }}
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

                      {day.enabled ? (
                        <div className="mt-4 border-t border-[color:var(--border-soft)] pt-4">
                          <div className="rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-slate-900">
                                  Attendance thresholds
                                </p>
                                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                  Inherit the schedule default or define a custom full-day and half-day rule for this weekday.
                                </p>
                              </div>
                              <label className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                                <input
                                  type="checkbox"
                                  checked={day.useCustomThresholds}
                                  onChange={(event) => {
                                    updateDay(day.dayOfWeek, {
                                      useCustomThresholds: event.target.checked,
                                      fullDayMinimumMinutes: event.target.checked
                                        ? formState.fullDayMinimumMinutes
                                        : day.fullDayMinimumMinutes,
                                      halfDayMinimumMinutes: event.target.checked
                                        ? formState.halfDayMinimumMinutes
                                        : day.halfDayMinimumMinutes
                                    });
                                  }}
                                  className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                                />
                                Use custom thresholds for this day
                              </label>
                            </div>

                            {day.useCustomThresholds ? (
                              <div className="mt-4 grid gap-3 md:grid-cols-2">
                                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                                  <FormLabel required>Full day if worked at least</FormLabel>
                                  <input
                                    type="number"
                                    min={1}
                                    step={30}
                                    value={day.fullDayMinimumMinutes}
                                    onChange={(event) => {
                                      updateDay(day.dayOfWeek, {
                                        fullDayMinimumMinutes: Number(event.target.value || 0)
                                      });
                                    }}
                                    className="control-input"
                                  />
                                </label>
                                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                                  <FormLabel required>Half day if worked at least</FormLabel>
                                  <input
                                    type="number"
                                    min={1}
                                    step={30}
                                    value={day.halfDayMinimumMinutes}
                                    onChange={(event) => {
                                      updateDay(day.dayOfWeek, {
                                        halfDayMinimumMinutes: Number(event.target.value || 0)
                                      });
                                    }}
                                    className="control-input"
                                  />
                                </label>
                              </div>
                            ) : (
                              <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                                Inheriting schedule defaults: full day {minutesToDisplay(formState.fullDayMinimumMinutes)} / half day {minutesToDisplay(formState.halfDayMinimumMinutes)}.
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-slate-900">Breaks</p>
                              <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                Scheduled breaks can be auto-applied during checkout.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                addDayBreak(day.dayOfWeek);
                              }}
                              className="btn-secondary !px-3 !py-2 text-xs"
                            >
                              Add break
                            </button>
                          </div>

                          {day.breaks.length ? (
                            <div className="mt-3 space-y-3">
                              {day.breaks.map((workBreak) => (
                                <div
                                  key={workBreak.id}
                                  className="grid gap-3 rounded-2xl border border-[color:var(--border-soft)] bg-[color:var(--surface-muted)] p-3 xl:grid-cols-[minmax(0,1.4fr)_9rem_9rem_8rem_minmax(0,12rem)_auto] xl:items-end"
                                >
                                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                                    <FormLabel>Name</FormLabel>
                                    <input
                                      value={workBreak.name}
                                      onChange={(event) => {
                                        updateDayBreak(day.dayOfWeek, workBreak.id, {
                                          name: event.target.value
                                        });
                                      }}
                                      className="control-input"
                                    />
                                  </label>
                                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                                    <FormLabel>Start</FormLabel>
                                    <input
                                      type="time"
                                      value={workBreak.startTime}
                                      onChange={(event) => {
                                        updateDayBreak(day.dayOfWeek, workBreak.id, {
                                          startTime: event.target.value
                                        });
                                      }}
                                      className="control-input"
                                    />
                                  </label>
                                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                                    <FormLabel>End</FormLabel>
                                    <input
                                      type="time"
                                      value={workBreak.endTime}
                                      onChange={(event) => {
                                        updateDayBreak(day.dayOfWeek, workBreak.id, {
                                          endTime: event.target.value
                                        });
                                      }}
                                      className="control-input"
                                    />
                                  </label>
                                  <div className="grid gap-2 text-sm text-[color:var(--text-muted)] min-w-0">
                                    <FormLabel>Duration</FormLabel>
                                    <p className="control-input flex items-center whitespace-nowrap">
                                      {minutesToDisplay(deriveBreakMinutes(workBreak))}
                                    </p>
                                  </div>
                                  <label className="flex min-w-0 items-center gap-2 rounded-2xl border border-[color:var(--border-soft)] bg-white px-3 py-3 text-sm font-semibold text-slate-900">
                                    <input
                                      type="checkbox"
                                      checked={workBreak.autoApplyOnLogout}
                                      onChange={(event) => {
                                        updateDayBreak(day.dayOfWeek, workBreak.id, {
                                          autoApplyOnLogout: event.target.checked
                                        });
                                      }}
                                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                                    />
                                    <span className="min-w-0">Auto apply on logout</span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      removeDayBreak(day.dayOfWeek, workBreak.id);
                                    }}
                                    className="btn-secondary !px-3 !py-2 text-xs"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                              No scheduled breaks for this day.
                            </p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveSchedule}
                  disabled={Boolean(loadingState)}
                  className="btn-primary inline-flex items-center gap-2"
                >
                  {loadingState?.action === 'save' ? <InlineSpinner /> : null}
                  {loadingState?.action === 'save'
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
