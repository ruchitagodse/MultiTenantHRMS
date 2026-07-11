import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceProjectDetailResponse, WorkspaceProjectActivity } from '@/modules/workspaces';
import { WorkspaceMemberActions } from '@/components/workspaces/workspace-member-actions';

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const activityTone: Record<WorkspaceProjectActivity['status'], string> = {
  planned: 'bg-blue-50 text-blue-700',
  in_progress: 'bg-amber-50 text-amber-700',
  completed: 'bg-emerald-50 text-emerald-700',
  on_hold: 'bg-slate-100 text-slate-600',
  cancelled: 'bg-rose-50 text-rose-700'
};

const button = 'inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700';
const ghostButton = 'inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50';

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

export function WorkspaceProjectDetail({ response, basePath = '/app/workspaces', canManage = true }: { response: WorkspaceProjectDetailResponse; basePath?: string; canManage?: boolean }) {
  const project = response.data;

  return (
    <div className="space-y-6">
      <Link href={`${basePath}/projects`} className="text-sm font-semibold text-blue-700 hover:underline">
        ← Back to projects
      </Link>

      <PageHeader
        label={`Project · ${project.projectCode}`}
        title={project.name}
        subtitle={project.description ?? 'No description added.'}
        actions={canManage ? <button type="button" className={ghostButton}>Edit project</button> : undefined}
      />

      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5" aria-label="Project navigation">
        <a href="#dashboard" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Dashboard</a>
        <a href="#activities" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Activities</a>
        <a href="#team" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Team</a>
      </nav>

      <section id="dashboard" className="scroll-mt-6 space-y-6">
      <SectionCard title="Project dashboard" description="The project summary shown immediately after opening this project.">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Client', project.client.displayName],
            ['Status', label(project.status)],
            ['Type', project.projectType ?? 'Not set'],
            ['Delivery model', project.deliveryModel ?? 'Not set'],
            ['Start date', formatDate(project.startDate)],
            ['Target date', formatDate(project.targetDate)]
          ].map(([name, value]) => (
            <div key={name}>
              <p className="text-sm text-slate-500">{name}</p>
              <p className="mt-1 font-semibold text-slate-900">{value}</p>
            </div>
          ))}
        </div>
      </SectionCard>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="kpi-card"><p className="section-label">Activities</p><p className="mt-4 text-3xl font-semibold text-slate-900">{project.activities.length}</p><p className="mt-2 text-sm text-slate-500">Project work areas</p></div>
        <div className="kpi-card"><p className="section-label">In progress</p><p className="mt-4 text-3xl font-semibold text-slate-900">{project.activities.filter((item) => item.status === 'in_progress').length}</p><p className="mt-2 text-sm text-slate-500">Activities underway</p></div>
        <div className="kpi-card"><p className="section-label">Team members</p><p className="mt-4 text-3xl font-semibold text-slate-900">{project.members.length}</p><p className="mt-2 text-sm text-slate-500">Employees added</p></div>
      </div>
      </section>

      <section id="activities" className="scroll-mt-6">
      <SectionCard
        label="Project work areas"
        title="Activities"
        description="Add the different areas of work that make up this project. Activities are not tasks and are not automatic history events."
        actions={canManage ? <Link href={`${basePath}/projects/${project.id}/activities/new`} className={button}>Add activity</Link> : undefined}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <th className="pb-3 font-semibold">Activity</th>
                <th className="pb-3 font-semibold">Status</th>
                <th className="pb-3 text-center font-semibold">Members</th>
                <th className="pb-3 font-semibold">Tasks</th>
                <th className="pb-3 font-semibold">Completed</th>
                <th className="pb-3 font-semibold">Completed time</th>
                <th className="pb-3 text-center font-semibold">Open issues</th>
                <th className="pb-3 font-semibold">Note</th>
                <th className="pb-3 font-semibold">Latest update</th>
                <th className="pb-3 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {project.activities.map((activity) => {
                const summary = activity.executionSummary;
                return (
                  <tr key={activity.id}>
                    <td className="max-w-64 py-4 pr-4">
                      <p className="font-semibold text-slate-900">{activity.name}</p>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{activity.description}</p>
                    </td>
                    <td className="py-4 pr-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${activityTone[activity.status]}`}>
                        {label(activity.status)}
                      </span>
                    </td>
                    <td className="py-4 text-center font-semibold text-slate-700">{summary.memberCount}</td>
                    <td className="py-4 pr-4 font-semibold text-slate-700">{summary.taskCount}</td>
                    <td className="py-4 pr-4 font-semibold text-slate-700">{summary.completedTaskCount}</td>
                    <td className="py-4 pr-4 font-semibold text-slate-700">{formatMinutes(summary.completedTaskTimeMinutes)}</td>
                    <td className="py-4 text-center">
                      <span className={summary.openIssueCount > 0 ? 'font-semibold text-rose-600' : 'text-slate-500'}>
                        {summary.openIssueCount}
                      </span>
                    </td>
                    <td className="max-w-56 py-4 pr-4 text-slate-600"><p className="line-clamp-2">{activity.note ?? 'No note added.'}</p></td>
                    <td className="whitespace-nowrap py-4 pr-4 text-slate-600">{formatDate(summary.latestWorkUpdateAt)}</td>
                    <td className="py-4 text-right">
                      <Link href={`${basePath}/projects/${project.id}/activities/${activity.id}`} className={ghostButton}>
                        Open activity
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {project.activities.length === 0 ? <p className="py-8 text-sm text-slate-500">No activities have been added.</p> : null}
        </div>
      </SectionCard>
      </section>

      <section id="team" className="scroll-mt-6">
      <SectionCard
        title="Members"
        description="Add employees involved in this project with an optional note. Roles and allocation are intentionally excluded."
        actions={canManage ? <Link href={`${basePath}/projects/${project.id}/members/new`} className={button}>Add member</Link> : undefined}
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {project.members.map((member) => (
            <article key={member.id} className="rounded-2xl border border-slate-200 p-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">
                {member.employee.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2)}
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">{member.employee.displayName}</h3>
              <p className="mt-1 text-sm text-slate-500">{member.employee.jobTitle ?? member.employee.email}</p>
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">
                {member.note ?? 'No note added.'}
              </div>
              {canManage ? (
                <WorkspaceMemberActions
                  apiBase={basePath.startsWith('/ess') ? '/api/ess/workspaces' : '/api/tenant/workspaces'}
                  projectId={project.id}
                  memberId={member.id}
                  memberName={member.employee.displayName}
                />
              ) : null}
            </article>
          ))}
        </div>
      </SectionCard>
      </section>

      <details className="surface-card p-6">
        <summary className="cursor-pointer font-semibold text-slate-900">System history</summary>
        <div className="mt-5 space-y-4">
          {project.history.map((event) => (
            <div key={event.id} className="border-l-2 border-slate-200 pl-4">
              <p className="text-sm font-semibold text-slate-800">{event.summary}</p>
              <p className="mt-1 text-xs text-slate-500">{event.actor.displayName} · {formatDate(event.occurredAt)}</p>
            </div>
          ))}
          {project.history.length === 0 ? <p className="text-sm text-slate-500">No history recorded.</p> : null}
        </div>
      </details>
    </div>
  );
}
