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

type EmployeeTaskCardProps = {
  task: TaskSummary;
  projectName?: string;
  projectCode?: string;
  onLoadTaskDetail: (taskId: string) => Promise<void>;
  onSelectDate: (date: string, employeeId: string) => void;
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
        <strong className="text-slate-800">{(task.totalTimeLoggedMinutes / 60).toFixed(1)}h</strong>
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
  tasks,
  workspaceProjects,
  onLoadTaskDetail,
  onSelectDate,
  expanded,
  onToggleExpanded
}: EmployeeActivityRingCardProps) {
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
      if (task.workspaceProjectId) {
        projectMinutes[task.workspaceProjectId] = (projectMinutes[task.workspaceProjectId] || 0) + entry.minutesSpent;
      }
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
    ? dailySummaries
        .filter((summary) => summary.employeeId === employee.id && selectedDates.includes(summary.date))
        .reduce((total, summary) => total + summary.totalMinutes, 0)
    : totalMinutes;
  const displayedHours = (rangeTotalMinutes / 60).toFixed(1);
  const displayedTargetMinutes = selectedDates.length > 1 ? selectedDates.length * 420 : 420;
  const displayedProgress = Math.min(1, rangeTotalMinutes / displayedTargetMinutes);
  const displayedIsCompliant = rangeTotalMinutes >= displayedTargetMinutes;
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  let currentOffset = 0;

  const segments = Object.entries(projectMinutes).map(([projId, minutes]) => {
    const project = workspaceProjects.find((p) => p.id === projId);
    const percentage = totalMinutes > 0 ? minutes / totalMinutes : 0;
    const targetPercent = Math.min(1, totalMinutes / 420);
    const length = percentage * targetPercent * circumference;
    const dashArray = `${length} ${circumference}`;
    const dashOffset = -currentOffset;
    currentOffset += length;

    const isSamsung = project?.projectCode === 'SSDB';
    const isPaytm = project?.projectCode === 'PUPI';
    const strokeColor = isSamsung ? '#0b6e69' : isPaytm ? '#f97316' : '#4f46e5';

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

  const columnCount = pendingReviews.length > 0 ? 3 : 2;

  return (
    <div
      className={`surface-card min-w-0 overflow-hidden p-5 transition duration-200 hover:shadow-md ${expanded ? 'ring-2 ring-[color:var(--brand)] xl:col-span-3 md:col-span-2' : ''}`}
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
                {todayLogs.length} Logged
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
            {selectedDates.length > 1 ? (
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="none"
                stroke={displayedIsCompliant ? '#10b981' : '#f59e0b'}
                strokeWidth="6"
                strokeDasharray={`${displayedProgress * circumference} ${circumference}`}
                strokeLinecap="round"
              />
            ) : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[14px] font-bold text-slate-900 leading-none">{displayedHours}h</span>
            {displayedIsCompliant ? (
              <span className="text-[9px] font-semibold text-emerald-600 mt-0.5 flex items-center gap-0.5">
                ✓ OK
              </span>
            ) : (
              <span className="text-[9px] font-semibold text-amber-600 mt-0.5">
                Alert
              </span>
            )}
          </div>
        </div>
      </div>

      {rangeSummaries.length > 0 ? (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Activity by date
          </p>
          <div className="flex gap-4 overflow-x-auto pb-1">
            {rangeSummaries.map(({ date, minutes }) => {
              const progress = Math.min(1, minutes / 420);
              const miniRadius = 25;
              const miniCircumference = 2 * Math.PI * miniRadius;
              const dateLabel = new Intl.DateTimeFormat('en-GB', {
                day: '2-digit',
                month: 'short',
                timeZone: 'UTC'
              }).format(new Date(`${date}T00:00:00.000Z`));

              return (
                <button
                  key={date}
                  type="button"
                  className="min-w-[72px] rounded-xl p-1 text-center transition hover:bg-slate-50"
                  onClick={() => onSelectDate(date, employee.id)}
                  aria-label={`Open ${dateLabel} activity for ${employee.displayName}`}
                >
                  <div className="relative mx-auto h-16 w-16">
                    <svg className="h-full w-full -rotate-90" viewBox="0 0 64 64">
                      <circle cx="32" cy="32" r={miniRadius} fill="none" stroke="#f1f5f9" strokeWidth="5" />
                      <circle
                        cx="32"
                        cy="32"
                        r={miniRadius}
                        fill="none"
                        stroke={minutes >= 420 ? '#10b981' : '#f59e0b'}
                        strokeWidth="5"
                        strokeDasharray={`${progress * miniCircumference} ${miniCircumference}`}
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-slate-800">
                      {(minutes / 60).toFixed(1)}h
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] font-semibold text-slate-600">{dateLabel}</p>
                </button>
              );
            })}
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
                    const loggedHours = (minutes / 60).toFixed(1);
                    return (
                      <div key={task.id} className="space-y-2">
                        <TaskSummaryCard
                          task={{ ...task, totalTimeLoggedMinutes: minutes }}
                          projectName={project?.name}
                          projectCode={project?.projectCode}
                          onLoadTaskDetail={onLoadTaskDetail}
                        />
                        <p className="text-xs text-slate-500 -mt-1 pl-1">
                          <Clock3 aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 align-[-0.15em]" /> Logged Today: <strong className="text-slate-800">{loggedHours}h</strong>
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

export function TeamComplianceView({
  workspace: initialWorkspace,
  onLoadComplianceWorkspace,
  onLoadComplianceSummary,
  isPending,
  onLoadTaskDetail
}: {
  workspace: TenantWorkspacePayload;
  onLoadComplianceWorkspace: (workLogDate: string, projectIds: string[]) => Promise<TeamActivityPayload>;
  onLoadComplianceSummary: (
    workLogStartDate: string,
    workLogEndDate: string,
    projectIds: string[]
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
  const [dailySummaries, setDailySummaries] = useState<TeamActivitySummaryPayload['dailySummaries']>([]);
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [rangeDraftOpen, setRangeDraftOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const calendarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const dates = getDateKeysInRange(rangeStartDate, rangeEndDate);

    if (dates.length > 1) {
      onLoadComplianceSummary(rangeStartDate, rangeEndDate, selectedProjects)
        .then((payload) => {
          if (!active) return;
          setWorkspace({
            employees: payload.employees,
            workspaceProjects: payload.workspaceProjects,
            tasks: []
          });
          setDailySummaries(payload.dailySummaries);
        })
        .catch(() => {});

      return () => {
        active = false;
      };
    }

    Promise.all(dates.map((date) => onLoadComplianceWorkspace(date, selectedProjects)))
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
    selectedProjects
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
    setSelectedDate(dateStr);
    setRangeStartDate(dateStr);
    setRangeEndDate(dateStr);
    setCalendarMonth(`${dateStr.slice(0, 7)}-01`);
    setCalendarOpen(false);
    setRangeDraftOpen(false);
  };

  const openDateActivity = (dateStr: string, employeeId: string) => {
    selectDate(dateStr);
    setExpandedEmployeeId(employeeId);
  };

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
    for (const proj of workspace.workspaceProjects) {
      if (selectedProjects.includes(proj.id)) {
        proj.members?.forEach((m) => {
          if (m.employeeId) ids.add(m.employeeId);
        });
      }
    }
    for (const task of workspace.tasks) {
      if (!task.workspaceProjectId || !selectedProjects.includes(task.workspaceProjectId)) continue;
      task.workLogEntries.forEach((entry) => {
        if (selectedDates.includes(entry.logDate.slice(0, 10))) ids.add(entry.employeeId);
      });
    }
    if (ids.size === 0) {
      for (const task of workspace.tasks) {
        if (task.workspaceProjectId && selectedProjects.includes(task.workspaceProjectId)) {
          ids.add(task.assignee.employeeId);
        }
      }
    }

    return workspace.employees
      .filter((emp) => ids.has(emp.id) && selectedEmployees.includes(emp.id))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [selectedDates, selectedEmployees, selectedProjects, workspace.employees, workspace.tasks, workspace.workspaceProjects]);

  return (
    <div className="space-y-6">
      <div className="surface-card p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Compliance & Activity Rings</h3>
            <p className="text-sm text-slate-500 mt-1">Filter by project and shift date to inspect individual logs and queues.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="min-w-[240px]">
              <CheckboxDropdown
                label="Filter Projects"
                placeholder="Select Projects"
                selectedValues={selectedProjects}
                onChange={setSelectedProjects}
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
                onChange={setSelectedEmployees}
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

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {filteredEmployees.map((emp) => (
          <EmployeeActivityRingCard
            key={emp.id}
            employee={emp}
            selectedDate={selectedDate}
            selectedDates={selectedDates}
            selectedProjects={selectedProjects}
            dailySummaries={dailySummaries}
            tasks={workspace.tasks}
            workspaceProjects={workspace.workspaceProjects}
            onLoadTaskDetail={onLoadTaskDetail}
            onSelectDate={openDateActivity}
            expanded={selectedDates.length === 1 && expandedEmployeeId === emp.id}
            onToggleExpanded={setExpandedEmployeeId}
          />
        ))}
      </div>
    </div>
  );
}
