"use client";

import Link from 'next/link';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { TableLoading } from '@/components/ui/table-loading';
import { WorkspaceTabs } from '@/components/workspaces/workspace-tabs';
import type {
  WorkspaceActivityEvent,
  WorkspaceDashboardResponse,
  WorkspaceProjectSummary
} from '@/modules/workspaces';

const date = (value: string | null) => value ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value)) : 'Not set';
const dateTime = (value: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date(value));
const words = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const button = 'inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700';
const ghostButton = 'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

type ProjectStatusFilter = 'all' | 'planned' | 'active' | 'completed' | 'on_hold';
type ActivityActionFilter = 'created' | 'updated' | null;

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'success' | 'warning' | 'brand' | 'danger' | 'neutral' }) {
  const style = tone === 'success' ? 'bg-emerald-50 text-emerald-700' : tone === 'warning' ? 'bg-amber-50 text-amber-700' : tone === 'brand' ? 'bg-blue-50 text-blue-700' : tone === 'danger' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{children}</span>;
}

function ProjectStatus({ status }: { status: WorkspaceProjectSummary['status'] }) {
  return <Badge tone={status === 'active' ? 'success' : status === 'planned' ? 'brand' : status === 'on_hold' ? 'warning' : 'neutral'}>{words(status)}</Badge>;
}

function ActivityList({ events }: { events: WorkspaceActivityEvent[] }) {
  if (!events.length) return <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center text-sm text-slate-500">No workspace activity has been recorded yet.</div>;
  return <div className="divide-y divide-slate-100">{events.map((event) => <article key={event.id} className="flex gap-4 py-4 first:pt-0 last:pb-0"><div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-500"/><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{event.summary}</p><p className="mt-1 text-sm text-slate-500">{event.actor.displayName} · {dateTime(event.occurredAt)}</p>{event.project ? <Link href={`/app/workspaces/projects/${event.project.id}`} className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline">{event.project.projectCode}</Link> : null}</div></article>)}</div>;
}

function ProjectRows({ projects }: { projects: WorkspaceProjectSummary[] }) {
  if (!projects.length) return <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center"><p className="font-semibold text-slate-900">No projects yet</p><p className="mt-2 text-sm text-slate-500">Create a delivery project to see your portfolio here.</p><Link href="/app/workspaces/projects/new" className={`${button} mt-5`}>Create project</Link></div>;
  return <div className="table-shell"><table className="w-full min-w-[760px] text-left text-sm"><thead className="sticky top-0 z-20 bg-[color:var(--surface-muted)] text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3 font-semibold">Project</th><th className="px-5 py-3 font-semibold">Client</th><th className="px-5 py-3 font-semibold">Target</th><th className="px-5 py-3 font-semibold">Members</th><th className="px-5 py-3 font-semibold">Status</th></tr></thead><tbody>{projects.map((project) => <tr key={project.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><Link className="font-semibold text-slate-900 hover:text-blue-700" href={`/app/workspaces/projects/${project.id}`}>{project.name}</Link><p className="mt-1 text-xs text-slate-500">{project.projectCode}</p></td><td className="px-5 py-4"><Link className="text-slate-700 hover:text-blue-700" href={`/app/workspaces/clients/${project.client.id}`}>{project.client.displayName}</Link></td><td className="px-5 py-4 text-slate-600">{date(project.targetDate)}</td><td className="px-5 py-4 text-slate-600">{project.memberCount}</td><td className="px-5 py-4"><ProjectStatus status={project.status}/></td></tr>)}</tbody></table></div>;
}

const fetchWorkspaceDashboard = async (query: string): Promise<WorkspaceDashboardResponse> => {
  const response = await fetch(`/api/tenant/workspaces/dashboard${query ? `?${query}` : ''}`, {
    credentials: 'include'
  });

  if (!response.ok) {
    throw new Error('Unable to load workspace dashboard');
  }

  return response.json() as Promise<WorkspaceDashboardResponse>;
};

const setUrlQuery = (pathname: string, query: string) => {
  if (typeof window === 'undefined') {
    return;
  }

  const nextUrl = query ? `${pathname}?${query}` : pathname;
  window.history.replaceState(null, '', nextUrl);
};

export function WorkspaceDashboardClient({ response }: { response: WorkspaceDashboardResponse }) {
  const pathname = usePathname();
  const [dashboardResponse, setDashboardResponse] = useState(response);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activityActionInput, setActivityActionInput] = useState<ActivityActionFilter>(response.data.activityMeta.action);

  const { summary, projects, projectMeta, recentActivity, activityMeta } = dashboardResponse.data;

  useEffect(() => {
    setActivityActionInput(activityMeta.action);
  }, [activityMeta.action]);

  const buildQueryString = ({
    projectStatus,
    activityAction,
    activityPage
  }: {
    projectStatus: ProjectStatusFilter;
    activityAction: ActivityActionFilter;
    activityPage: number;
  }) => {
    const params = new URLSearchParams();

    if (projectStatus !== 'all') {
      params.set('projectStatus', projectStatus);
    }

    if (activityAction) {
      params.set('activityAction', activityAction);
    }

    if (activityPage > 1) {
      params.set('activityPage', String(activityPage));
    }

    return params.toString();
  };

  const loadDashboard = async ({
    projectStatus,
    activityAction,
    activityPage
  }: {
    projectStatus: ProjectStatusFilter;
    activityAction: ActivityActionFilter;
    activityPage: number;
  }) => {
    const query = buildQueryString({ projectStatus, activityAction, activityPage });

    setIsPending(true);
    setError(null);
    try {
      const nextResponse = await fetchWorkspaceDashboard(query);
      setDashboardResponse(nextResponse);
      setUrlQuery(pathname, query);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load workspace dashboard');
    } finally {
      setIsPending(false);
    }
  };

  const applyActivityFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void loadDashboard({
      projectStatus: projectMeta.status ?? 'all',
      activityAction: activityActionInput,
      activityPage: 1
    });
  };

  const projectDescription = projectMeta.status === 'planned'
    ? `Showing the most recently updated planned projects (${projectMeta.totalMatching} total).`
    : projectMeta.status === 'active'
      ? `Showing the most recently updated active projects (${projectMeta.totalMatching} total).`
      : projectMeta.status === 'completed'
        ? `Showing the most recently updated completed projects (${projectMeta.totalMatching} total).`
        : projectMeta.status === 'on_hold'
          ? `Showing the most recently updated on-hold projects (${projectMeta.totalMatching} total).`
          : `Showing the most recently updated delivery projects (${projectMeta.totalMatching} total).`;

  return (
    <div className="space-y-6">
      <WorkspaceTabs active="dashboard" />
      <PageHeader
        label="Workspaces"
        title="Client delivery at a glance"
        subtitle="Keep project-service clients, their projects, members, and activity in one place."
        actions={<><Link className={ghostButton} href="/app/workspaces/clients?drawer=add">Add client</Link><Link className={ghostButton} href="/app/workspaces/clients">View clients</Link><Link className={button} href="/app/workspaces/projects/new">Create project</Link></>}
      />

      {error ? <p className="feedback-error">{error}</p> : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-2">
        <StatCard label="Active customers" value={summary.activeCustomers} hint="Current active customer records in this workspace." tone="brand" />
        <StatCard label="Project members" value={summary.teamMembers} hint="Unique members assigned across workspace projects." tone="neutral" />
      </section>

      <SectionCard title="Project overview" description="Use these KPIs to filter the projects table below.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="All projects" value={summary.totalProjects} hint="Show every project in the table below." tone="brand" selected={projectMeta.status === 'all'} onClick={() => { void loadDashboard({ projectStatus: 'all', activityAction: activityMeta.action, activityPage: 1 }); }} />
          <StatCard label="Planned" value={summary.plannedProjects} hint="Show only planned projects in the table below." tone="warning" selected={projectMeta.status === 'planned'} onClick={() => { void loadDashboard({ projectStatus: 'planned', activityAction: activityMeta.action, activityPage: 1 }); }} />
          <StatCard label="Active" value={summary.activeProjects} hint="Show only active projects in the table below." tone="success" selected={projectMeta.status === 'active'} onClick={() => { void loadDashboard({ projectStatus: 'active', activityAction: activityMeta.action, activityPage: 1 }); }} />
          <StatCard label="Completed" value={summary.completedProjects} hint="Show only completed projects in the table below." tone="success" selected={projectMeta.status === 'completed'} onClick={() => { void loadDashboard({ projectStatus: 'completed', activityAction: activityMeta.action, activityPage: 1 }); }} />
          <StatCard label="On hold" value={summary.onHoldProjects} hint="Show only on-hold projects in the table below." tone="warning" selected={projectMeta.status === 'on_hold'} onClick={() => { void loadDashboard({ projectStatus: 'on_hold', activityAction: activityMeta.action, activityPage: 1 }); }} />
        </div>
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
        <SectionCard title="Projects" description={projectDescription}>
          <div className="relative" aria-busy={isPending}>
            <TableLoading pending={isPending} />
            <div className={isPending ? 'opacity-50' : undefined}>
              <ProjectRows projects={projects} />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Recent activity" description="Recent client and project changes.">
          <div className="relative" aria-busy={isPending}>
            <TableLoading pending={isPending} />
            <div className={isPending ? 'opacity-50' : undefined}>
              <form onSubmit={applyActivityFilter} className="mb-5 flex flex-wrap items-end gap-3">
                <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Filter action<select name="activityAction" value={activityActionInput ?? ''} onChange={(event) => { setActivityActionInput(event.target.value === 'created' || event.target.value === 'updated' ? event.target.value : null); }} className="control-input min-w-44 normal-case tracking-normal" disabled={isPending}><option value="">All activity</option><option value="created">Created</option><option value="updated">Updated</option></select></label>
                <button type="submit" className={ghostButton} disabled={isPending}>Apply</button>
              </form>
              <ActivityList events={recentActivity} />
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-slate-600">
                <span>Page {activityMeta.page} of {activityMeta.totalPages}</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { void loadDashboard({ projectStatus: projectMeta.status ?? 'all', activityAction: activityMeta.action, activityPage: Math.max(1, activityMeta.page - 1) }); }} disabled={isPending || activityMeta.page <= 1} className={`${ghostButton} disabled:pointer-events-none disabled:opacity-50`}>Previous</button>
                  <button type="button" onClick={() => { void loadDashboard({ projectStatus: projectMeta.status ?? 'all', activityAction: activityMeta.action, activityPage: Math.min(activityMeta.totalPages, activityMeta.page + 1) }); }} disabled={isPending || activityMeta.page >= activityMeta.totalPages} className={`${ghostButton} disabled:pointer-events-none disabled:opacity-50`}>Next</button>
                </div>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
