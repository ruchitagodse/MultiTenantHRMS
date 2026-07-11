import Link from 'next/link';
import type { WorkspaceProjectSummary } from '@/modules/workspaces';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

export function WorkspaceProjects({ projects }: { projects: WorkspaceProjectSummary[] }) {
  return (
    <div className="space-y-6">
      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5">
        <Link href="/app/workspaces" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Overview</Link>
        <Link href="/app/workspaces/clients" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Clients</Link>
        <Link href="/app/workspaces/projects" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Projects</Link>
      </nav>

      <PageHeader
        label="Workspaces / Projects"
        title="Delivery projects"
        subtitle="Open a project to view its dashboard, manage activities, and add project members."
        actions={<Link href="/app/workspaces/projects/new" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Add project</Link>}
      />

      <SectionCard title="All projects" description="Each project opens into its own dedicated workspace.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <th className="pb-3 font-semibold">Project</th>
                <th className="pb-3 font-semibold">Client</th>
                <th className="pb-3 font-semibold">Target</th>
                <th className="pb-3 font-semibold">Members</th>
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.map((project) => (
                <tr key={project.id}>
                  <td className="py-4">
                    <p className="font-semibold text-slate-900">{project.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{project.projectCode}</p>
                  </td>
                  <td className="py-4 text-slate-700">{project.client.displayName}</td>
                  <td className="py-4 text-slate-600">{formatDate(project.targetDate)}</td>
                  <td className="py-4 text-slate-600">{project.memberCount}</td>
                  <td className="py-4">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      {label(project.status)}
                    </span>
                  </td>
                  <td className="py-4 text-right">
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
      </SectionCard>
    </div>
  );
}
