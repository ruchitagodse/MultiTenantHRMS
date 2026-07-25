import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceProjectDetailResponse } from '@/modules/workspaces';

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours === 0) return `${String(remainder)}m`;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
  : 'Not set';

export function WorkspaceMemberDetail({
  response,
  employeeId,
  basePath = '/app/workspaces'
}: {
  response: WorkspaceProjectDetailResponse;
  employeeId: string;
  basePath?: string;
}) {
  const project = response.data;
  const member = project.members.find((item) => item.employee.id === employeeId);

  if (!member) {
    return (
      <div className="space-y-5">
        <Link href={`${basePath}/projects/${project.id}#team`} className="text-sm font-semibold text-blue-700 hover:underline">
          ← Back to members
        </Link>
        <SectionCard title="Member not found" description="This employee is no longer an active member of this project.">
          <p className="text-sm text-slate-500">Return to the Members tab to choose another project member.</p>
        </SectionCard>
      </div>
    );
  }

  const tasks = project.tasks.filter((task) => task.assignee.employeeId === employeeId);
  const completedTasks = tasks.filter((task) => task.status === 'completed');
  const totalMinutes = tasks.reduce((total, task) => total + task.totalTimeLoggedMinutes, 0);
  const categoryRows = Array.from(
    tasks.reduce((rows, task) => {
      const current = rows.get(task.category.id) ?? { id: task.category.id, name: task.category.name, tasks: 0, completed: 0, minutes: 0 };
      current.tasks += 1;
      current.completed += task.status === 'completed' ? 1 : 0;
      current.minutes += task.totalTimeLoggedMinutes;
      rows.set(task.category.id, current);
      return rows;
    }, new Map<string, { id: string; name: string; tasks: number; completed: number; minutes: number }>()).values()
  ).sort((left, right) => right.minutes - left.minutes);

  return (
    <div className="space-y-6">
      <Link href={`${basePath}/projects/${project.id}#team`} className="text-sm font-semibold text-blue-700 hover:underline">
        ← Back to members
      </Link>
      <PageHeader
        label={`Member · ${project.name}`}
        title={member.employee.displayName}
        subtitle={`${member.employee.jobTitle ?? 'Employee'} · ${member.employee.email}`}
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="kpi-card"><p className="section-label">Total tasks</p><p className="mt-4 text-3xl font-semibold text-slate-900">{tasks.length}</p><p className="mt-2 text-sm text-slate-500">Assigned in this project</p></div>
        <div className="kpi-card"><p className="section-label">Completed</p><p className="mt-4 text-3xl font-semibold text-slate-900">{completedTasks.length}</p><p className="mt-2 text-sm text-slate-500">{tasks.length ? `${String(Math.round((completedTasks.length / tasks.length) * 100))}% completion rate` : 'No tasks yet'}</p></div>
        <div className="kpi-card"><p className="section-label">Logged hours</p><p className="mt-4 text-3xl font-semibold text-slate-900">{formatMinutes(totalMinutes)}</p><p className="mt-2 text-sm text-slate-500">Recorded against project tasks</p></div>
        <div className="kpi-card"><p className="section-label">Categories</p><p className="mt-4 text-3xl font-semibold text-slate-900">{categoryRows.length}</p><p className="mt-2 text-sm text-slate-500">Work classifications used</p></div>
      </section>

      <SectionCard title="Category breakdown" description="Tasks and time recorded by work category for this employee.">
        <div className="table-shell">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3">Category</th><th className="px-5 py-3">Tasks</th><th className="px-5 py-3">Completed</th><th className="px-5 py-3">Logged hours</th></tr></thead>
            <tbody>{categoryRows.map((category) => <tr key={category.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4 font-semibold text-slate-900">{category.name}</td><td className="px-5 py-4 text-slate-600">{category.tasks}</td><td className="px-5 py-4 text-slate-600">{category.completed}</td><td className="px-5 py-4 font-semibold text-slate-700">{formatMinutes(category.minutes)}</td></tr>)}</tbody>
          </table>
          {!categoryRows.length ? <p className="py-8 text-sm text-slate-500">No categorized tasks are assigned to this employee in this project.</p> : null}
        </div>
      </SectionCard>

      <SectionCard title="Task details" description="Every task currently assigned to this project member.">
        <div className="table-shell">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th className="px-5 py-3">Task</th><th className="px-5 py-3">Category</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Due date</th><th className="px-5 py-3">Logged hours</th></tr></thead>
            <tbody>{tasks.map((task) => <tr key={task.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4"><p className="font-semibold text-slate-900">{task.title}</p><p className="mt-1 text-xs text-slate-500">{task.priority} priority</p></td><td className="px-5 py-4 text-slate-600">{task.category.name}</td><td className="px-5 py-4 capitalize text-slate-600">{task.status.replaceAll('_', ' ')}</td><td className="px-5 py-4 text-slate-600">{formatDate(task.dueDate)}</td><td className="px-5 py-4 font-semibold text-slate-700">{formatMinutes(task.totalTimeLoggedMinutes)}</td></tr>)}</tbody>
          </table>
          {!tasks.length ? <p className="py-8 text-sm text-slate-500">No tasks are assigned to this employee in this project.</p> : null}
        </div>
      </SectionCard>
    </div>
  );
}
