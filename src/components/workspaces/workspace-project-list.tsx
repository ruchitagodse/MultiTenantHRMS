"use client";

import { useState, useMemo, useEffect, type SyntheticEvent } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { WorkspaceProjectListSummary, WorkspaceProjectsResponse } from '@/modules/workspaces';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';
import { TableLoading } from '@/components/ui/table-loading';
import { WorkspaceTabs } from '@/components/workspaces/workspace-tabs';

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const visibleMemberCount = 3;
type ProjectStatusFilter = 'all' | 'planned' | 'active' | 'completed' | 'on_hold';

const fetchWorkspaceProjects = async (query: string): Promise<WorkspaceProjectsResponse> => {
  const response = await fetch(`/api/tenant/workspaces/projects${query ? `?${query}` : ''}`, {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error('Unable to load projects');
  }

  return response.json() as Promise<WorkspaceProjectsResponse>;
};

const setUrlQuery = (pathname: string, query: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  const nextUrl = query ? `${pathname}?${query}` : pathname;
  window.history.replaceState(null, '', nextUrl);
};


export function WorkspaceProjects({ response, memberOptions: availableMembers }: { response: WorkspaceProjectsResponse; memberOptions: Array<{ id: string; displayName: string }> }) {
  const [projectResponse, setProjectResponse] = useState(response);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get('search') ?? '';
  const initialMemberIds = (searchParams.get('members') ?? '').split(',').filter(Boolean);
  const initialStatus = searchParams.get('status') === 'planned' || searchParams.get('status') === 'active' || searchParams.get('status') === 'completed' || searchParams.get('status') === 'on_hold'
    ? (searchParams.get('status') as ProjectStatusFilter)
    : 'all';
  const { data: projects, meta } = projectResponse;
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [memberFilter, setMemberFilter] = useState<string[]>([]);
  const [memberInput, setMemberInput] = useState<string[]>([]);
  const [initializedMembers, setInitializedMembers] = useState(false);
  const [memberListProject, setMemberListProject] = useState<WorkspaceProjectListSummary | null>(null);
  const [pageSizeInput, setPageSizeInput] = useState(String(response.meta.pageSize));
  const [isPending, setIsPending] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ProjectStatusFilter>(initialStatus);
  const [error, setError] = useState<string | null>(null);

  const stats = projectResponse.summary;

  const uniqueMembers = availableMembers;

  const memberOptions = useMemo(() => {
    return uniqueMembers.map((m) => ({
      value: m.id,
      label: m.displayName
    }));
  }, [uniqueMembers]);

  useEffect(() => {
    if (uniqueMembers.length > 0 && !initializedMembers) {
      const selectedMembers = initialMemberIds.length ? uniqueMembers.map((member) => member.id).filter((id) => initialMemberIds.includes(id)) : uniqueMembers.map((m) => m.id);
      // The member options arrive from the server-provided project list; initialize the draft and applied filters once they exist.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMemberFilter(selectedMembers);
      setMemberInput(selectedMembers);
      setInitializedMembers(true);
    }
  }, [uniqueMembers, initializedMembers, initialMemberIds.join(',')]);

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const matchesSearch =
        project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        project.projectCode.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesMember =
        uniqueMembers.length === 0 || memberFilter.length === 0
          ? true
          : (memberFilter.length === uniqueMembers.length ||
             project.members.some((m) => memberFilter.includes(m.employee.id)));

      return matchesSearch && matchesMember;
    });
  }, [projects, searchQuery, memberFilter, uniqueMembers.length]);

  const buildQueryString = ({
    search,
    members,
    page,
    pageSize,
    status
  }: {
    search: string;
    members: string[];
    page: number;
    pageSize: number;
    status: ProjectStatusFilter;
  }) => {
    const params = new URLSearchParams();

    if (search) {
      params.set('search', search);
    }

    if (members.length && members.length < uniqueMembers.length) {
      params.set('members', members.join(','));
    }

    if (status !== 'all') {
      params.set('status', status);
    }

    if (page > 1) {
      params.set('page', String(page));
    }

    if (pageSize !== 25) {
      params.set('pageSize', String(pageSize));
    }

    return params.toString();
  };

  const loadProjects = async ({
    search,
    members,
    page,
    pageSize,
    status
  }: {
    search: string;
    members: string[];
    page: number;
    pageSize: number;
    status: ProjectStatusFilter;
  }) => {
    const query = buildQueryString({ search, members, page, pageSize, status });

    setIsPending(true);
    setError(null);
    try {
      const nextResponse = await fetchWorkspaceProjects(query);
      setProjectResponse(nextResponse);
      setSearchQuery(search);
      setMemberFilter(members);
      setPageSizeInput(String(pageSize));
      setStatusFilter(status);
      setUrlQuery(pathname, query);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load projects');
    } finally {
      setIsPending(false);
    }
  };

  const applyFilters = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextSearch = searchInput.trim();
    const nextPageSize = Number(pageSizeInput) || meta.pageSize;
    void loadProjects({
      search: nextSearch,
      members: memberInput,
      page: 1,
      pageSize: nextPageSize,
      status: statusFilter
    });
  };

  const resetFilters = () => {
    const allMembers = uniqueMembers.map((member) => member.id);
    setSearchInput('');
    setMemberInput(allMembers);
    void loadProjects({
      search: '',
      members: allMembers,
      page: 1,
      pageSize: 25,
      status: 'all'
    });
  };

  return (
    <div className="space-y-6">
      <WorkspaceTabs active="projects" />
      <PageHeader
        label="Workspaces / Projects"
        title="Delivery projects"
        subtitle="Open a project to view its dashboard, manage categories, and add project members."
        actions={<Link href="/app/workspaces/projects/new" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Add project</Link>}
      />

      {error ? <p className="feedback-error">{error}</p> : null}

      {/* KPI Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => {
            void loadProjects({ search: searchQuery, members: memberFilter, page: 1, pageSize: meta.pageSize, status: 'all' });
          }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${statusFilter === 'all' ? 'border-rose-400 bg-rose-50/70' : 'border-slate-200 bg-white hover:border-slate-300'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Total Projects</span>
          <p className="mt-2 text-2xl font-bold text-slate-900">{stats.total}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            void loadProjects({ search: searchQuery, members: memberFilter, page: 1, pageSize: meta.pageSize, status: 'planned' });
          }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${statusFilter === 'planned' ? 'border-violet-300 bg-violet-50/70' : 'border-slate-200 bg-white hover:border-violet-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Planned</span>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-violet-500" />
            {stats.planned}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            void loadProjects({ search: searchQuery, members: memberFilter, page: 1, pageSize: meta.pageSize, status: 'active' });
          }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${statusFilter === 'active' ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-white hover:border-emerald-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Active</span>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
            {stats.active}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            void loadProjects({ search: searchQuery, members: memberFilter, page: 1, pageSize: meta.pageSize, status: 'completed' });
          }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${statusFilter === 'completed' ? 'border-sky-300 bg-sky-50/70' : 'border-slate-200 bg-white hover:border-sky-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Completed</span>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {stats.completed}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            void loadProjects({ search: searchQuery, members: memberFilter, page: 1, pageSize: meta.pageSize, status: 'on_hold' });
          }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${statusFilter === 'on_hold' ? 'border-amber-300 bg-amber-50/70' : 'border-slate-200 bg-white hover:border-amber-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">On Hold / Delayed</span>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {stats.onHold}
          </p>
        </button>
      </div>

      <SectionCard title="All projects" description="Each project opens into its own dedicated workspace.">
        <div className="space-y-4">
          {/* Search & Filters Controls */}
          <form onSubmit={applyFilters} className="grid gap-4 lg:grid-cols-3">
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Search projects<input type="text" placeholder="Name or project code" value={searchInput} onChange={(event) => { setSearchInput(event.target.value); }} disabled={isPending} className="control-input normal-case tracking-normal font-medium" /></label>
            <div className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500"><span>Members</span><div className="normal-case tracking-normal font-medium"><CheckboxDropdown label="" placeholder="Select members" selectedValues={memberInput} onChange={setMemberInput} options={memberOptions} clearable disabled={isPending} /></div></div>
            <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Rows per page<select name="pageSize" value={pageSizeInput} onChange={(event) => { setPageSizeInput(event.target.value); }} disabled={isPending} className="control-input normal-case tracking-normal font-medium"><option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option></select></label>
            <div className="flex items-end justify-end gap-3 lg:col-span-3"><button type="submit" disabled={isPending} className="btn-primary">{isPending ? 'Applying…' : 'Apply filters'}</button><button type="button" onClick={resetFilters} disabled={isPending} className="btn-secondary">Reset</button></div>
          </form>

          {filteredProjects.length ? (
            <div className="table-shell relative" aria-busy={isPending}>
              <TableLoading pending={isPending} />
              <table className={isPending ? 'w-full min-w-[860px] text-left text-sm opacity-50' : 'w-full min-w-[860px] text-left text-sm'}>
                <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Project</th>
                    <th className="px-5 py-3 font-semibold">Client</th>
                    <th className="px-5 py-3 font-semibold">Project Manager</th>
                    <th className="px-5 py-3 font-semibold">Team</th>
                    <th className="px-5 py-3 font-semibold">Target</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProjects.map((project) => (
                    <tr key={project.id} className="border-t border-[color:var(--border)]">
                      <td className="px-5 py-4">
                        <Link
                          href={`/app/workspaces/projects/${project.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-slate-900 hover:text-blue-700 hover:underline"
                        >
                          {project.name}
                          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0">
                            <path d="M6 14 14 6M8 6h6v6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
                          </svg>
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">{project.projectCode}</p>
                      </td>
                      <td className="px-5 py-4 text-slate-700">{project.client.displayName}</td>
                      <td className="px-5 py-4 text-slate-700">
                        {project.manager ? (
                          <div className="flex items-center gap-3">
                            <EmployeeAvatar
                              displayName={project.manager.displayName}
                              profilePhotoUrl={project.manager.profilePhotoUrl}
                              className="h-8 w-8 text-[10px] shrink-0 shadow-sm"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 leading-none">
                                {project.manager.displayName}
                              </p>
                              <p className="mt-1 truncate text-xs text-slate-500 leading-none">
                                {project.manager.email}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-sm">Not assigned</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        {project.members.length ? (
                          <button
                            type="button"
                            onClick={() => { setMemberListProject(project); }}
                            className="flex items-center gap-2 hover:opacity-80 transition text-left"
                            title="Click to view all project members"
                          >
                            <div className="flex items-center -space-x-2">
                              {project.members.slice(0, visibleMemberCount).map((member) => (
                                <EmployeeAvatar
                                  key={member.id}
                                  displayName={member.employee.displayName}
                                  profilePhotoUrl={member.employee.profilePhotoUrl}
                                  className="h-8 w-8 border border-white text-[10px] shadow-sm shrink-0"
                                />
                              ))}
                            </div>
                            {project.members.length > visibleMemberCount && (
                              <span className="inline-flex shrink-0 rounded-full border border-dashed border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                +{project.members.length - visibleMemberCount}
                              </span>
                            )}
                          </button>
                        ) : (
                          <span className="text-slate-400 italic text-sm">No members</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-slate-600">{formatDate(project.targetDate)}</td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {label(project.status)}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/app/workspaces/projects/${project.id}`}
                          className="inline-flex rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-blue-300 hover:text-blue-700"
                        >
                          Open project
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
              <p className="text-lg font-semibold text-slate-900">No projects found</p>
              <p className="mt-2 text-sm text-slate-600">
                No delivery projects match your current search and filter settings.
              </p>
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600">
            <p>{meta.total === 0 ? 'No projects to show' : `Showing ${(meta.page - 1) * meta.pageSize + 1}–${Math.min(meta.page * meta.pageSize, meta.total)} of ${meta.total}`}</p>
            <div className="flex items-center gap-3">
              <button type="button" disabled={isPending || meta.page <= 1} onClick={() => { void loadProjects({ search: searchQuery, members: memberFilter, page: meta.page - 1, pageSize: meta.pageSize, status: statusFilter }); }} className="btn-secondary disabled:pointer-events-none disabled:opacity-50">Previous</button>
              <span>Page {meta.page} of {meta.totalPages}</span>
              <button type="button" disabled={isPending || meta.page >= meta.totalPages} onClick={() => { void loadProjects({ search: searchQuery, members: memberFilter, page: meta.page + 1, pageSize: meta.pageSize, status: statusFilter }); }} className="btn-secondary disabled:pointer-events-none disabled:opacity-50">Next</button>
            </div>
          </div>
        </div>
      </SectionCard>

      {memberListProject && (
        <Modal
          title={`${memberListProject.name} Members`}
          description="List of all employees added to this workspace project."
          onClose={() => { setMemberListProject(null); }}
          variant="popup"
        >
          <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
            {memberListProject.members.map((member) => (
              <div key={member.id} className="flex items-center justify-between gap-4 p-3 rounded-2xl border border-slate-100 hover:bg-slate-50 transition bg-white shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <EmployeeAvatar
                    displayName={member.employee.displayName}
                    profilePhotoUrl={member.employee.profilePhotoUrl}
                    className="h-10 w-10 text-[11px] shrink-0 shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 leading-tight">
                      {member.employee.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-1">
                      {member.employee.email}
                    </p>
                  </div>
                </div>
                {/* Role Badge */}
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] ${
                  member.note === 'Project manager'
                    ? 'bg-blue-50 text-blue-700 border border-blue-200/50'
                    : 'bg-slate-100 text-slate-700'
                }`}>
                  {member.note === 'Project manager' ? 'Manager' : 'Member'}
                </span>
              </div>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

type ModalProps = {
  title: string;
  description: string;
  children: React.ReactNode;
  onClose: () => void;
  panelClassName?: string;
  variant?: 'drawer' | 'popup';
  showHeaderClose?: boolean;
};

function Modal({
  title,
  description,
  children,
  onClose,
  panelClassName,
  variant = 'drawer',
  showHeaderClose = true
}: ModalProps) {
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose]);

  if (variant === 'popup') {
    return (
      <>
        <button
          type="button"
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[70] cursor-default w-full h-full border-none outline-none"
          aria-label={`Close ${title}`}
          onClick={onClose}
        />
        <div 
          className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6"
          onClick={onClose}
        >
          <div
            className={
              panelClassName ??
              'relative z-[81] w-full max-w-lg rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-2xl'
            }
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => { e.stopPropagation(); }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
              <div className="space-y-1">
                <h3 className="text-lg font-bold tracking-tight text-slate-900">{title}</h3>
                {description ? <p className="text-xs text-slate-500">{description}</p> : null}
              </div>
              {showHeaderClose ? (
                <button type="button" className="btn-secondary !px-3 !py-1.5 !text-xs" onClick={onClose}>
                  Close
                </button>
              ) : null}
            </div>
            <div>{children}</div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[70] cursor-default w-full h-full border-none outline-none"
        aria-label={`Close ${title}`}
        onClick={onClose}
      />
      <aside
        className={panelClassName ?? 'app-drawer-panel xl:max-w-4xl'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            {description ? <p className="section-label">{description}</p> : null}
            <h3 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h3>
          </div>
          {showHeaderClose ? (
            <button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose}>
              Close
            </button>
          ) : null}
        </div>
        <div className="mt-6">{children}</div>
      </aside>
    </>
  );
}
