'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { WorkspaceProjectFilterControls } from '@/components/workspaces/workspace-project-filter-controls';

/* eslint-disable @typescript-eslint/no-misused-promises -- form submissions await API requests. */

import { useEffect, useMemo, useRef, useState, useTransition, type ChangeEvent, type SyntheticEvent } from 'react';
import type {
  WorkspaceProjectCategory,
  WorkspaceProjectMember,
  WorkspaceProjectPageResponse,
  WorkspaceProjectTask
} from '@/modules/workspaces';

type Option = { id: string; label: string };
type TaskView = 'assigned' | 'completed' | 'all' | 'bucket' | 'archived';
type ProjectTaskRecord = WorkspaceProjectTask & { startDate?: string | null };

type TaskDetail = {
  id: string;
  title: string;
  description: string | null;
  status: WorkspaceProjectTask['status'];
  priority: WorkspaceProjectTask['priority'];
  taskType: WorkspaceProjectTask['taskType'];
  dueDate: string | null;
  startDate: string | null;
  estimatedMinutes: number | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  workspaceProjectId: string | null;
  category: { id: string; name: string };
  assignee: { membershipId: string; employeeId: string; displayName: string; email: string };
  assignedBy: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  createdBy: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  totalTimeLoggedMinutes: number;
  workedTodayMinutes?: number;
  workLogEntries?: Array<{ logDate: string; minutesSpent: number }>;
  timeLogs: Array<{
    id: string;
    logDate: string;
    minutesSpent: number;
    notes: string | null;
    employee: { id: string; displayName: string; email: string };
    createdAt: string;
    updatedAt: string;
  }>;
  activity: Array<{
    id: string;
    entityType?: string;
    entityId?: string;
    eventType: string;
    metadata: Record<string, unknown>;
    createdAt: string;
    actor: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  }>;
  reviews: Array<{
    id: string;
    cycleNumber: number;
    status: string;
    submissionNote: string | null;
    decisionNote: string | null;
    submittedAt: string;
    resolvedAt: string | null;
    reviewer: { membershipId: string; employeeId: string | null; displayName: string; email: string };
    submittedBy: { membershipId: string; employeeId: string | null; displayName: string; email: string };
    comments: Array<{
      id: string;
      body: string;
      createdAt: string;
      updatedAt: string;
      author: { membershipId: string; employeeId: string | null; displayName: string; email: string };
    }>;
  }>;
};

const linkify = (text: string) => {
  if (!text) return text;
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, index) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      let cleanUrl = part;
      let trailing = "";
      if (/[.,;:?]$/.test(part)) {
        cleanUrl = part.slice(0, -1);
        trailing = part.slice(-1);
      }
      return (
        <span key={index}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[color:var(--brand)] hover:underline break-all"
            onClick={(e) => e.stopPropagation()}
          >
            {cleanUrl}
          </a>
          {trailing}
        </span>
      );
    }
    return part;
  });
};

const renderFormattedContent = (text: string | null, fallback?: string, textClassName = 'text-sm') => {
  if (!text) {
    return fallback ? <p className={`${textClassName} text-slate-400 italic`}>{fallback}</p> : null;
  }

  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let currentListItems: React.ReactNode[] = [];

  const pushCurrentList = (keyPrefix: string | number) => {
    if (currentListItems.length > 0) {
      elements.push(
        <ul key={`list-${keyPrefix}`} className="list-disc pl-5 space-y-1 my-1.5">
          {currentListItems}
        </ul>
      );
      currentListItems = [];
    }
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('-') || trimmed.startsWith('*') || trimmed.startsWith('•')) {
      const bulletContent = trimmed.substring(1).trim();
      currentListItems.push(
        <li key={`li-${index}`} className={`${textClassName} leading-relaxed whitespace-pre-wrap`}>
          {linkify(bulletContent)}
        </li>
      );
    } else {
      pushCurrentList(index);
      elements.push(
        <p key={`p-${index}`} className={`${textClassName} leading-relaxed whitespace-pre-wrap min-h-[1em]`}>
          {linkify(line)}
        </p>
      );
    }
  });

  pushCurrentList('final');
  return <div className="space-y-0.5">{elements}</div>;
};

const date = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(new Date(value))
    : 'No due date';

const dateTime = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'UTC'
      }).format(new Date(value))
    : 'Not set';

const words = (value: string) =>
  value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${String(remainder)}m`;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

const formatEstimate = (minutes: number | null) => minutes === null ? 'Not estimated' : formatMinutes(minutes);

const Spinner = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 20 20" className={['h-4 w-4 animate-spin', className].join(' ')} aria-hidden="true">
    <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
    <path d="M10 3a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const waitForPaint = async () => {
  await new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      resolve();
    });
  });
  await new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      resolve();
    });
  });
};

const readDateField = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' && value ? value : '';
};

const validateFormDateRange = (form: FormData, taskType: 'normal' | 'bucket' = 'normal') => {
  if (taskType === 'bucket') {
    return null;
  }

  const startDate = readDateField(form, 'startDate');
  const dueDate = readDateField(form, 'dueDate');

  if (!dueDate) {
    return 'End date is required';
  }

  if (startDate && dueDate && startDate > dueDate) {
    return 'Start date cannot be after end date';
  }

  return null;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });

  const payload: unknown = await response.json().catch(() => null);
  const errorPayload = payload as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(errorPayload?.error?.message ?? `Request failed (${String(response.status)})`);
  }

  return payload as T;
};

type ProjectTasksProps = {
  projectId: string;
  initialData: WorkspaceProjectPageResponse;
  categories: WorkspaceProjectCategory[];
  employees: Option[];
  canManage: boolean;
  canCreateTasks?: boolean;
  workspaceApiBase: string;
  taskApiBase: string;
  filterMembers: WorkspaceProjectMember[];
  employeeId?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
};

export function WorkspaceProjectTasks({
  projectId,
  initialData,
  categories,
  employees,
  canManage,
  canCreateTasks = canManage,
  workspaceApiBase,
  taskApiBase,
  filterMembers,
  employeeId,
  startDate,
  endDate,
  search = ''
}: ProjectTasksProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filterPending, startFilterTransition] = useTransition();
  const [data, setData] = useState(initialData);
  const [view, setView] = useState<TaskView>('assigned');
  const [page, setPage] = useState(initialData.data.pagination.page);
  const [pageSize, setPageSize] = useState(initialData.data.pagination.pageSize);
  const [taskSearch, setTaskSearch] = useState(search);
  const [createOpen, setCreateOpen] = useState(false);
  const [createTaskType, setCreateTaskType] = useState<'normal' | 'bucket'>('normal');
  const [editingTask, setEditingTask] = useState<ProjectTaskRecord | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [taskLoading, setTaskLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [bulkAssigneeId, setBulkAssigneeId] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<ProjectTaskRecord | null>(null);
  const [archiveReason, setArchiveReason] = useState('');

  const taskCreationDisabledReason =
    categories.length === 0
      ? 'Create a work category before adding a task.'
      : employees.length === 0
        ? 'Add an active project team member before creating a task.'
        : null;

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((current) => current.includes(taskId)
      ? current.filter((id) => id !== taskId)
      : [...current, taskId]);
  };

  const runBulkAction = async (action: 'in_progress' | 'cancel' | 'archive' | 'assign') => {
    if (selectedTaskIds.length === 0) return;
    if (action === 'assign' && !bulkAssigneeId) return;
    const reason = action === 'cancel' ? window.prompt('Reason for cancelling these tasks (optional):') ?? '' : '';
    setPending(true);
    setListError(null);
    try {
      for (const taskId of selectedTaskIds) {
        if (action === 'archive') {
          await requestJson(`${taskApiBase}/tasks/${taskId}`, { method: 'DELETE', body: JSON.stringify({ reason: 'Bulk archived by project manager' }) });
        } else if (action === 'assign') {
          await requestJson(`${taskApiBase}/tasks/${taskId}/reassign`, { method: 'POST', body: JSON.stringify({ assigneeEmployeeId: bulkAssigneeId }) });
        } else {
          await requestJson(`${taskApiBase}/tasks/${taskId}/status`, { method: 'POST', body: JSON.stringify({ status: action === 'cancel' ? 'cancelled' : 'in_progress', reason: reason || null }) });
        }
      }
      setSelectedTaskIds([]);
      setBulkAssigneeId('');
      await loadTaskPage(view, page, pageSize, true);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Unable to complete bulk task action');
    } finally {
      setPending(false);
    }
  };

  const cancelTask = async (task: ProjectTaskRecord) => {
    const reason = window.prompt('Reason for cancelling this task (optional):');
    if (reason === null) return;
    setPending(true);
    setListError(null);
    try {
      await requestJson(`${taskApiBase}/tasks/${task.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'cancelled', reason: reason.trim() || null }) });
      await loadTaskPage(view, page, pageSize, true);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Unable to cancel task');
    } finally {
      setPending(false);
    }
  };

  const archiveTask = async (task: ProjectTaskRecord) => {
    setArchiveTarget(task);
    setArchiveReason('');
  };

  const submitArchive = async () => {
    if (!archiveTarget) return;
    setPending(true);
    setListError(null);
    try {
      await requestJson(`${taskApiBase}/tasks/${archiveTarget.id}`, { method: 'DELETE', body: JSON.stringify({ reason: archiveReason.trim() || null }) });
      setArchiveTarget(null);
      setArchiveReason('');
      await loadTaskPage(view, page, pageSize, true);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Unable to archive task');
    } finally {
      setPending(false);
    }
  };

  const restoreTask = async (task: ProjectTaskRecord) => {
    if (!window.confirm(`Restore "${task.title}"?`)) return;
    setPending(true);
    setListError(null);
    try {
      await requestJson(`${taskApiBase}/tasks/${task.id}`, { method: 'DELETE', body: JSON.stringify({ restore: true }) });
      await loadTaskPage(view, page, pageSize, true);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Unable to restore task');
    } finally {
      setPending(false);
    }
  };

  const listRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);
  const listErrorRef = useRef<HTMLParagraphElement | null>(null);
  const taskErrorRef = useRef<HTMLParagraphElement | null>(null);
  const controlsDisabled = filterPending || listLoading;

  useEffect(() => {
    setData(initialData);
    setView('assigned');
    setPage(initialData.data.pagination.page);
    setPageSize(initialData.data.pagination.pageSize);
    setTaskSearch(search);
  }, [initialData, projectId, search]);

  useEffect(() => {
    if (listError) {
      listErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [listError]);

  useEffect(() => {
    if (taskError) {
      taskErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [taskError]);

  const pushFilterParams = (params: URLSearchParams) => {
    const query = params.toString();
    startFilterTransition(() => {
      router.push(query ? `${pathname}?${query}#tasks` : `${pathname}#tasks`);
    });
  };

  const updateTaskFilters = (updates: { employeeId?: string; startDate?: string; endDate?: string; search?: string; clear?: boolean }) => {
    const params = new URLSearchParams(searchParams.toString());

    if (updates.clear) {
      setTaskSearch('');
      params.delete('taskEmployeeId');
      params.delete('taskStartDate');
      params.delete('taskEndDate');
      params.delete('taskSearch');
    } else {
      if (updates.employeeId !== undefined) {
        if (updates.employeeId) {
          params.set('taskEmployeeId', updates.employeeId);
        } else {
          params.delete('taskEmployeeId');
        }
      }

      if (updates.startDate !== undefined) {
        if (updates.startDate) {
          params.set('taskStartDate', updates.startDate);
        } else {
          params.delete('taskStartDate');
        }
      }

      if (updates.endDate !== undefined) {
        if (updates.endDate) {
          params.set('taskEndDate', updates.endDate);
        } else {
          params.delete('taskEndDate');
        }
      }

      if (updates.search !== undefined) {
        if (updates.search.trim()) {
          params.set('taskSearch', updates.search.trim());
        } else {
          params.delete('taskSearch');
        }
      }
    }

    pushFilterParams(params);
  };

  const handleTaskMemberChange = (event: ChangeEvent<HTMLSelectElement>) => {
    updateTaskFilters({ employeeId: event.target.value });
  };

  const handleTaskStartDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateTaskFilters({ startDate: event.target.value });
  };

  const handleTaskEndDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    updateTaskFilters({ endDate: event.target.value });
  };

  const handleTaskSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setTaskSearch(value);
    updateTaskFilters({ search: value });
  };

  useEffect(() => {
    if (!createOpen && !editingTask && !drawerOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || pending || taskLoading) {
        return;
      }

      if (createOpen) {
        setCreateOpen(false);
        return;
      }

      if (editingTask) {
        setEditingTask(null);
        return;
      }

      setDrawerOpen(false);
    };

    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.body.style.overflow = previousOverflow;
    };
  }, [createOpen, editingTask, drawerOpen, pending, taskLoading]);

  const loadTaskPage = async (
    nextView: TaskView,
    nextPage: number,
    nextPageSize: number,
    force = false
  ) => {
    const normalizedPage = Math.max(1, Math.floor(Number.isFinite(nextPage) ? nextPage : 1));
    const normalizedPageSize = Math.min(100, Math.max(1, Math.floor(Number.isFinite(nextPageSize) ? nextPageSize : 10)));

    if (
      !force &&
      view === nextView &&
      page === normalizedPage &&
      pageSize === normalizedPageSize &&
      !listLoading &&
      !listError &&
      listRequestIdRef.current > 0
    ) {
      return;
    }

    const requestId = listRequestIdRef.current + 1;
    listRequestIdRef.current = requestId;

    setListLoading(true);
    setListError(null);
    setView(nextView);
    setPage(normalizedPage);
    setPageSize(normalizedPageSize);

    await waitForPaint();

    if (listRequestIdRef.current !== requestId) {
      return;
    }

    try {
      const query = new URLSearchParams({
        view: nextView,
        page: String(normalizedPage),
        pageSize: String(normalizedPageSize)
      });
      if (employeeId) query.set('employeeId', employeeId);
      if (startDate) query.set('startDate', startDate);
      if (endDate) query.set('endDate', endDate);
      if (taskSearch.trim()) query.set('search', taskSearch.trim());

      const response = await requestJson<WorkspaceProjectPageResponse>(
        `${workspaceApiBase}/projects/${projectId}/tasks?${query.toString()}`
      );

      if (listRequestIdRef.current !== requestId) {
        return;
      }

      setData(response);
      setView(nextView);
      setPage(response.data.pagination.page);
      setPageSize(response.data.pagination.pageSize);
    } catch (error) {
      if (listRequestIdRef.current === requestId) {
        setListError(error instanceof Error ? error.message : 'Unable to load tasks');
      }
    } finally {
      if (listRequestIdRef.current === requestId) {
        setListLoading(false);
      }
    }
  };

  const loadTaskDetail = (taskId: string) => {
    if (selectedTaskId === taskId && (taskDetail || taskLoading)) {
      setDrawerOpen(true);
      return;
    }

    const requestId = detailRequestIdRef.current + 1;
    detailRequestIdRef.current = requestId;

    setSelectedTaskId(taskId);
    setDrawerOpen(true);
    setTaskLoading(true);
    setTaskError(null);
    setTaskDetail(null);

    void (async () => {
      await waitForPaint();

      try {
        const response = await requestJson<{ task: TaskDetail }>(`${taskApiBase}/tasks/${taskId}`);

        if (detailRequestIdRef.current !== requestId) {
          return;
        }

        setTaskDetail(response.task);
      } catch (error) {
        if (detailRequestIdRef.current === requestId) {
          setTaskError(error instanceof Error ? error.message : 'Unable to load task details');
        }
      } finally {
        if (detailRequestIdRef.current === requestId) {
          setTaskLoading(false);
        }
      }
    })();
  };

  const onCreateTask = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dateError = validateFormDateRange(form, readDateField(form, 'taskType') === 'bucket' ? 'bucket' : 'normal');
    if (dateError) {
      setListError(dateError);
      return;
    }

    setPending(true);
    setListError(null);

    try {
      await requestJson(`${taskApiBase}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          workspaceProjectId: projectId,
          categoryId: form.get('categoryId') || null,
          title: form.get('title'),
          description: form.get('description') || null,
          assigneeEmployeeId: form.get('assigneeEmployeeId') || null,
          startDate: form.get('startDate') || null,
          dueDate: form.get('dueDate') || null,
          priority: form.get('priority'),
          taskType: form.get('taskType') || 'normal',
        })
      });
      setCreateOpen(false);
      setCreateTaskType('normal');
      await loadTaskPage(view, page, pageSize, true);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Unable to create task');
    } finally {
      setPending(false);
    }
  };

  const onEditTask = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingTask) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const dateError = validateFormDateRange(form, editingTask.taskType === 'bucket' ? 'bucket' : 'normal');
    if (dateError) {
      setListError(dateError);
      return;
    }

    setPending(true);
    setListError(null);
    const readField = (name: string) => {
      const value = form.get(name);
      return typeof value === 'string' ? value : '';
    };
    const assigneeEmployeeId = readField('assigneeEmployeeId');
    const status = readField('status');

    try {
      await requestJson(`${taskApiBase}/tasks/${editingTask.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          workspaceProjectId: projectId,
          categoryId: form.get('categoryId'),
          title: form.get('title'),
          description: form.get('description') || null,
          startDate: form.get('startDate') || null,
          dueDate: form.get('dueDate') || null,
          priority: form.get('priority')
        })
      });

      if (assigneeEmployeeId !== editingTask.assignee.employeeId) {
        await requestJson(`${taskApiBase}/tasks/${editingTask.id}/reassign`, {
          method: 'POST',
          body: JSON.stringify({ assigneeEmployeeId })
        });
      }

      if (status !== editingTask.status) {
        await requestJson(`${taskApiBase}/tasks/${editingTask.id}/status`, {
          method: 'POST',
          body: JSON.stringify({ status })
        });
      }

      setEditingTask(null);
      await loadTaskPage(view, page, pageSize, true);
    } catch (error) {
      setListError(error instanceof Error ? error.message : 'Unable to update task');
    } finally {
      setPending(false);
    }
  };

  const taskRows = useMemo(() => data.data.tasks, [data]);
  const pagination = data.data.pagination;
  const summary = data.data.taskSummary;

  const openTasksLabel = `Assigned (${String(summary.activeTasks)})`;
  const completedTasksLabel = `Completed (${String(summary.completedTasks)})`;
  const allTasksLabel = `All (${String(summary.totalTasks)})`;
  const bucketTasksLabel = `Bucket (${String(summary.bucketTasks)})`;
  const archivedTasksLabel = 'Archived';

  return (
    <div className="space-y-5">
      {archiveTarget ? (
        <>
          <button type="button" className="app-drawer-backdrop" aria-label="Close archive task dialog" onClick={pending ? undefined : () => setArchiveTarget(null)} />
          <aside className="app-drawer-panel max-w-xl" role="dialog" aria-modal="true" aria-label="Archive task">
            <div className="flex items-start justify-between gap-4">
              <div><p className="section-label">Project tasks</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Archive task?</h2><p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">The task will leave the active project views. You can restore it from the Archived tab.</p></div>
              <button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => setArchiveTarget(null)}>Close</button>
            </div>
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><span className="font-semibold">Task:</span> {archiveTarget.title}</div>
            <label className="mt-5 grid gap-2 text-sm text-[color:var(--text-muted)]"><span>Archive reason <span className="text-xs">(optional)</span></span><textarea className="control-textarea" maxLength={500} value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} placeholder="Why is this task being archived?" /></label>
            <div className="mt-6 flex justify-end gap-3 border-t border-[color:var(--border)] pt-5"><button type="button" className="btn-secondary" disabled={pending} onClick={() => setArchiveTarget(null)}>Cancel</button><button type="button" className="btn-primary !bg-rose-600 hover:!bg-rose-700" disabled={pending} onClick={() => { void submitArchive(); }}>{pending ? 'Archiving...' : 'Archive task'}</button></div>
          </aside>
        </>
      ) : null}
      <label className="mb-4 grid max-w-xl gap-2 text-sm font-medium text-slate-600">
        <span>Search tasks by title</span>
        <input
          type="search"
          value={taskSearch}
          onChange={handleTaskSearchChange}
          disabled={controlsDisabled}
          placeholder="Search by task title"
          aria-label="Search project tasks by title"
          className="control-input"
        />
      </label>
      <WorkspaceProjectFilterControls
        currentEmployeeId={employeeId}
        currentEndDate={endDate}
        currentStartDate={startDate}
        disabled={controlsDisabled}
        idPrefix="task"
        loadingLabel="Loading..."
        members={filterMembers}
        onClear={() => { updateTaskFilters({ clear: true }); }}
        onEndDateChange={handleTaskEndDateChange}
        onMemberChange={handleTaskMemberChange}
        onStartDateChange={handleTaskStartDateChange}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Task status">
          {([
            ['assigned', openTasksLabel],
            ['completed', completedTasksLabel],
            ['all', allTasksLabel],
            ['bucket', bucketTasksLabel],
            ['archived', archivedTasksLabel]
          ] as const).map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => {
                if (view === key) {
                  return;
                }
                void loadTaskPage(key, 1, pageSize, true);
              }}
              disabled={controlsDisabled}
              className={
                view === key
                  ? 'rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-900 shadow-sm'
                  : 'rounded-lg px-3 py-2 text-sm font-semibold text-slate-600'
              }
            >
              {text}
            </button>
          ))}
        </div>
        {selectedTaskIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2">
            <span className="text-sm font-semibold text-blue-900">{selectedTaskIds.length} selected</span>
            <select className="control-input !w-auto !py-2" value={bulkAssigneeId} onChange={(event) => setBulkAssigneeId(event.target.value)} disabled={pending}>
              <option value="">Assign to...</option>
              {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.label}</option>)}
            </select>
            <button type="button" className="btn-secondary !px-3 !py-2" disabled={pending || !bulkAssigneeId} onClick={() => { void runBulkAction('assign'); }}>Assign</button>
            <button type="button" className="btn-secondary !px-3 !py-2" disabled={pending} onClick={() => { void runBulkAction('in_progress'); }}>Start</button>
            <button type="button" className="btn-secondary !px-3 !py-2 text-rose-700" disabled={pending} onClick={() => { void runBulkAction('cancel'); }}>Cancel</button>
            <button type="button" className="btn-secondary !px-3 !py-2 text-rose-700" disabled={pending} onClick={() => { void runBulkAction('archive'); }}>Archive</button>
            <button type="button" className="text-sm font-semibold text-slate-600 underline" disabled={pending} onClick={() => setSelectedTaskIds([])}>Clear</button>
          </div>
        ) : null}
        {canCreateTasks ? (
          <button
            type="button"
            className="btn-primary !rounded-xl !px-4 !py-2.5"
            disabled={taskCreationDisabledReason !== null}
            title={taskCreationDisabledReason ?? undefined}
            aria-describedby={taskCreationDisabledReason ? 'new-task-disabled-hint' : undefined}
            onClick={() => {
              setListError(null);
              setCreateTaskType('normal');
              setCreateOpen(true);
            }}
          >
            New task
          </button>
        ) : null}
      </div>

      {canCreateTasks && taskCreationDisabledReason ? (
        <p id="new-task-disabled-hint" className="feedback-warning">
          {taskCreationDisabledReason}{' '}
          {categories.length === 0 ? (
            <a href="#categories" className="font-semibold underline underline-offset-2">
              Go to Categories
            </a>
          ) : null}
        </p>
      ) : null}
      {listError && !createOpen && !editingTask ? (
        <p ref={listErrorRef} className="feedback-error" role="alert">
          {listError}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Estimated', formatMinutes(summary.totalEstimatedMinutes)],
          ['Logged', formatMinutes(summary.totalTimeLoggedMinutes)],
          ['On hold', String(summary.onHoldTasks)],
          ['Overdue', String(summary.overdueTasks)],
          ['Unassigned', String(summary.unassignedTasks)]
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-4 py-3"><p className="section-label">{label}</p><p className="mt-1 text-lg font-semibold text-slate-900">{value}</p></div>)}
      </div>

      <div className="table-shell relative">
        <table className="w-full min-w-[1250px] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
            <tr>
              <th className="px-3 py-3 font-semibold"><input type="checkbox" aria-label="Select all visible tasks" checked={taskRows.length > 0 && taskRows.every((task) => selectedTaskIds.includes(task.id))} onChange={(event) => setSelectedTaskIds(event.target.checked ? taskRows.map((task) => task.id) : [])} /></th>
              <th className="px-5 py-3 font-semibold">Task</th>
              <th className="px-5 py-3 font-semibold">Category</th>
              <th className="px-5 py-3 font-semibold">Assignee</th>
              <th className="px-5 py-3 font-semibold">Due</th>
              <th className="px-5 py-3 font-semibold">Estimated</th>
              <th className="px-5 py-3 font-semibold">Logged</th>
              <th className="px-5 py-3 font-semibold">Priority</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody>
            {controlsDisabled ? (
              <tr>
                <td colSpan={10} className="px-5 py-16">
                  <div className="flex min-h-44 flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-blue-200 bg-blue-50/70 px-6 py-10 text-center text-blue-700">
                    <Spinner className="h-6 w-6 text-blue-600" />
                    <div>
                      <p className="text-base font-semibold">Loading task rows...</p>
                      <p className="mt-1 text-sm text-blue-700/80">
                        Refreshing the task view with the latest filters.
                      </p>
                    </div>
                  </div>
                </td>
              </tr>
            ) : taskRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-5 py-10 text-center text-sm text-slate-500">
                  No {view === 'all' ? '' : `${view} `}tasks found for this project.
                </td>
              </tr>
            ) : (
              taskRows.map((task) => (
                <tr
                  key={task.id}
                  className={[
                    'border-t border-[color:var(--border)] align-top',
                    selectedTaskId === task.id ? 'bg-[color:var(--brand-soft)]' : ''
                  ].join(' ')}
                >
                  <td className="px-3 py-4"><input type="checkbox" aria-label={`Select ${task.title}`} checked={selectedTaskIds.includes(task.id)} onChange={() => toggleTaskSelection(task.id)} /></td>
                  <td className="max-w-80 px-5 py-4">
                    <p className="font-semibold text-slate-900">{task.title}</p>
                    {task.description ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                        {task.description}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-5 py-4 text-slate-600">{task.category.name}</td>
                  <td className="px-5 py-4">
                    <p className="font-semibold text-slate-800">{task.assignee.displayName}</p>
                    <p className="mt-1 text-xs text-slate-500">{task.assignee.email}</p>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-600">{date(task.dueDate)}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatEstimate(task.estimatedMinutes)}</td>
                  <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-700">{formatMinutes(task.totalTimeLoggedMinutes)}</td>
                  <td className="px-5 py-4">
                    <span className="status-pill-neutral">{words(task.priority)}</span>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={
                        task.status === 'completed'
                          ? 'status-pill-success'
                          : task.status === 'cancelled'
                            ? 'status-pill-danger'
                            : 'status-pill-neutral'
                      }
                    >
                      {words(task.status)}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        className="text-sm font-semibold text-blue-700 hover:text-blue-900 hover:underline"
                        onClick={() => {
                          loadTaskDetail(task.id);
                        }}
                      >
                        View details
                      </button>
                      {canManage ? (
                        <>
                          <button type="button" className="text-sm font-semibold text-slate-700 hover:text-slate-900 hover:underline" onClick={() => { setListError(null); setEditingTask(task); }}>Edit task</button>
                          {view === 'archived' ? <button type="button" className="text-sm font-semibold text-emerald-700 hover:text-emerald-900 hover:underline" disabled={pending} onClick={() => { void restoreTask(task); }}>Restore</button> : <><button type="button" className="text-sm font-semibold text-rose-700 hover:text-rose-900 hover:underline" disabled={pending} onClick={() => { void cancelTask(task); }}>Cancel</button><button type="button" className="text-sm font-semibold text-rose-700 hover:text-rose-900 hover:underline" disabled={pending} onClick={() => { void archiveTask(task); }}>Archive</button></>}
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[color:var(--text-muted)]">
          Page {pagination.page} of {pagination.totalPages} - {pagination.total} tasks
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn-secondary"
            disabled={controlsDisabled || pagination.page <= 1}
            onClick={() => {
              void loadTaskPage(view, Math.max(1, page - 1), pageSize, true);
            }}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={controlsDisabled || pagination.page >= pagination.totalPages}
            onClick={() => {
              void loadTaskPage(view, Math.min(pagination.totalPages, page + 1), pageSize, true);
            }}
          >
            Next
          </button>
        </div>
      </div>

      {createOpen ? (
        <>
          <button
            type="button"
            className="app-drawer-backdrop"
            aria-label="Close new task"
            onClick={pending ? undefined : () => {
              setCreateOpen(false);
      setCreateTaskType('normal');
            }}
          />
          <aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Create project task">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Project tasks</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Create task</h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Assign a categorized task to a project team member.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary !rounded-xl !px-4 !py-2.5"
                disabled={pending}
                onClick={() => {
                  setCreateOpen(false);
                  setCreateTaskType('normal');
                }}
              >
                Close
              </button>
            </div>
            <form onSubmit={onCreateTask} className="mt-8 space-y-5">
              <input type="hidden" name="taskType" value={createTaskType} />
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span>Title <span className="text-[color:var(--danger)]">*</span></span>
                <input name="title" required minLength={2} maxLength={160} className="control-input" autoFocus />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea name="description" rows={5} maxLength={5000} className="control-textarea" />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Project
                <input
                  type="text"
                  value={`${data.data.projectCode} - ${data.data.name}`}
                  readOnly
                  className="control-input bg-slate-100 text-slate-700"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span>Category{createTaskType !== 'bucket' ? <span className="text-[color:var(--danger)]"> *</span> : null}</span>
                <select name="categoryId" required={createTaskType !== 'bucket'} defaultValue="" className="control-input">
                  <option value="" disabled>Select category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Type</p>
                <p className="mt-1 text-sm text-slate-600">Choose whether this is active work or a bucket item.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(['normal', 'bucket'] as const).map((taskType) => (
                    <button
                      key={taskType}
                      type="button"
                      className={createTaskType === taskType ? 'btn-primary !px-4 !py-2' : 'btn-secondary !px-4 !py-2'}
                      onClick={() => {
                        setCreateTaskType(taskType);
                      }}
                    >
                      {taskType === 'normal' ? 'Normal task' : 'Bucket item'}
                    </button>
                  ))}
                </div>
              </div>
              {createTaskType !== 'bucket' ? (
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Assignee <span className="text-[color:var(--danger)]">*</span></span>
                  <select name="assigneeEmployeeId" required defaultValue="" className="control-input">
                    <option value="" disabled>Select employee</option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <div className={createTaskType === 'bucket' ? 'grid gap-5' : 'grid gap-5 sm:grid-cols-3'}>
                {createTaskType !== 'bucket' ? (
                  <>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Task Assigned date
                      <FormattedDateInput name="startDate" className="control-input" />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      <span>Task end date <span className="text-[color:var(--danger)]">*</span></span>
                      <FormattedDateInput name="dueDate" required className="control-input" />
                    </label>
                  </>
                ) : null}
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Priority
                  <select name="priority" defaultValue="medium" className="control-input">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
              </div>
              {listError ? (
                <p className="feedback-error" role="alert">
                  {listError}
                </p>
              ) : null}
              <div className="flex justify-end gap-3 border-t border-[color:var(--border)] pt-5">
                <button
                  type="button"
                  className="btn-secondary !rounded-xl !px-4 !py-2.5"
                  disabled={pending}
                  onClick={() => {
                    setCreateOpen(false);
                    setCreateTaskType('normal');
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary !rounded-xl !px-4 !py-2.5" disabled={pending}>
                  {pending ? 'Creating...' : 'Create task'}
                </button>
              </div>
            </form>
          </aside>
        </>
      ) : null}

      {editingTask ? (
        <>
          <button
            type="button"
            className="app-drawer-backdrop"
            aria-label="Close edit task"
            onClick={pending ? undefined : () => { setEditingTask(null); }}
          />
          <aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Edit project task">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Project tasks</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Edit task</h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Change task details, assignment, and delivery status.
                </p>
              </div>
              <button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => { setEditingTask(null); }}>
                Close
              </button>
            </div>
            <form onSubmit={onEditTask} className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Title
                <input name="title" required minLength={2} maxLength={160} defaultValue={editingTask.title} className="control-input" autoFocus />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Category
                <select name="categoryId" required defaultValue={editingTask.category.id} className="control-input">
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              {editingTask.taskType !== 'bucket' ? (
                <>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Assignee
                    <select name="assigneeEmployeeId" required defaultValue={editingTask.assignee.employeeId} className="control-input">
                      {employees.map((employee) => (
                        <option key={employee.id} value={employee.id}>
                          {employee.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid gap-5 sm:grid-cols-3">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Start date
                      <FormattedDateInput
                        name="startDate"
                        defaultValue={editingTask.startDate?.slice(0, 10) ?? ''}
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Due date
                      <FormattedDateInput
                        name="dueDate"
                        defaultValue={editingTask.dueDate?.slice(0, 10) ?? ''}
                        required
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Priority
                      <select name="priority" defaultValue={editingTask.priority} className="control-input">
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </label>
                  </div>
                </>
              ) : (
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Priority
                  <select name="priority" defaultValue={editingTask.priority} className="control-input">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
              )}
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Status
                <select name="status" defaultValue={editingTask.status} className="control-input">
                  <option value="pending">Pending</option>
                  <option value="in_progress">In progress</option>
                  <option value="awaiting_review">Awaiting review</option>
                  <option value="on_hold">On hold</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea name="description" rows={5} maxLength={5000} defaultValue={editingTask.description ?? ''} className="control-textarea" />
              </label>
              {listError ? (
                <p className="feedback-error" role="alert">
                  {listError}
                </p>
              ) : null}
              <div className="flex justify-end gap-3 border-t border-[color:var(--border)] pt-5">
                <button type="button" className="btn-secondary !rounded-xl !px-4 !py-2.5" disabled={pending} onClick={() => { setEditingTask(null); }}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary !rounded-xl !px-4 !py-2.5" disabled={pending}>
                  {pending ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </aside>
        </>
      ) : null}

      {drawerOpen ? (
        <>
          <button
            type="button"
            className="app-drawer-backdrop"
            aria-label="Close task details"
            onClick={() => {
              setDrawerOpen(false);
            }}
          />
          <aside className="app-drawer-panel xl:max-w-5xl" role="dialog" aria-modal="true" aria-label="Task details">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Task details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {taskDetail?.title ?? 'Loading task'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Review the full task record, time-log notes, activity, and review history.
                </p>
              </div>
              <button type="button" onClick={() => { setDrawerOpen(false); }} className="btn-secondary !px-4 !py-2" disabled={taskLoading}>
                Close
              </button>
            </div>

            {taskError ? (
              <p ref={taskErrorRef} className="feedback-error mt-6" role="alert">
                {taskError}
              </p>
            ) : null}

            {taskLoading && !taskDetail ? (
              <div className="mt-8 flex min-h-40 items-center justify-center" role="status">
                <div className="inline-flex items-center gap-3 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700">
                  <Spinner className="text-blue-600" />
                  <span>Loading task details...</span>
                </div>
              </div>
            ) : taskDetail ? (
              <div className="mt-8 space-y-6">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Status', words(taskDetail.status)],
                    ['Priority', words(taskDetail.priority)],
                    ['Category', taskDetail.category.name],
                    ['Assignee', taskDetail.assignee.displayName],
                    ['Due date', date(taskDetail.dueDate)],
                    ['Start date', date(taskDetail.startDate)],
                    ['Completed', dateTime(taskDetail.completedAt)],
                    ['Logged time', formatMinutes(taskDetail.totalTimeLoggedMinutes)]
                  ].filter(([label]) => taskDetail.taskType !== 'bucket' || !['Assignee', 'Due date', 'Start date'].includes(label)).map(([label, value]) => (
                    <div key={label} className="rounded-2xl bg-slate-50 p-4">
                      <p className="section-label">{label}</p>
                      <p className="mt-2 text-base font-semibold text-slate-900">{value}</p>
                    </div>
                  ))}
                </div>

                <section className="space-y-2">
                  <p className="section-label">Task description</p>
                  <p className="text-xs text-[color:var(--text-soft)]">
                    Original description added when the task was created.
                  </p>
                  <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                    {taskDetail.description ?? 'No task description was added.'}
                  </p>
                </section>

                <section className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="section-label">Assignment</p>
                    <div className="mt-3 space-y-3 text-sm text-slate-600">
                      <p>
                        <span className="font-semibold text-slate-900">Assigned by:</span> {taskDetail.assignedBy.displayName}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Created by:</span> {taskDetail.createdBy.displayName}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Created at:</span> {dateTime(taskDetail.createdAt)}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Updated at:</span> {dateTime(taskDetail.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="section-label">Task record</p>
                    <div className="mt-3 space-y-3 text-sm text-slate-600">
                      <p>
                        <span className="font-semibold text-slate-900">Task ID:</span> {taskDetail.id}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Project:</span> {data.data.projectCode} - {data.data.name}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Logged today:</span>{' '}
                        {formatMinutes(taskDetail.workedTodayMinutes ?? 0)}
                      </p>
                    </div>
                  </div>
                </section>

                <section>
                  <p className="section-label">Time log notes</p>
                  <p className="text-xs text-[color:var(--text-soft)]">
                    Notes entered when time was logged against this task.
                  </p>
                  <div className="mt-4 space-y-3">
                    {taskDetail.timeLogs.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No time logs yet.</p>
                    ) : (
                      taskDetail.timeLogs.map((entry) => (
                        <article key={entry.id} className="rounded-2xl border bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-slate-900">{formatMinutes(entry.minutesSpent)}</p>
                              <p className="mt-1 text-xs text-[color:var(--text-muted)]">{dateTime(entry.logDate)}</p>
                            </div>
                            <p className="text-sm text-slate-600">{entry.employee.displayName}</p>
                          </div>
                          <div className="mt-3 rounded-xl bg-slate-50 p-3">
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Notes</p>
                            <div className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                              {renderFormattedContent(entry.notes, 'No time-log note was added.')}
                            </div>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </section>

                <section>
                  <p className="section-label">Reviews</p>
                  <div className="mt-4 space-y-4">
                    {taskDetail.reviews.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No reviews yet.</p>
                    ) : (
                      taskDetail.reviews.map((review) => (
                        <article key={review.id} className="rounded-2xl border border-slate-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="section-label">Review cycle {review.cycleNumber}</p>
                              <p className="mt-1 font-semibold text-slate-900">
                                {words(review.status)}
                              </p>
                              <p className="text-xs text-slate-500 mt-1">
                                Reviewer: <span className="font-semibold text-slate-700">{review.reviewer.displayName}</span> · Submitted by: <span className="font-semibold text-slate-700">{review.submittedBy.displayName}</span>
                              </p>
                            </div>
                            <p className="text-xs text-[color:var(--text-muted)]">{dateTime(review.submittedAt)}</p>
                          </div>
                          {review.submissionNote ? (
                             <div className="mt-3 text-sm text-slate-600">
                                <span className="font-semibold text-slate-700 block mb-1">Submission Note from {review.submittedBy.displayName}:</span>
                               {renderFormattedContent(review.submissionNote)}
                             </div>
                           ) : null}
                           <div className="mt-4 space-y-3">
                             {review.comments.map((comment) => (
                               <div key={comment.id} className="pl-3 border-l-2 border-slate-200 text-sm">
                                 <div className="flex items-baseline gap-2">
                                   <span className="font-bold text-slate-800">{comment.author.displayName}</span>
                                   <span className="text-xs text-slate-400">
                                     {dateTime(comment.createdAt)}
                                   </span>
                                 </div>
                                 <div className="text-slate-600 mt-1">{renderFormattedContent(comment.body)}</div>
                               </div>
                             ))}
                           </div>
                           {review.decisionNote ? (
                             <div className="mt-2 text-sm text-slate-600">
                               <span className="font-semibold text-slate-700 block mb-1">
                                 {review.status === 'approved' 
                                   ? `Approved by ${review.reviewer.displayName}:` 
                                   : review.status === 'changes_requested' 
                                   ? `Changes Requested by ${review.reviewer.displayName}:` 
                                   : `Decision Note from ${review.reviewer.displayName}:`}
                               </span>
                               {renderFormattedContent(review.decisionNote)}
                             </div>
                           ) : null}
                        </article>
                      ))
                    )}
                  </div>
                </section>

                <section>
                  <p className="section-label">Activity</p>
                  <div className="mt-4 space-y-3">
                    {taskDetail.activity.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No activity yet.</p>
                    ) : (
                      taskDetail.activity.map((entry) => (
                        <article key={entry.id} className="rounded-2xl border bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <p className="font-semibold text-slate-900">{words(entry.eventType.replace('work_', ''))}</p>
                            <p className="text-xs text-[color:var(--text-muted)]">{dateTime(entry.createdAt)}</p>
                          </div>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">{entry.actor.displayName}</p>
                          {typeof entry.metadata.completionNote === 'string' && entry.metadata.completionNote ? (
                            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                              <span className="font-semibold text-slate-900">Completion note:</span>{' '}
                              {entry.metadata.completionNote}
                            </p>
                          ) : null}
                        </article>
                      ))
                    )}
                  </div>
                </section>
              </div>
            ) : null}
          </aside>
        </>
      ) : null}
    </div>
  );
}
