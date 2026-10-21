"use client";

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceClientSummary, WorkspaceProjectListSummary } from '@/modules/workspaces';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';
import { CheckboxDropdown } from '@/components/shared/checkbox-dropdown';

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const visibleMemberCount = 3;

export function EssWorkspaceClients({ clients }: { clients: WorkspaceClientSummary[] }) {
  return <div className="space-y-6">
    <PageHeader label="Workspaces / Clients" title="Project clients" subtitle="Read-only clients connected to projects you can access."/>
    <SectionCard title="Accessible clients" description="Client administration remains in the tenant workspace.">
      <div className="grid gap-4 lg:grid-cols-2">{clients.map((client) => <article key={client.id} className="rounded-2xl border border-slate-200 p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold tracking-wider text-slate-500">{client.clientCode}</p><h2 className="mt-2 text-lg font-semibold text-slate-900">{client.displayName}</h2><p className="mt-1 text-sm text-slate-500">{client.industry ?? 'Industry not set'}</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{client.status}</span></div><div className="mt-5 border-t border-slate-100 pt-4 text-sm"><p className="text-slate-500">Primary contact</p><p className="mt-1 font-semibold text-slate-800">{client.primaryContact?.name ?? 'Not available'}</p><p className="mt-1 text-slate-500">{client.activeProjectCount} accessible active project{client.activeProjectCount === 1 ? '' : 's'}</p></div></article>)}</div>
    </SectionCard>
  </div>;
}

export function EssWorkspaceProjects({ projects, isManager }: { projects: WorkspaceProjectListSummary[]; isManager: boolean }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState<string[]>([]);
  const [initializedMembers, setInitializedMembers] = useState(false);
  const [memberListProject, setMemberListProject] = useState<WorkspaceProjectListSummary | null>(null);

  const stats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => p.status === 'active').length;
    const completed = projects.filter((p) => p.status === 'completed').length;
    const onHold = projects.filter((p) => p.status === 'on_hold').length;
    return { total, active, completed, onHold };
  }, [projects]);

  const uniqueMembers = useMemo(() => {
    const membersMap = new Map<string, { id: string; displayName: string }>();
    for (const project of projects) {
      for (const m of project.members) {
        membersMap.set(m.employee.id, {
          id: m.employee.id,
          displayName: m.employee.displayName
        });
      }
    }
    return Array.from(membersMap.values()).sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [projects]);

  const memberOptions = useMemo(() => {
    return uniqueMembers.map((m) => ({
      value: m.id,
      label: m.displayName
    }));
  }, [uniqueMembers]);

  useEffect(() => {
    if (uniqueMembers.length > 0 && !initializedMembers) {
      setMemberFilter(uniqueMembers.map((m) => m.id));
      setInitializedMembers(true);
    }
  }, [uniqueMembers, initializedMembers]);

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const matchesSearch =
        project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        project.projectCode.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesMember =
        memberFilter.length === 0
          ? false
          : (memberFilter.length === uniqueMembers.length ||
             project.members.some((m) => memberFilter.includes(m.employee.id)));
      
      return matchesSearch && matchesMember;
    });
  }, [projects, searchQuery, memberFilter, uniqueMembers.length]);

  return (
    <div className="space-y-6">
      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5">
        <Link href="/ess/workspaces" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Overview</Link>
        <Link href="/ess/workspaces/clients" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Clients</Link>
        <Link href="/ess/workspaces/projects" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Projects</Link>
      </nav>

      <PageHeader
        label="Workspaces / Projects"
        title={isManager ? 'Managed and assigned projects' : 'Assigned projects'}
        subtitle="Only projects available through project management or active membership are shown."
        actions={isManager ? <Link href="/ess/workspaces/projects/new" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Create project</Link> : undefined}
      />

      {/* KPI Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Total Projects</span>
          <p className="mt-2 text-2xl font-bold text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Active</span>
          <p className="mt-2 text-2xl font-bold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
            {stats.active}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Completed</span>
          <p className="mt-2 text-2xl font-bold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {stats.completed}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">On Hold / Delayed</span>
          <p className="mt-2 text-2xl font-bold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {stats.onHold}
          </p>
        </div>
      </div>

      <SectionCard title="Projects">
        <div className="space-y-4">
          {/* Search & Filters Controls */}
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-slate-50 border border-slate-200/60 p-4 rounded-2xl">
            <div className="relative w-full sm:max-w-xs">
              <input
                type="text"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-slate-800 transition"
              />
              <svg
                className="absolute left-3.5 top-2.5 h-5 w-5 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto shrink-0">
              <div className="w-full sm:w-64 text-left">
                <CheckboxDropdown
                  label="Members"
                  placeholder="Select members"
                  selectedValues={memberFilter}
                  onChange={setMemberFilter}
                  options={memberOptions}
                  emptyMeansAll
                  clearable
                />
              </div>
            </div>
          </div>

          {filteredProjects.length ? (
            <div className="table-shell">
              <table className="w-full min-w-[760px] text-left text-sm">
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
                          href={`/ess/workspaces/projects/${project.id}`}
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
                            onClick={() => setMemberListProject(project)}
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
                      <td className="px-5 py-4 text-slate-600">{date(project.targetDate)}</td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                          {label(project.status)}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Link
                          href={`/ess/workspaces/projects/${project.id}`}
                          className="inline-flex rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-800 transition hover:border-blue-300 hover:text-blue-700"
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
        </div>
      </SectionCard>

      {memberListProject && (
        <Modal
          title={`${memberListProject.name} Members`}
          description="List of all employees added to this workspace project."
          onClose={() => setMemberListProject(null)}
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
        <div className="fixed inset-0 z-[80] flex items-center justify-center px-4 py-6" onClick={onClose}>
          <div
            className={
              panelClassName ??
              'relative z-[81] w-full max-w-lg rounded-[1.5rem] border border-[color:var(--border)] bg-white p-6 shadow-2xl'
            }
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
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
