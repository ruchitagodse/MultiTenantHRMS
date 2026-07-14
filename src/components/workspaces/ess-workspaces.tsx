import Link from 'next/link';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceProjectSummary } from '@/modules/workspaces';

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

export function EssWorkspaces({ projects, isManager, directReportsCount }: { projects: WorkspaceProjectSummary[]; isManager: boolean; directReportsCount: number }) {
  return <div className="space-y-6">
    <PageHeader
      label="Employee Workspaces"
      title={isManager ? 'Your project delivery workspace' : 'Projects you belong to'}
      subtitle={isManager ? `Manager access is enabled from ${String(directReportsCount)} active direct report${directReportsCount === 1 ? '' : 's'}.` : 'Open a project to view its dashboard, categories, and team.'}
      actions={isManager ? <Link href="/ess/workspaces/projects/new" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Create project</Link> : undefined}
    />
    <section className="grid gap-4 sm:grid-cols-3">
      <StatCard label="Accessible projects" value={projects.length} hint="Managed by you or assigned to you" tone="brand"/>
      <StatCard label="Active" value={projects.filter((item) => item.status === 'active').length} hint="Currently in delivery" tone="success"/>
      <StatCard label="Your access" value={isManager ? 'Manager' : 'Member'} hint={isManager ? 'Can create and manage projects' : 'View assigned project work'} tone="neutral"/>
    </section>
    <SectionCard title={isManager ? 'My projects' : 'Assigned projects'} description="Only projects available to the current employee are represented here.">
      <div className="grid gap-4 lg:grid-cols-2">{projects.map((project) => <article key={project.id} className="rounded-2xl border border-slate-200 p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold tracking-wider text-slate-500">{project.projectCode}</p><h2 className="mt-2 text-lg font-semibold text-slate-900">{project.name}</h2><p className="mt-1 text-sm text-slate-500">{project.client.displayName}</p></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{project.status.replaceAll('_', ' ')}</span></div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm"><div><p className="text-slate-500">Target</p><p className="mt-1 font-semibold">{date(project.targetDate)}</p></div><div><p className="text-slate-500">Members</p><p className="mt-1 font-semibold">{project.memberCount}</p></div></div><Link href={`/ess/workspaces/projects/${project.id}`} className="mt-5 inline-flex rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:border-blue-300 hover:text-blue-700">Open project</Link></article>)}</div>
    </SectionCard>
  </div>;
}
