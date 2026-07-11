import Link from 'next/link';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import type { WorkspaceProjectActivityDetailResponse } from '@/modules/workspaces';

const minutes = (value: number) => {
  const hours = Math.floor(value / 60);
  const remainder = value % 60;
  return remainder ? `${String(hours)}h ${String(remainder)}m` : `${String(hours)}h`;
};
const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

export function WorkspaceActivityDetail({ response, basePath = '/app/workspaces' }: { response: WorkspaceProjectActivityDetailResponse; basePath?: string }) {
  const activity = response.data;
  const summary = activity.executionSummary;
  return <div className="space-y-6">
    <Link href={`${basePath}/projects/${activity.project.id}#activities`} className="text-sm font-semibold text-blue-700 hover:underline">← Back to project activities</Link>
    <PageHeader label={`${activity.project.projectCode} / Activity`} title={activity.name} subtitle={activity.description ?? 'No description added.'}/>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Members" value={summary.memberCount} hint="Distinct assigned employees" tone="brand"/>
      <StatCard label="Tasks completed" value={`${String(summary.completedTaskCount)} / ${String(summary.taskCount)}`} hint="Completed tasks versus total tasks" tone="success"/>
      <StatCard label="Completed time" value={minutes(summary.completedTaskTimeMinutes)} hint="Logs from completed tasks only" tone="neutral"/>
      <StatCard label="Open issues" value={summary.openIssueCount} hint="Unresolved bugs, errors, and issues" tone={summary.openIssueCount ? 'warning' : 'success'}/>
    </section>
    <SectionCard title="Activity note"><p className="text-sm leading-7 text-slate-600">{activity.note ?? 'No note added.'}</p></SectionCard>
    <SectionCard title="Linked work items" description="Tasks are linked to this workspace activity and completed-task time is shown here.">
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500"><th className="pb-3">Work item</th><th className="pb-3">Type</th><th className="pb-3">Assignee</th><th className="pb-3">Status</th><th className="pb-3">Time</th></tr></thead><tbody className="divide-y divide-slate-100">{activity.workItems.map((item) => <tr key={item.id}><td className="py-4 font-semibold text-slate-900">{item.title}</td><td className="py-4 text-slate-600">{label(item.type)}</td><td className="py-4 text-slate-600">{item.assignee?.displayName ?? 'Unassigned'}</td><td className="py-4 text-slate-600">{label(item.status)}</td><td className="py-4 font-semibold text-slate-700">{minutes(item.totalTimeSpentMinutes)}</td></tr>)}</tbody></table></div>
    </SectionCard>
    <SectionCard title="Member contribution" description="Assignment, completion, and time totals derived from linked work items.">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{activity.members.map((member) => <article key={member.employee.id} className="rounded-2xl border border-slate-200 p-5"><h3 className="font-semibold text-slate-900">{member.employee.displayName}</h3><p className="mt-1 text-sm text-slate-500">{member.employee.email}</p><div className="mt-4 grid grid-cols-3 gap-2 text-center"><div><p className="text-lg font-semibold">{member.assignedWorkItemCount}</p><p className="text-xs text-slate-500">Assigned</p></div><div><p className="text-lg font-semibold">{member.completedWorkItemCount}</p><p className="text-xs text-slate-500">Complete</p></div><div><p className="text-lg font-semibold">{minutes(member.totalTimeSpentMinutes)}</p><p className="text-xs text-slate-500">Time</p></div></div></article>)}</div>
    </SectionCard>
  </div>;
}
