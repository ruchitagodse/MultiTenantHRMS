import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceClientSummary, WorkspaceProjectSummary } from '@/modules/workspaces';

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

export function EssWorkspaceClients({ clients }: { clients: WorkspaceClientSummary[] }) {
  return <div className="space-y-6">
    <PageHeader label="Workspaces / Clients" title="Project clients" subtitle="Read-only clients connected to projects you can access."/>
    <SectionCard title="Accessible clients" description="Client administration remains in the tenant workspace.">
      <div className="grid gap-4 lg:grid-cols-2">{clients.map((client) => <article key={client.id} className="rounded-2xl border border-slate-200 p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold tracking-wider text-slate-500">{client.clientCode}</p><h2 className="mt-2 text-lg font-semibold text-slate-900">{client.displayName}</h2><p className="mt-1 text-sm text-slate-500">{client.industry ?? 'Industry not set'}</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{client.status}</span></div><div className="mt-5 border-t border-slate-100 pt-4 text-sm"><p className="text-slate-500">Primary contact</p><p className="mt-1 font-semibold text-slate-800">{client.primaryContact?.name ?? 'Not available'}</p><p className="mt-1 text-slate-500">{client.activeProjectCount} accessible active project{client.activeProjectCount === 1 ? '' : 's'}</p></div></article>)}</div>
    </SectionCard>
  </div>;
}

export function EssWorkspaceProjects({ projects, isManager }: { projects: WorkspaceProjectSummary[]; isManager: boolean }) {
  return <div className="space-y-6">
    <PageHeader label="Workspaces / Projects" title={isManager ? 'Managed and assigned projects' : 'Assigned projects'} subtitle="Only projects available through project management or active membership are shown." actions={isManager ? <Link href="/ess/workspaces/projects/new" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Create project</Link> : undefined}/>
    <SectionCard title="Projects"><div className="table-shell"><table className="w-full min-w-[760px] text-left text-sm"><thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3">Project</th><th className="px-5 py-3">Client</th><th className="px-5 py-3">Target</th><th className="px-5 py-3">Members</th><th className="px-5 py-3 text-right">Action</th></tr></thead><tbody>{projects.map((project) => <tr key={project.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><p className="font-semibold text-slate-900">{project.name}</p><p className="mt-1 text-xs text-slate-500">{project.projectCode}</p></td><td className="px-5 py-4 text-slate-600">{project.client.displayName}</td><td className="px-5 py-4 text-slate-600">{date(project.targetDate)}</td><td className="px-5 py-4 text-slate-600">{project.memberCount}</td><td className="px-5 py-4 text-right"><Link href={`/ess/workspaces/projects/${project.id}`} className="inline-flex rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-800 hover:border-blue-300 hover:text-blue-700">Open project</Link></td></tr>)}</tbody></table></div></SectionCard>
  </div>;
}
