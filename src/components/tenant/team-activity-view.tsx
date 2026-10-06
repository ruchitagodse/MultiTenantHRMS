'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react';

import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import type {
  TaskSummary,
  TeamActivityPayload,
  TeamActivitySummaryPayload,
  TenantWorkspacePayload
} from '@/components/tenant/tenant-work-management-workspace';

const UNASSIGNED_PROJECT_ID = '__unassigned__';

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours <= 0) {
    return `${String(remainder)}m`;
  }

  if (remainder === 0) {
    return `${String(hours)}h`;
  }

  return `${String(hours)}h ${String(remainder)}m`;
};

type EmployeeTaskCardProps = {
  task: TaskSummary;
  projectName?: string;
  projectCode?: string;
  onLoadTaskDetail: (taskId: string) => Promise<void>;
  compact?: boolean;
};

type EmployeeActivityRingCardProps = {
  employee: {
    id: string;
    displayName: string;
    email: string;
  };
  selectedDate: string;
  selectedDates: string[];
  selectedProjects: string[];
  dailySummaries: TeamActivitySummaryPayload['dailySummaries'];
  employeeTotals: TeamActivitySummaryPayload['employeeTotals'];
  summaryLoading: boolean;
  rangeDetailsLoaded: boolean;
  rangeDetailsLoading: boolean;
  onLoadRangeDetails: () => Promise<void>;
  onOpenDateActivity: (date: string, employeeId: string) => void;
  tasks: TaskSummary[];
  workspaceProjects: TenantWorkspacePayload['workspaceProjects'];
  onLoadTaskDetail: (taskId: string) => Promise<void>;
  expanded: boolean;
  onToggleExpanded: (employeeId: string | null) => void;
};

const getTaskRibbonStyles = (task: { priority: string; status: string }) => {
  if (task.status === 'completed') {
    return { borderClass: 'border-l-emerald-500', ribbonClass: 'bg-emerald-500 text-white' };
  }
  if (task.status === 'awaiting_review') {
    return { borderClass: 'border-l-indigo-500', ribbonClass: 'bg-indigo-50 text-white' };
  }
  if (task.priority === 'urgent' || task.priority === 'high') {
    return { borderClass: 'border-l-rose-500', ribbonClass: 'bg-rose-500 text-white' };
  }
  if (task.priority === 'medium') {
    return { borderClass: 'border-l-amber-500', ribbonClass: 'bg-amber-500 text-white' };
  }
  return { borderClass: 'border-l-slate-300', ribbonClass: 'bg-slate-300 text-slate-700' };
};

const formatDate = (value: string | null) => {
  if (!value) {
    return 'No due date';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'No due date';
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
};

const getDateKeysInRange = (fromDate: string, toDate: string) => {
  const start = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [];
  }

  const dates: string[] = [];
  const current = new Date(start);
  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
};

function TaskSummaryCard({ task, projectName, projectCode, onLoadTaskDetail, compact = false }: EmployeeTaskCardProps) {
  const project = projectName ? `${projectCode ?? 'PROJ'} · ${projectName}` : projectCode ?? 'PROJ';
  const isSamsung = projectCode === 'SSDB';
  const isPaytm = projectCode === 'PUPI';
  const projBadgeStyle = isSamsung
    ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand)]'
    : isPaytm
      ? 'bg-orange-50 text-orange-700'
      : 'bg-indigo-50 text-indigo-700';

  const estimatedHours = task.estimatedMinutes ? (task.estimatedMinutes / 60).toFixed(1) : null;
  const ribbonStyles = getTaskRibbonStyles(task);
  const content = (
    <div className="pr-12 w-full">
      <div className="flex flex-wrap gap-1.5 items-center">
        <span
          className={`inline-block max-w-[50%] truncate rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${projBadgeStyle}`}
          title={project}
        >
          {project}
        </span>
        {task.status === 'pending' && (
          <span className="inline-block rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
            Pending
          </span>
        )}
        {task.status === 'in_progress' && (
          <span className="inline-block rounded-full bg-blue-50 text-blue-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
            In Progress
          </span>
        )}
        {task.status === 'on_hold' && (
          <span className="inline-block rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
            On Hold
          </span>
        )}
        {task.status === 'awaiting_review' && (
          <span className="inline-block rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
            Sent for review
          </span>
        )}
      </div>
      <p className="font-semibold text-slate-800 text-sm mt-1 leading-snug line-clamp-2">{task.title}</p>
      <p className="text-xs text-slate-500 mt-2">
        <Clock3 aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 align-[-0.15em]" />
        {compact ? 'Total Spent:' : 'Logged Today:'}{' '}
        <strong className="text-slate-800">{formatMinutes(task.totalTimeLoggedMinutes)}</strong>
        {estimatedHours && ` / Est: ${estimatedHours}h`}
      </p>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2.5 text-[10px] font-medium text-slate-500 border-t border-slate-100 pt-2">
        <span>Start: {task.startDate ? formatDate(task.startDate) : '—'}</span>
        <span>End: {task.dueDate ? formatDate(task.dueDate) : '—'}</span>
        <span>Completed: {task.completedAt ? formatDate(task.completedAt) : '—'}</span>
      </div>
    </div>
  );

  return (
    <button
      key={task.id}
      type="button"
      onClick={() => void onLoadTaskDetail(task.id)}
      className={`w-full text-left p-4 rounded-2xl border transition-all flex flex-col gap-2 shadow-sm relative overflow-hidden bg-white hover:bg-slate-50 border-[color:var(--border)] border-l-4 ${ribbonStyles.borderClass}`}
    >
      <div className="absolute top-0 right-0 h-16 w-16 overflow-hidden pointer-events-none">
        <div className={`absolute transform rotate-45 text-[7px] font-bold uppercase text-center py-0.5 w-[80px] -right-[24px] top-[10px] shadow-sm ${ribbonStyles.ribbonClass}`}>
          {task.priority}
        </div>
      </div>
      {content}
    </button>
  );
}

function EmployeeActivityRingCard({
  employee,
  selectedDate,
  selectedDates,
  selectedProjects,
  dailySummaries,
  employeeTotals,
  summaryLoading,
  rangeDetailsLoaded,
  rangeDetailsLoading,
  onLoadRangeDetails,
  tasks,
  workspaceProjects,
  onLoadTaskDetail,
  onOpenDateActivity,
  expanded,
  onToggleExpanded
}: EmployeeActivityRingCardProps) {
  const [rangeDetailsExpanded, setRangeDetailsExpanded] = useState(false);
  const hasTaskDetails = selectedDates.length === 1;
  const todayLogs: Array<{ task: TaskSummary; minutes: number }> = [];
  let totalMinutes = 0;
  const projectMinutes: Record<string, number> = {};

  for (const task of tasks) {
    if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) continue;

    const entries = task.workLogEntries.filter(
      (entry) => entry.employeeId === employee.id && entry.logDate.slice(0, 10) === selectedDate
    );
    for (const entry of entries) {
      totalMinutes += entry.minutesSpent;
      const projectId = task.workspaceProjectId ?? UNASSIGNED_PROJECT_ID;
      projectMinutes[projectId] = (projectMinutes[projectId] || 0) + entry.minutesSpent;
      todayLogs.push({ task, minutes: entry.minutesSpent });
    }
  }

  let dueCount = 0;
  let overdueCount = 0;

  for (const task of tasks) {
    if (task.assignee.employeeId !== employee.id) continue;
    if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) continue;

    const isCompleted = task.completedAt && task.completedAt.slice(0, 10) <= selectedDate;

    if (task.dueDate) {
      const dueStr = task.dueDate.slice(0, 10);
      if (dueStr === selectedDate && !isCompleted) {
        dueCount++;
      } else if (dueStr < selectedDate && !isCompleted) {
        overdueCount++;
      }
    }
  }

  const pendingReviews = tasks.filter((t) => {
    if (t.workspaceProjectId && !selectedProjects.includes(t.workspaceProjectId)) return false;
    const hasOpenReviewForEmp = t.reviews?.some(
      (r) => r.status === 'open' && r.reviewerEmployeeId === employee.id
    );
    return t.status === 'awaiting_review' && hasOpenReviewForEmp;
  });

  const empTasks = tasks.filter((t) => {
    if (t.assignee.employeeId !== employee.id) return false;
    if (t.workspaceProjectId && !selectedProjects.includes(t.workspaceProjectId)) return false;

    const hasLogsToday = t.workLogEntries.some(
      (entry) => entry.logDate.slice(0, 10) === selectedDate
    );
    const isCompletedBeforeToday = t.completedAt && t.completedAt.slice(0, 10) < selectedDate;
    const isActiveToday = !isCompletedBeforeToday;

    return hasLogsToday || isActiveToday;
  });

  const totalTasksCount = empTasks.length;
  const completedTasksCount = empTasks.filter(
    (t) => t.completedAt && t.completedAt.slice(0, 10) === selectedDate
  ).length;
  const inProgressTasksCount = empTasks.filter(
    (t) => (!t.completedAt || t.completedAt.slice(0, 10) > selectedDate) && t.status === 'in_progress'
  ).length;
  const pendingTasksCount = empTasks.filter(
    (t) => (!t.completedAt || t.completedAt.slice(0, 10) > selectedDate) && t.status === 'pending'
  ).length;
  const otherTasksCount = totalTasksCount - completedTasksCount - inProgressTasksCount - pendingTasksCount;

  const rangeTotalMinutes = selectedDates.length > 1
    ? tasks.reduce((total, task) => {
        if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) return total;
        return total + task.workLogEntries
          .filter((entry) => entry.employeeId === employee.id && selectedDates.includes(entry.logDate.slice(0, 10)))
          .reduce((taskTotal, entry) => taskTotal + entry.minutesSpent, 0);
      }, 0)
    : totalMinutes;
  const rangeProjectMinutes = selectedDates.length > 1
    ? tasks.reduce<Record<string, number>>((totals, task) => {
        if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) return totals;
        const projectId = task.workspaceProjectId ?? UNASSIGNED_PROJECT_ID;
        task.workLogEntries
          .filter((entry) => entry.employeeId === employee.id && selectedDates.includes(entry.logDate.slice(0, 10)))
          .forEach((entry) => {
            totals[projectId] = (totals[projectId] ?? 0) + entry.minutesSpent;
          });
        return totals;
      }, {})
    : projectMinutes;
  const rangeLoggedCount = selectedDates.length > 1
    ? tasks.reduce((total, task) => {
        if (task.workspaceProjectId && !selectedProjects.includes(task.workspaceProjectId)) return total;
        return total + task.workLogEntries.filter(
          (entry) => entry.employeeId === employee.id && selectedDates.includes(entry.logDate.slice(0, 10))
        ).length;
      }, 0)
    : todayLogs.length;
  const displayedDuration = formatMinutes(rangeTotalMinutes);
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  let currentOffset = 0;

  const segments = Object.entries(rangeProjectMinutes).map(([projId, minutes]) => {
    const project = workspaceProjects.find((p) => p.id === projId);
    const percentage = rangeTotalMinutes > 0 ? minutes / rangeTotalMinutes : 0;
    const length = percentage * circumference;
    const dashArray = `${length} ${circumference}`;
    const dashOffset = -currentOffset;
    currentOffset += length;

    const isSamsung = project?.projectCode === 'SSDB';
    const isPaytm = project?.projectCode === 'PUPI';
    const strokeColor = projId === UNASSIGNED_PROJECT_ID
      ? '#94a3b8'
      : isSamsung ? '#0b6e69' : isPaytm ? '#f97316' : '#4f46e5';

    return {
      projectId: projId,
      projectName: project?.name ?? 'Other Project',
      projectCode: project?.projectCode ?? 'PROJ',
      minutes,
      dashArray,
      dashOffset,
      strokeColor
    };
  });

  const rangeSummaries = selectedDates.length > 1
    ? selectedDates.map((date) => ({
        date,
        minutes: dailySummaries.find(
          (summary) => summary.employeeId === employee.id && summary.date === date
        )?.totalMinutes ?? 0
      }))
    : [];
  const calendarGridDates = (() => {
    if (rangeSummaries.length === 0) return [];
    const first = new Date(`${rangeSummaries[0].date}T00:00:00.000Z`);
    const last = new Date(`${rangeSummaries[rangeSummaries.length - 1].date}T00:00:00.000Z`);
    first.setUTCDate(first.getUTCDate() - first.getUTCDay());
    last.setUTCDate(last.getUTCDate() + (6 - last.getUTCDay()));
    return getDateKeysInRange(first.toISOString().slice(0, 10), last.toISOString().slice(0, 10));
  })();
  const calendarWeekRows = Array.from(
    { length: Math.ceil(calendarGridDates.length / 7) },
    (_, index) => calendarGridDates.slice(index * 7, index * 7 + 7)
  );

  const columnCount = pendingReviews.length > 0 ? 3 : 2;

  return (
    <div
      className={`surface-card w-full min-w-0 overflow-hidden p-5 transition duration-200 hover:shadow-md ${expanded ? 'max-w-none ring-2 ring-[color:var(--brand)]' : 'max-w-[420px]'}`}
      style={{
        justifySelf: expanded ? 'stretch' : 'center',
        gridColumn: expanded ? '1 / -1' : undefined
      }}
    >
      <div
        className={`flex min-w-0 items-center justify-between gap-4 ${hasTaskDetails ? 'cursor-pointer' : ''}`}
        onClick={() => {
          if (hasTaskDetails) onToggleExpanded(expanded ? null : employee.id);
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-soft)] font-semibold text-[color:var(--brand)]">
            {employee.displayName.split(' ').map((p) => p[0]).join('').slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-slate-900 truncate">{employee.displayName}</h4>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{employee.email}</p>

            <div className="flex flex-wrap gap-1.5 mt-2.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                {rangeLoggedCount} Logged
              </span>
              {dueCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700">
                  {dueCount} Due Today
                </span>
              )}
              {overdueCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 animate-pulse">
                  {overdueCount} Overdue
                </span>
              )}
              {pendingReviews.length > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 animate-pulse">
                  {pendingReviews.length} To Review
                </span>
              )}
            </div>

            <p className="text-[11px] font-semibold text-slate-500 mt-3">
              {hasTaskDetails
                ? expanded
                  ? 'Click to collapse details'
                  : 'Click to expand details'
                : 'Range summary'}
            </p>
          </div>
        </div>

        <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="6" />
            {segments.map((seg) => (
              <circle
                key={seg.projectId}
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke={seg.strokeColor}
                strokeWidth="6"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="round"
              />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {summaryLoading ? (
              <span className="h-3 w-8 animate-pulse rounded bg-slate-200" aria-label="Loading total hours" />
            ) : (
              <span className="text-[14px] font-bold text-slate-900 leading-none">{displayedDuration}</span>
            )}
            {summaryLoading ? (
              <span className="mt-1 h-2 w-7 animate-pulse rounded bg-slate-200" />
            ) : (
              <span className="text-[9px] font-semibold text-slate-500 mt-0.5">
                logged
              </span>
            )}
          </div>
        </div>
      </div>

      {selectedDates.length > 1 && !rangeDetailsLoaded ? (
        <div className="mt-5 border-t border-slate-100 pt-4">
          {rangeDetailsLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3" aria-label="Loading activity details">
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 14 }, (_, index) => (
                  <div key={index} className="flex h-[84px] flex-col items-center justify-center gap-2">
                    <div className="h-2 w-4 animate-pulse rounded bg-slate-200" />
                    <div className="h-10 w-10 animate-pulse rounded-full border-4 border-slate-200" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="btn-secondary w-full"
              onClick={(event) => {
                event.stopPropagation();
                setRangeDetailsExpanded(true);
                if (!rangeDetailsLoaded) void onLoadRangeDetails();
              }}
            >
              View daily details
            </button>
          )}
        </div>
      ) : selectedDates.length > 1 && rangeDetailsLoaded && !rangeDetailsExpanded ? (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <button
            type="button"
            className="btn-secondary w-full"
            onClick={(event) => {
              event.stopPropagation();
              setRangeDetailsExpanded(true);
            }}
          >
            View daily details
          </button>
        </div>
      ) : rangeSummaries.length > 0 ? (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Activity by date
            </p>
            <button
              type="button"
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              onClick={(event) => {
                event.stopPropagation();
                setRangeDetailsExpanded(false);
              }}
            >
              Hide daily details
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
            <div className="grid grid-cols-7 gap-1 border-b border-slate-200 pb-2 text-center">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
                <span key={day} className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  {day}
                </span>
              ))}
            </div>
            <div className="mt-2 space-y-2">
              {calendarWeekRows.map((week, weekIndex) => {
                const monthSegments: Array<{ monthKey: string }> = [];
                week.forEach((date) => {
                  if (!selectedDates.includes(date)) return;
                  const monthKey = date.slice(0, 7);
                  const selectedDateIndex = selectedDates.indexOf(date);
                  const previousMonthKey = selectedDateIndex > 0
                    ? selectedDates[selectedDateIndex - 1]?.slice(0, 7)
                    : undefined;

                  if (selectedDateIndex === 0 || previousMonthKey !== monthKey) {
                    monthSegments.push({ monthKey });
                  }
                });

                return (
                  <div key={`${employee.id}-calendar-week-${weekIndex}`}>
                    {monthSegments.length > 0 ? (
                      <div className="space-y-2">
                        {monthSegments.map(({ monthKey }) => {
                          const monthLabel = new Intl.DateTimeFormat('en-GB', {
                            month: 'long',
                            year: 'numeric',
                            timeZone: 'UTC'
                          }).format(new Date(`${monthKey}-01T00:00:00.000Z`));

                          return (
                            <div
                              key={`${employee.id}-${monthKey}`}
                              className="relative flex h-4 items-center justify-center"
                            >
                              <span className="absolute inset-x-0 h-px bg-slate-200" aria-hidden="true" />
                              <span className="relative bg-slate-50/60 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                                {monthLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                    <div className="grid grid-cols-7 justify-items-center gap-1">
                      {week.map((date) => {
                const inRange = selectedDates.includes(date);
                const minutes = rangeSummaries.find((summary) => summary.date === date)?.minutes ?? 0;
                const dateValue = new Date(`${date}T00:00:00.000Z`);
                const dayNumber = dateValue.getUTCDate();
                const miniRadius = 19;
                const miniCircumference = 2 * Math.PI * miniRadius;
                const hasLoggedTime = minutes > 0;

                        if (!inRange) {
                          return (
                            <div key={date} className="flex h-[84px] w-[48px] shrink-0 flex-col items-center justify-center rounded-xl text-sm font-medium text-slate-300">
                              {dayNumber}
                              <span className="mt-1 h-12 w-12" aria-hidden="true" />
                            </div>
                          );
                        }

                        return (
                          <button
                            key={date}
                            type="button"
                            className="flex h-[84px] w-[48px] shrink-0 flex-col items-center justify-center rounded-xl text-center transition-colors hover:bg-white"
                            onClick={() => onOpenDateActivity(date, employee.id)}
                            aria-label={`Open ${date} activity for ${employee.displayName}`}
                          >
                            <span className="block text-xs font-bold text-slate-700">{dayNumber}</span>
                            <span className="relative mx-auto mt-1 block h-12 w-12">
                              <svg className="h-full w-full -rotate-90" viewBox="0 0 48 48">
                                <circle cx="24" cy="24" r={miniRadius} fill="none" stroke="#e2e8f0" strokeWidth="4" />
                                <circle
                                  cx="24"
                                  cy="24"
                                  r={miniRadius}
                                  fill="none"
                                  stroke={hasLoggedTime ? '#4f46e5' : 'transparent'}
                                  strokeWidth="4"
                                  strokeDasharray={`${hasLoggedTime ? miniCircumference : 0} ${miniCircumference}`}
                                  strokeLinecap="round"
                                />
                              </svg>
                              <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-slate-800">
                                {formatMinutes(minutes)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {expanded && hasTaskDetails && (
        <div className="mt-6 pt-6 border-t border-slate-100">
          {totalTasksCount > 0 && (
            <div className="mb-6 bg-slate-50 border border-slate-200/50 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 block">Task Backlog Breakdown</span>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span>Total: <strong className="text-slate-800">{totalTasksCount}</strong></span>
                  <span className="text-slate-300">•</span>
                  <span className="text-emerald-600 font-bold">{completedTasksCount} Completed</span>
                  <span className="text-slate-300">•</span>
                  <span className="text-blue-600 font-bold">{inProgressTasksCount} In Progress</span>
                  <span className="text-slate-300">•</span>
                  <span className="text-slate-500 font-bold">{pendingTasksCount} Pending</span>
                  {otherTasksCount > 0 && (
                    <>
                      <span className="text-slate-300">•</span>
                      <span className="text-indigo-600 font-bold">{otherTasksCount} Under Review/Hold</span>
                    </>
                  )}
                </div>
              </div>
              <div className="flex-1 max-w-[200px] sm:max-w-xs h-2 rounded-full overflow-hidden flex bg-slate-200">
                {completedTasksCount > 0 && (
                  <div
                    style={{ width: `${(completedTasksCount / totalTasksCount) * 100}%` }}
                    className="bg-emerald-500 h-full"
                    title={`${completedTasksCount} Completed`}
                  />
                )}
                {inProgressTasksCount > 0 && (
                  <div
                    style={{ width: `${(inProgressTasksCount / totalTasksCount) * 100}%` }}
                    className="bg-blue-500 h-full"
                    title={`${inProgressTasksCount} In Progress`}
                  />
                )}
                {pendingTasksCount > 0 && (
                  <div
                    style={{ width: `${(pendingTasksCount / totalTasksCount) * 100}%` }}
                    className="bg-slate-400 h-full"
                    title={`${pendingTasksCount} Pending`}
                  />
                )}
                {otherTasksCount > 0 && (
                  <div
                    style={{ width: `${(otherTasksCount / totalTasksCount) * 100}%` }}
                    className="bg-indigo-500 h-full"
                    title={`${otherTasksCount} Other`}
                  />
                )}
              </div>
            </div>
          )}

          <div className={`grid gap-6 md:grid-cols-${columnCount}`}>
            <div className="border-r border-slate-100 pr-6 last:border-none last:pr-0">
              <h5 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 mb-4 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Active Now (Logs Today)
              </h5>
              {todayLogs.length === 0 ? (
                <p className="text-sm text-slate-400 italic">No tasks logged on this date.</p>
              ) : (
                <div className="space-y-4 max-h-[540px] overflow-y-auto pr-2">
                  {todayLogs.map(({ task, minutes }) => {
                    const project = workspaceProjects.find((p) => p.id === task.workspaceProjectId);
                    const loggedDuration = formatMinutes(minutes);
                    return (
                      <div key={task.id} className="space-y-2">
                        <TaskSummaryCard
                          task={{ ...task, totalTimeLoggedMinutes: minutes }}
                          projectName={project?.name}
                          projectCode={project?.projectCode}
                          onLoadTaskDetail={onLoadTaskDetail}
                        />
                        <p className="text-xs text-slate-500 -mt-1 pl-1">
                          <Clock3 aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 align-[-0.15em]" /> Logged Today: <strong className="text-slate-800">{loggedDuration}</strong>
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-r border-slate-100 pr-6 last:border-none last:pr-0">
              <h5 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 mb-4 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                Assigned Tasks (Uncompleted)
              </h5>
              {(() => {
                const inProgressTasks = tasks.filter((t) => {
                  if (t.assignee.employeeId !== employee.id) return false;
                  if (t.workspaceProjectId && !selectedProjects.includes(t.workspaceProjectId)) return false;
                  const isCompleted = t.completedAt && t.completedAt.slice(0, 10) <= selectedDate;
                  const inTodayLogs = todayLogs.some((l) => l.task.id === t.id);
                  return !isCompleted && !inTodayLogs;
                });

                if (inProgressTasks.length === 0) {
                  return <p className="text-sm text-slate-400 italic">No assigned uncompleted tasks.</p>;
                }

                return (
                  <div className="space-y-3 max-h-[540px] overflow-y-auto pr-2">
                    {inProgressTasks.map((task) => {
                      const project = workspaceProjects.find((p) => p.id === task.workspaceProjectId);
                      return (
                        <TaskSummaryCard
                          key={task.id}
                          task={task}
                          projectName={project?.name}
                          projectCode={project?.projectCode}
                          onLoadTaskDetail={onLoadTaskDetail}
                          compact
                        />
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {pendingReviews.length > 0 && (
              <div className="border-r border-slate-100 pr-6 last:border-none last:pr-0">
                <h5 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 mb-4 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse" />
                  Reviews Pending (As Reviewer)
                </h5>
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-2">
                  {pendingReviews.map((task) => {
                    const project = workspaceProjects.find((p) => p.id === task.workspaceProjectId);
                    return (
                      <TaskSummaryCard
                        key={task.id}
                        task={task}
                        projectName={project?.name}
                        projectCode={project?.projectCode}
                        onLoadTaskDetail={onLoadTaskDetail}
                        compact
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EmployeeActivityRingSkeleton() {
  return (
    <div className="surface-card min-w-0 overflow-hidden p-5" aria-hidden="true">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-slate-200" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-44 animate-pulse rounded bg-slate-100" />
            <div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" />
          </div>
        </div>
        <div className="h-20 w-20 shrink-0 animate-pulse rounded-full border-[6px] border-slate-200" />
      </div>
      <div className="mt-6 border-t border-slate-100 pt-4">
        <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 rounded-2xl border border-slate-100 bg-slate-50 p-3">
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 28 }, (_, index) => (
              <div key={index} className="flex h-[84px] flex-col items-center justify-center gap-2">
                <div className="h-2 w-4 animate-pulse rounded bg-slate-200" />
                <div className="h-10 w-10 animate-pulse rounded-full border-4 border-slate-200" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TeamComplianceView({
  workspace: initialWorkspace,
  onLoadComplianceWorkspace,
  onLoadComplianceSummary,
  isPending,
  onLoadTaskDetail
}: {
  workspace: TenantWorkspacePayload;
  onLoadComplianceWorkspace: (workLogDate: string, projectIds: string[], search?: string) => Promise<TeamActivityPayload>;
  onLoadComplianceSummary: (
    workLogStartDate: string,
    workLogEndDate: string,
    projectIds: string[],
    includeDetails?: boolean,
    employeeId?: string,
    employeeIds?: string[],
    search?: string
  ) => Promise<TeamActivitySummaryPayload>;
  isPending: boolean;
  onLoadTaskDetail: (taskId: string) => Promise<void>;
}) {
  const [workspace, setWorkspace] = useState<TeamActivityPayload>(() => ({
    employees: initialWorkspace.employees,
    workspaceProjects: initialWorkspace.workspaceProjects,
    tasks: initialWorkspace.tasks
  }));
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rangeStartDate, setRangeStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rangeEndDate, setRangeEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rangeDraftStartDate, setRangeDraftStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rangeDraftEndDate, setRangeDraftEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedProjects, setSelectedProjects] = useState<string[]>(() => workspace.workspaceProjects.map((p) => p.id));
  const [selectedEmployees, setSelectedEmployees] = useState<string[]>(() => workspace.employees.map((employee) => employee.id));
  const [taskSearch, setTaskSearch] = useState('');
  const [dailySummaries, setDailySummaries] = useState<TeamActivitySummaryPayload['dailySummaries']>([]);
  const [employeeTotals, setEmployeeTotals] = useState<TeamActivitySummaryPayload['employeeTotals']>([]);
  const [rangeSummaryLoading, setRangeSummaryLoading] = useState(false);
  const [rangeSummaryError, setRangeSummaryError] = useState(false);
  const [rangeSummaryRetry, setRangeSummaryRetry] = useState(0);
  const [rangeDetailsLoadedEmployees, setRangeDetailsLoadedEmployees] = useState<Set<string>>(
    () => new Set()
  );
  const [rangeDetailsLoadingEmployeeIds, setRangeDetailsLoadingEmployeeIds] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);
  const [dateActivityModalOpen, setDateActivityModalOpen] = useState(false);
  const [dateActivityLoading, setDateActivityLoading] = useState(false);
  const [dateActivityDate, setDateActivityDate] = useState<string | null>(null);
  const [dateActivityEmployeeId, setDateActivityEmployeeId] = useState<string | null>(null);
  const [dateActivityWorkspace, setDateActivityWorkspace] = useState<TeamActivityPayload | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [rangeDraftOpen, setRangeDraftOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const calendarRef = useRef<HTMLDivElement | null>(null);
  const rangeDetailsScopeRef = useRef('');
  const dateActivityRequestIdRef = useRef(0);
  const dateActivityScopeRef = useRef('');
  rangeDetailsScopeRef.current = JSON.stringify({ rangeStartDate, rangeEndDate, selectedProjects, taskSearch });
  dateActivityScopeRef.current = JSON.stringify({ date: dateActivityDate, employeeId: dateActivityEmployeeId, selectedProjects, taskSearch });

  const clearRangeData = () => {
    setDailySummaries([]);
    setEmployeeTotals([]);
    setRangeDetailsLoadedEmployees(new Set());
    setRangeSummaryError(false);
  };

  useEffect(() => {
    let active = true;
    const dates = getDateKeysInRange(rangeStartDate, rangeEndDate);

    if (dates.length > 1) {
      setRangeSummaryLoading(true);
      setRangeSummaryError(false);
      onLoadComplianceSummary(rangeStartDate, rangeEndDate, selectedProjects, false, undefined, selectedEmployees, taskSearch)
        .then((payload) => {
          if (!active) return;
          setWorkspace((current) => ({
            ...current,
            workspaceProjects: payload.workspaceProjects,
            tasks: []
          }));
          setDailySummaries([]);
          setEmployeeTotals(payload.employeeTotals);
          setRangeDetailsLoadedEmployees(new Set());
          setRangeSummaryLoading(false);
        })
        .catch(() => {
          if (active) {
            setRangeSummaryLoading(false);
            setRangeSummaryError(true);
          }
        });

      return () => {
        active = false;
      };
    }

    setRangeSummaryLoading(false);

    Promise.all(dates.map((date) => onLoadComplianceWorkspace(date, selectedProjects, taskSearch)))
      .then((payloads) => {
        const taskMap = new Map<string, TeamActivityPayload['tasks'][number]>();
        payloads.forEach((payload) => {
          payload.tasks.forEach((task) => {
            const existing = taskMap.get(task.id);
            if (!existing) {
              taskMap.set(task.id, task);
              return;
            }

            const entries = [...existing.workLogEntries, ...task.workLogEntries];
            const uniqueEntries = Array.from(
              new Map(
                entries.map((entry) => [
                  `${entry.employeeId}:${entry.logDate}:${entry.minutesSpent}`,
                  entry
                ])
              ).values()
            );
            taskMap.set(task.id, { ...existing, workLogEntries: uniqueEntries });
          });
        });

        if (active) {
          setWorkspace({
            employees: payloads[0]?.employees ?? [],
            workspaceProjects: payloads[0]?.workspaceProjects ?? [],
            tasks: Array.from(taskMap.values())
          });
          setDailySummaries([]);
          setEmployeeTotals([]);
          setRangeDetailsLoadedEmployees(new Set());
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [
    onLoadComplianceSummary,
    onLoadComplianceWorkspace,
    rangeEndDate,
    rangeStartDate,
    selectedProjects,
    selectedEmployees,
    rangeSummaryRetry,
    taskSearch
  ]);

  const selectedDates = useMemo(
    () => getDateKeysInRange(rangeStartDate, rangeEndDate),
    [rangeEndDate, rangeStartDate]
  );

  const shiftDate = (offsetDays: number) => {
    if (!selectedDate) return;
    const current = new Date(selectedDate);
    if (Number.isNaN(current.getTime())) return;
    current.setUTCDate(current.getUTCDate() + offsetDays);
    setSelectedDate(current.toISOString().slice(0, 10));
  };

  const selectDate = (dateStr: string) => {
    setRangeSummaryLoading(false);
    clearRangeData();
    setSelectedDate(dateStr);
    setRangeStartDate(dateStr);
    setRangeEndDate(dateStr);
    setCalendarMonth(`${dateStr.slice(0, 7)}-01`);
    setCalendarOpen(false);
    setRangeDraftOpen(false);
  };

  const openDateActivity = async (dateStr: string, employeeId: string) => {
    const requestId = ++dateActivityRequestIdRef.current;
    const requestScope = JSON.stringify({ date: dateStr, employeeId, selectedProjects, taskSearch });
    setDateActivityDate(dateStr);
    setDateActivityEmployeeId(employeeId);
    setDateActivityModalOpen(true);
    setDateActivityLoading(true);

    try {
      const payload = await onLoadComplianceWorkspace(dateStr, selectedProjects, taskSearch);
      if (requestId !== dateActivityRequestIdRef.current || requestScope !== dateActivityScopeRef.current) return;
      setDateActivityWorkspace(payload);
    } catch {
      if (requestId !== dateActivityRequestIdRef.current || requestScope !== dateActivityScopeRef.current) return;
      setDateActivityWorkspace(null);
    } finally {
      if (requestId === dateActivityRequestIdRef.current && requestScope === dateActivityScopeRef.current) {
        setDateActivityLoading(false);
      }
    }
  };

  const loadRangeDetails = async (employeeId: string) => {
    const requestScope = rangeDetailsScopeRef.current;
    setRangeDetailsLoadingEmployeeIds((current) => new Set(current).add(employeeId));
    try {
      const payload = await onLoadComplianceSummary(
        rangeStartDate,
        rangeEndDate,
        selectedProjects,
        true,
        employeeId,
        undefined,
        taskSearch
      );
      if (requestScope !== rangeDetailsScopeRef.current) return;
      setDailySummaries((current) => [
        ...current.filter((summary) => summary.employeeId !== employeeId),
        ...payload.dailySummaries
      ]);
      setRangeDetailsLoadedEmployees((current) => {
        const next = new Set(current);
        next.add(employeeId);
        return next;
      });
    } finally {
      setRangeDetailsLoadingEmployeeIds((current) => {
        const next = new Set(current);
        next.delete(employeeId);
        return next;
      });
    }
  };

  const dateActivityEmployee = dateActivityWorkspace?.employees.find(
    (employee) => employee.id === dateActivityEmployeeId
  );
  const dateActivityTasks = dateActivityWorkspace?.tasks.flatMap((task) => {
    const minutes = task.workLogEntries
      .filter(
        (entry) =>
          entry.employeeId === dateActivityEmployeeId &&
          entry.logDate.slice(0, 10) === dateActivityDate
      )
      .reduce((total, entry) => total + entry.minutesSpent, 0);

    return minutes > 0 ? [{ task, minutes }] : [];
  }) ?? [];
  const dateActivityTotalMinutes = dateActivityTasks.reduce(
    (total, entry) => total + entry.minutes,
    0
  );

  useEffect(() => {
    if (!calendarOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (calendarRef.current && !calendarRef.current.contains(event.target as Node)) {
        setCalendarOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [calendarOpen]);

  const calendarDays = useMemo(() => {
    const monthStart = new Date(`${calendarMonth}T00:00:00.000Z`);
    const firstDay = monthStart.getUTCDay();
    const gridStart = new Date(monthStart);
    gridStart.setUTCDate(1 - firstDay);

    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(gridStart);
      day.setUTCDate(gridStart.getUTCDate() + index);
      return day.toISOString().slice(0, 10);
    });
  }, [calendarMonth]);

  const calendarMonthLabel = new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(`${calendarMonth}T00:00:00.000Z`));

  const shiftCalendarMonth = (offset: number) => {
    const month = new Date(`${calendarMonth}T00:00:00.000Z`);
    month.setUTCMonth(month.getUTCMonth() + offset);
    setCalendarMonth(`${month.toISOString().slice(0, 7)}-01`);
  };

  const visibleDates = useMemo(() => {
    if (!selectedDate) return [];
    const base = new Date(selectedDate);
    if (Number.isNaN(base.getTime())) return [];

    const dates = [];
    for (let i = -2; i <= 2; i++) {
      const d = new Date(base);
      d.setUTCDate(d.getUTCDate() + i);
      dates.push(d.toISOString().slice(0, 10));
    }
    return dates;
  }, [selectedDate]);

  const formatDatePill = (dateStr: string) => {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC'
    }).format(d);
  };

  const filteredEmployees = useMemo(() => {
    const ids = new Set<string>();
    const hasTaskSearch = taskSearch.trim().length > 0;
    if (selectedDates.length > 1) {
      employeeTotals.forEach((total) => {
        if (!hasTaskSearch || total.logCount > 0) ids.add(total.employeeId);
      });
    }
    if (!hasTaskSearch) {
      for (const proj of workspace.workspaceProjects) {
        if (selectedProjects.includes(proj.id)) {
          proj.members?.forEach((m) => {
            if (m.employeeId) ids.add(m.employeeId);
          });
        }
      }
    }
    for (const task of workspace.tasks) {
      if (!task.workspaceProjectId || !selectedProjects.includes(task.workspaceProjectId)) continue;
      if (hasTaskSearch && task.assignee.employeeId) ids.add(task.assignee.employeeId);
      task.workLogEntries.forEach((entry) => {
        if (selectedDates.includes(entry.logDate.slice(0, 10))) ids.add(entry.employeeId);
      });
    }
    if (ids.size === 0 && !hasTaskSearch) {
      for (const task of workspace.tasks) {
        if (task.workspaceProjectId && selectedProjects.includes(task.workspaceProjectId)) {
          ids.add(task.assignee.employeeId);
        }
      }
    }

    return workspace.employees
      .filter((emp) => ids.has(emp.id) && selectedEmployees.includes(emp.id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [employeeTotals, selectedDates, selectedEmployees, selectedProjects, taskSearch, workspace.employees, workspace.tasks, workspace.workspaceProjects]);

  return (
    <div className="space-y-6">
      <div className="surface-card p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Work Log Summary</h3>
            <p className="text-sm text-slate-500 mt-1">Review logged hours across the selected dates and projects.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="min-w-[240px]">
              <CheckboxDropdown
                label="Filter Projects"
                placeholder="Select Projects"
                selectedValues={selectedProjects}
                onChange={(projectIds) => {
                  setRangeSummaryLoading(rangeStartDate !== rangeEndDate);
                  clearRangeData();
                  setSelectedProjects(projectIds);
                }}
                options={workspace.workspaceProjects.map((project) => ({
                  value: project.id,
                  label: `${project.projectCode} · ${project.name}`
                }))}
              />
            </div>

            <div className="min-w-[240px]">
              <CheckboxDropdown
                label="Filter Employees"
                placeholder="Select Employees"
                selectedValues={selectedEmployees}
                onChange={(employeeIds) => {
                  setRangeSummaryLoading(rangeStartDate !== rangeEndDate);
                  clearRangeData();
                  setSelectedEmployees(employeeIds);
                }}
                options={workspace.employees.map((employee) => ({
                  value: employee.id,
                  label: employee.displayName
                }))}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 flex items-center">
                Work Date Carousel {isPending && <span className="text-slate-400 animate-pulse ml-2">(Refreshing...)</span>}
              </span>
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-2xl">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  disabled={isPending}
                  className="p-2 rounded-xl text-slate-600 hover:bg-slate-200 disabled:opacity-50 disabled:hover:bg-transparent transition"
                  aria-label="Previous day"
                >
                  <ChevronLeft aria-hidden="true" className="h-5 w-5" />
                </button>

                <div className="flex items-center gap-1.5 overflow-hidden">
                  {visibleDates.map((dateStr) => {
                    const isActive = dateStr === selectedDate;
                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => selectDate(dateStr)}
                        disabled={isPending}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition shrink-0 ${isActive
                          ? 'bg-[color:var(--brand)] text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                          }`}
                      >
                        {formatDatePill(dateStr)}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  disabled={isPending}
                  className="p-2 rounded-xl text-slate-600 hover:bg-slate-200 disabled:opacity-50 disabled:hover:bg-transparent transition"
                  aria-label="Next day"
                >
                  <ChevronRight aria-hidden="true" className="h-5 w-5" />
                </button>

                <div ref={calendarRef} className="relative border-l border-slate-200 pl-1.5 ml-1.5 flex items-center justify-center">
                  <button
                    type="button"
                    className="cursor-pointer rounded-xl p-2 text-slate-600 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => {
                      setCalendarMonth(`${selectedDate.slice(0, 7)}-01`);
                      setCalendarOpen((open) => !open);
                    }}
                    disabled={isPending}
                    aria-label="Choose specific date"
                    aria-expanded={calendarOpen}
                  >
                    <CalendarDays aria-hidden="true" className="h-5 w-5" />
                  </button>
                  {calendarOpen ? (
                    <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          onClick={() => shiftCalendarMonth(-1)}
                          aria-label="Previous month"
                        >
                          <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                        </button>
                        <p className="text-sm font-semibold text-slate-900">{calendarMonthLabel}</p>
                        <button
                          type="button"
                          className="cursor-pointer rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          onClick={() => shiftCalendarMonth(1)}
                          aria-label="Next month"
                        >
                          <ChevronRight aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-slate-400">
                        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => <span key={day}>{day}</span>)}
                      </div>
                      <div className="mt-1 grid grid-cols-7 gap-1">
                        {calendarDays.map((dateStr) => {
                          const inCurrentMonth = dateStr.slice(0, 7) === calendarMonth.slice(0, 7);
                          const isSelected = dateStr === selectedDate;
                          return (
                            <button
                              key={dateStr}
                              type="button"
                              className={`cursor-pointer rounded-lg py-1.5 text-xs transition ${isSelected
                                ? 'bg-[color:var(--brand)] font-semibold text-white'
                                : inCurrentMonth
                                  ? 'text-slate-700 hover:bg-slate-100'
                                  : 'text-slate-300 hover:bg-slate-50'
                                }`}
                              onClick={() => selectDate(dateStr)}
                            >
                              {dateStr.slice(8, 10)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
                <div className="relative">
                  <button
                    type="button"
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => {
                      setRangeDraftStartDate(rangeStartDate);
                      setRangeDraftEndDate(rangeEndDate);
                      setRangeDraftOpen((open) => !open);
                    }}
                    disabled={isPending}
                  >
                    Custom range
                  </button>
                  {rangeDraftOpen ? (
                    <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                      <p className="text-sm font-semibold text-slate-900">Choose work date range</p>
                      <div className="mt-3 grid gap-3">
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          From
                          <input
                            type="date"
                            value={rangeDraftStartDate}
                            onChange={(event) => setRangeDraftStartDate(event.target.value)}
                            className="control-input"
                          />
                        </label>
                        <label className="grid gap-1 text-xs font-semibold text-slate-600">
                          To
                          <input
                            type="date"
                            value={rangeDraftEndDate}
                            onChange={(event) => setRangeDraftEndDate(event.target.value)}
                            className="control-input"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        className="btn-primary mt-4 w-full"
                        disabled={!rangeDraftStartDate || !rangeDraftEndDate || rangeDraftStartDate > rangeDraftEndDate}
                        onClick={() => {
                          setRangeSummaryLoading(rangeDraftStartDate !== rangeDraftEndDate);
                          clearRangeData();
                          setRangeStartDate(rangeDraftStartDate);
                          setRangeEndDate(rangeDraftEndDate);
                          setSelectedDate(rangeDraftStartDate);
                          setCalendarMonth(`${rangeDraftStartDate.slice(0, 7)}-01`);
                          setRangeDraftOpen(false);
                        }}
                      >
                        Apply range
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {rangeSummaryError && selectedDates.length > 1 ? (
        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>Could not load the summary for this date range.</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setRangeSummaryLoading(true);
              setRangeSummaryRetry((attempt) => attempt + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : null}

      <div
        className="grid items-start justify-items-center gap-6"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))' }}
      >
        {isPending && filteredEmployees.length === 0
          ? Array.from({ length: Math.max(filteredEmployees.length, 3) }, (_, index) => (
              <EmployeeActivityRingSkeleton key={`activity-skeleton-${index}`} />
            ))
          : filteredEmployees.map((emp) => (
              <EmployeeActivityRingCard
                key={emp.id}
                employee={emp}
                selectedDate={selectedDate}
                selectedDates={selectedDates}
                selectedProjects={selectedProjects}
                dailySummaries={dailySummaries}
                employeeTotals={employeeTotals}
                summaryLoading={selectedDates.length > 1 && rangeSummaryLoading}
                rangeDetailsLoaded={selectedDates.length === 1 || rangeDetailsLoadedEmployees.has(emp.id)}
                rangeDetailsLoading={rangeDetailsLoadingEmployeeIds.has(emp.id)}
                onLoadRangeDetails={() => loadRangeDetails(emp.id)}
                tasks={workspace.tasks}
                workspaceProjects={workspace.workspaceProjects}
                onLoadTaskDetail={onLoadTaskDetail}
                onOpenDateActivity={openDateActivity}
                expanded={selectedDates.length === 1 && expandedEmployeeId === emp.id}
                onToggleExpanded={setExpandedEmployeeId}
              />
            ))}
      </div>

      {dateActivityModalOpen ? (
        <>
          <button
            type="button"
            aria-label="Close date activity modal"
            className="app-drawer-backdrop"
            onClick={() => setDateActivityModalOpen(false)}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="max-h-[min(90vh,800px)] w-full max-w-3xl overflow-y-auto rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-[0_24px_56px_rgba(15,23,42,0.2)]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Daily activity</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">
                    {dateActivityEmployee?.displayName ?? 'Loading activity'}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {dateActivityDate ?? 'Selected date'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setDateActivityModalOpen(false)}
                >
                  Close
                </button>
              </div>

              {dateActivityLoading ? (
                <p className="mt-8 text-sm text-slate-500">Loading tasks for this date...</p>
              ) : (
                <>
                  <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                      Total logged
                    </p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">
                      {formatMinutes(dateActivityTotalMinutes)}
                    </p>
                  </div>

                  <div className="mt-6 space-y-3">
                    {dateActivityTasks.length === 0 ? (
                      <p className="text-sm text-slate-500">No tasks were logged on this date.</p>
                    ) : (
                      dateActivityTasks.map(({ task, minutes }) => {
                        const project = dateActivityWorkspace?.workspaceProjects.find(
                          (item) => item.id === task.workspaceProjectId
                        );
                        return (
                          <TaskSummaryCard
                            key={task.id}
                            task={{ ...task, totalTimeLoggedMinutes: minutes }}
                            projectName={project?.name}
                            projectCode={project?.projectCode}
                            onLoadTaskDetail={onLoadTaskDetail}
                          />
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
