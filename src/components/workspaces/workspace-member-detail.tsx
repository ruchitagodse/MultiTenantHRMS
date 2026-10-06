'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import type {
  WorkspaceProjectMemberDetailResponse,
  WorkspaceProjectMemberTaskDetail,
  WorkspaceProjectMemberTaskSummary
} from '@/modules/workspaces';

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

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(new Date(value))
    : 'Not set';

const formatDateTime = (value: string | null) =>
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

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${String(remainder)}m`;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

const formatActualEndDate = (value: string | null) => value ? formatDate(value) : 'No work logged';

const labelize = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const Spinner = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 20 20" className={['h-4 w-4 animate-spin', className].join(' ')} aria-hidden="true">
    <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
    <path d="M10 3a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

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
    throw new Error(
      errorPayload?.error?.message ?? `Request failed (${String(response.status)})`
    );
  }

  return payload as T;
};

type WorkspaceMemberDetailProps = {
  initialData: WorkspaceProjectMemberDetailResponse;
  projectId: string;
  employeeId: string;
  basePath?: string;
  taskSearch?: string;
};

export function WorkspaceMemberDetail({
  initialData,
  projectId,
  employeeId,
  basePath = '/app/workspaces',
  taskSearch: initialTaskSearch = ''
}: WorkspaceMemberDetailProps) {
  const apiBase = basePath.startsWith('/ess') ? '/api/ess/workspaces' : '/api/tenant/workspaces';
  const initialPage = initialData.data.pagination.page;
  const initialPageSize = initialData.data.pagination.pageSize;

  const [data, setData] = useState(initialData);
  const [page, setPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [pageSizeMode, setPageSizeMode] = useState<'preset' | 'custom'>('preset');
  const [customPageSize, setCustomPageSize] = useState(String(initialPageSize));
  const [listError, setListError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<WorkspaceProjectMemberTaskDetail | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskLoading, setTaskLoading] = useState(false);
  const [taskSearch, setTaskSearch] = useState(initialTaskSearch);

  const loadedPaginationRef = useRef({ page: initialPage, pageSize: initialPageSize });
  const loadedTaskSearchRef = useRef(initialTaskSearch);
  const listRequestIdRef = useRef(0);
  const detailRequestIdRef = useRef(0);
  const listErrorRef = useRef<HTMLParagraphElement | null>(null);

  const member = data.data.member;
  const tasks = data.data.tasks;
  const pagination = data.data.pagination;
  const taskSummary = data.data.taskSummary;
  const categoryRows = data.data.categoryRows;
  const project = {
    id: data.data.id,
    name: data.data.name,
    projectCode: data.data.projectCode
  };

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  useEffect(() => {
    if (listError) {
      listErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [listError]);

  useEffect(() => {
    if (
      loadedPaginationRef.current.page === page &&
      loadedPaginationRef.current.pageSize === pageSize &&
      loadedTaskSearchRef.current === taskSearch
    ) {
      return;
    }

    const requestId = listRequestIdRef.current + 1;
    listRequestIdRef.current = requestId;

    void (async () => {
      try {
        setListLoading(true);
        setListError(null);

        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => {
            resolve();
          });
        });

        if (listRequestIdRef.current !== requestId) {
          return;
        }

        const query = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize)
        });
        if (taskSearch.trim()) query.set('search', taskSearch.trim());
        const response = await requestJson<WorkspaceProjectMemberDetailResponse>(
          `${apiBase}/projects/${projectId}/members/${employeeId}/tasks?${query.toString()}`
        );

        if (listRequestIdRef.current !== requestId) {
          return;
        }

        setData(response);
        loadedPaginationRef.current = {
          page: response.data.pagination.page,
          pageSize: response.data.pagination.pageSize
        };
        loadedTaskSearchRef.current = taskSearch;
        setPage(response.data.pagination.page);
        setPageSize(response.data.pagination.pageSize);
        setCustomPageSize(String(response.data.pagination.pageSize));
      } catch (error) {
        if (listRequestIdRef.current === requestId) {
          setListError(error instanceof Error ? error.message : 'Unable to load tasks');
        }
      } finally {
        if (listRequestIdRef.current === requestId) {
          setListLoading(false);
        }
      }
    })();
  }, [basePath, employeeId, page, pageSize, projectId, taskSearch]);

  useEffect(() => {
    setTaskSearch(initialTaskSearch);
  }, [initialTaskSearch]);

  const handleTaskSearchChange = (value: string) => {
    setTaskSearch(value);
    const params = new URLSearchParams(window.location.search);
    if (value.trim()) params.set('taskSearch', value.trim());
    else params.delete('taskSearch');
    params.delete('page');
    window.history.replaceState(null, '', `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`);
    setPage(1);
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
      try {
        const response = await requestJson<{ task: WorkspaceProjectMemberTaskDetail }>(
          `${apiBase}/projects/${projectId}/members/${employeeId}/tasks/${taskId}`
        );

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

  const applyPageSize = (nextSize: number) => {
    const sanitized = Math.min(100, Math.max(1, Number.isFinite(nextSize) ? nextSize : 10));
    setListError(null);
    setListLoading(true);
    setPageSize(sanitized);
    setCustomPageSize(String(sanitized));
    setPage(1);
  };

  const goToPage = (nextPage: number) => {
    setListError(null);
    setListLoading(true);
    setPage(nextPage);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
  };

  const drawerTask = taskDetail;

  return (
    <div className="space-y-6">
      <Link href={`${basePath}/projects/${project.id}#team`} className="text-sm font-semibold text-blue-700 hover:underline">
        Back to members
      </Link>

      <PageHeader
        label={`Member - ${project.projectCode}`}
        title={member.employee.displayName}
        subtitle={`${member.employee.jobTitle ?? 'Employee'} - ${member.employee.email}`}
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="kpi-card">
          <p className="section-label">Total tasks</p>
          <p className="mt-4 text-3xl font-semibold text-slate-900">{taskSummary.totalTasks}</p>
          <p className="mt-2 text-sm text-slate-500">Assigned in this project</p>
        </div>
        <div className="kpi-card">
          <p className="section-label">Completed</p>
          <p className="mt-4 text-3xl font-semibold text-slate-900">{taskSummary.completedTasks}</p>
          <p className="mt-2 text-sm text-slate-500">
            {taskSummary.totalTasks
              ? `${String(Math.round((taskSummary.completedTasks / taskSummary.totalTasks) * 100))}% completion rate`
              : 'No tasks yet'}
          </p>
        </div>
        <div className="kpi-card">
          <p className="section-label">Logged hours</p>
          <p className="mt-4 text-3xl font-semibold text-slate-900">
            {formatMinutes(taskSummary.totalTimeLoggedMinutes)}
          </p>
          <p className="mt-2 text-sm text-slate-500">Recorded against project tasks</p>
        </div>
        <div className="kpi-card">
          <p className="section-label">Categories</p>
          <p className="mt-4 text-3xl font-semibold text-slate-900">{taskSummary.categoryCount}</p>
          <p className="mt-2 text-sm text-slate-500">Work classifications used</p>
        </div>
      </section>

      <SectionCard
        title="Category breakdown"
        description="Tasks and time recorded by work category for this employee."
      >
        <div className="table-shell">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              <tr>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Tasks</th>
                <th className="px-5 py-3">Completed</th>
                <th className="px-5 py-3">Logged hours</th>
              </tr>
            </thead>
            <tbody>
              {categoryRows.map((category) => (
                <tr key={category.id} className="border-t border-[color:var(--border)]">
                  <td className="px-5 py-4 font-semibold text-slate-900">{category.name}</td>
                  <td className="px-5 py-4 text-slate-600">{category.tasks}</td>
                  <td className="px-5 py-4 text-slate-600">{category.completed}</td>
                  <td className="px-5 py-4 font-semibold text-slate-700">
                    {formatMinutes(category.minutes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {categoryRows.length === 0 ? (
            <p className="py-8 text-sm text-slate-500">
              No categorized tasks are assigned to this employee in this project.
            </p>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Task details"
        description="Browse the assigned tasks page by page and open any row in a details drawer."
      >
        <label className="mb-4 grid max-w-xl gap-2 text-sm font-medium text-slate-600">
          <span>Search tasks by title</span>
          <input
            type="search"
            value={taskSearch}
            onChange={(event) => handleTaskSearchChange(event.target.value)}
            placeholder="Search by task title"
            aria-label="Search member tasks by title"
            className="control-input"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={pageSizeMode === 'custom' ? 'custom' : String(pageSize)}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'custom') {
                setPageSizeMode('custom');
                return;
              }
              setPageSizeMode('preset');
              applyPageSize(Number(value));
            }}
            className="control-input min-w-[10rem]"
            title="Rows per page"
          >
            {[10, 30, 50].map((option) => (
              <option key={option} value={option}>
                Show {option}
              </option>
            ))}
            <option value="custom">Custom</option>
          </select>

          {pageSizeMode === 'custom' ? (
            <input
              type="number"
              min={1}
              max={100}
              value={customPageSize}
              onChange={(event) => {
                setCustomPageSize(event.target.value);
              }}
              onBlur={() => {
                applyPageSize(Number(customPageSize));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applyPageSize(Number(customPageSize));
                }
              }}
              className="control-input w-28"
              placeholder="1-100"
              title="Custom rows per page"
            />
          ) : null}

          {listLoading ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm">
              <Spinner className="text-blue-600" />
              <span>Loading page...</span>
            </div>
          ) : null}
        </div>

        <div className="table-shell relative mt-6 overflow-x-auto">
          {listLoading ? (
            <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-center border-b border-blue-100 bg-white/80 px-4 py-3 backdrop-blur-sm">
              <div className="inline-flex items-center gap-3 rounded-full bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm">
                <Spinner className="text-blue-600" />
              </div>
            </div>
          ) : null}
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Task</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">End date</th>
                <th className="px-4 py-3 font-semibold">Actual end date</th>
                <th className="px-4 py-3 font-semibold">Estimated time</th>
                <th className="px-4 py-3 font-semibold">Logged hours</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            {listLoading ? (
              <tbody>
                <tr>
                  <td colSpan={8} className="px-4 py-10">
                    <div className="flex items-center justify-center gap-3 rounded-2xl border border-dashed border-blue-200 bg-blue-50/60 px-4 py-8 text-sm font-medium text-blue-700">
                      <Spinner className="text-blue-600" />
                      <span>Loading the next page of tasks...</span>
                    </div>
                  </td>
                </tr>
              </tbody>
            ) : (
            <tbody>
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No tasks found for this member.
                  </td>
                </tr>
              ) : (
                tasks.map((task: WorkspaceProjectMemberTaskSummary) => (
                  <tr
                    key={task.id}
                    className={[
                      'border-t border-[color:var(--border)]',
                      selectedTaskId === task.id ? 'bg-[color:var(--brand-soft)]' : ''
                    ].join(' ')}
                  >
                    <td className="max-w-[24rem] px-4 py-4">
                      <p className="font-semibold text-slate-900">{task.title}</p>
                      {task.description ? (
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                          {task.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 text-slate-600">{task.category.name}</td>
                    <td className="px-4 py-4 capitalize text-slate-600">
                      {task.status.replaceAll('_', ' ')}
                    </td>
                    <td className="px-4 py-4 text-slate-600">{formatDate(task.dueDate)}</td>
                    <td className="px-4 py-4 text-slate-600">{formatActualEndDate(task.actualEndDate)}</td>
                    <td className="px-4 py-4 text-slate-600">
                      {task.estimatedMinutes === null ? 'Not estimated' : formatMinutes(task.estimatedMinutes)}
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-700">
                      {formatMinutes(task.totalTimeLoggedMinutes)}
                    </td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => {
                          loadTaskDetail(task.id);
                        }}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            )}
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Page {pagination.page} of {pagination.totalPages} - {pagination.total} tasks
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              className="btn-secondary"
              disabled={listLoading || pagination.page <= 1}
              onClick={() => {
                goToPage(Math.max(1, page - 1));
              }}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={listLoading || pagination.page >= pagination.totalPages}
              onClick={() => {
                goToPage(Math.min(pagination.totalPages, page + 1));
              }}
            >
              Next
            </button>
          </div>
        </div>

        {listError ? (
          <p ref={listErrorRef} className="feedback-error mt-4" role="alert">
            {listError}
          </p>
        ) : null}
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            className="app-drawer-backdrop"
            aria-label="Close task details"
            onClick={closeDrawer}
          />
          <aside
            className="app-drawer-panel xl:max-w-5xl"
            role="dialog"
            aria-modal="true"
            aria-label="Task details"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Task details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {drawerTask?.title ?? 'Loading task'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Review the full task record, logs, activity, and review history.
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            {taskError ? <p className="feedback-error mt-6">{taskError}</p> : null}

            {taskLoading && !drawerTask ? (
              <div className="mt-8 flex min-h-40 items-center justify-center" role="status">
                <p className="text-sm text-slate-600">Loading task details...</p>
              </div>
            ) : drawerTask ? (
              <div className="mt-8 space-y-6">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['Status', labelize(drawerTask.status)],
                    ['Priority', labelize(drawerTask.priority)],
                    ['Category', drawerTask.category.name],
                    ['Assignee', drawerTask.assignee.displayName],
                    ['Due date', formatDate(drawerTask.dueDate)],
                    ['Start date', formatDate(drawerTask.startDate)],
                    ['Completed', formatDateTime(drawerTask.completedAt)],
                    ['Logged time', formatMinutes(drawerTask.totalTimeLoggedMinutes)]
                  ].map(([label, value]) => (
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
                    {drawerTask.description ?? 'No task description was added.'}
                  </p>
                </section>

                <section className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="section-label">Assignment</p>
                    <div className="mt-3 space-y-3 text-sm text-slate-600">
                      <p>
                        <span className="font-semibold text-slate-900">Assigned by:</span>{' '}
                        {drawerTask.assignedBy.displayName}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Created by:</span>{' '}
                        {drawerTask.createdBy.displayName}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Created at:</span>{' '}
                        {formatDateTime(drawerTask.createdAt)}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Updated at:</span>{' '}
                        {formatDateTime(drawerTask.updatedAt)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4">
                    <p className="section-label">Task record</p>
                    <div className="mt-3 space-y-3 text-sm text-slate-600">
                      <p>
                        <span className="font-semibold text-slate-900">Task ID:</span>{' '}
                        {drawerTask.id}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Project:</span>{' '}
                        {data.data.projectCode} - {data.data.name}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">Member note:</span>{' '}
                        {member.note ?? 'No note added.'}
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
                    {drawerTask.timeLogs.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No time logs yet.</p>
                    ) : (
                      drawerTask.timeLogs.map((entry) => (
                        <article key={entry.id} className="rounded-2xl border bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-slate-900">
                                {formatMinutes(entry.minutesSpent)}
                              </p>
                              <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                {formatDateTime(entry.logDate)}
                              </p>
                            </div>
                            <p className="text-sm text-slate-600">{entry.employee.displayName}</p>
                          </div>
                          <div className="mt-3 rounded-xl bg-slate-50 p-3">
                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                              Notes
                            </p>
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
                    {drawerTask.reviews.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No reviews yet.</p>
                    ) : (
                      drawerTask.reviews.map((review) => (
                        <article key={review.id} className="rounded-2xl border border-slate-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <p className="section-label">Review cycle {review.cycleNumber}</p>
                              <p className="mt-1 font-semibold text-slate-900">
                                {labelize(review.status)}
                              </p>
                              <p className="text-xs text-slate-500 mt-1">
                                Reviewer: <span className="font-semibold text-slate-700">{review.reviewer.displayName}</span> · Submitted by: <span className="font-semibold text-slate-700">{review.submittedBy.displayName}</span>
                              </p>
                            </div>
                            <p className="text-xs text-[color:var(--text-muted)]">
                              {formatDateTime(review.submittedAt)}
                            </p>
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
                                     {formatDateTime(comment.createdAt)}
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
                    {drawerTask.activity.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No activity yet.</p>
                    ) : (
                      drawerTask.activity.map((entry) => (
                        <article key={entry.id} className="rounded-2xl border bg-white p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <p className="font-semibold text-slate-900">
                              {labelize(entry.eventType.replace('work_', ''))}
                            </p>
                            <p className="text-xs text-[color:var(--text-muted)]">
                              {formatDateTime(entry.createdAt)}
                            </p>
                          </div>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            {entry.actor.displayName}
                          </p>
                          {typeof entry.metadata.completionNote === 'string' &&
                          entry.metadata.completionNote ? (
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
