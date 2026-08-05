import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { WorkspaceMemberActions } from '@/components/workspaces/workspace-member-actions';
import { WorkspaceProjectTasks } from '@/components/workspaces/workspace-project-tasks';
import { WorkspaceArchivedCategoryToggle } from '@/components/workspaces/workspace-archived-category-toggle';
import {
  AddMemberDrawerButton,
  ArchiveCategoryButton,
  CategoryDrawerButton,
  EditMemberNoteDrawerButton,
  EditProjectDrawerButton
} from '@/components/workspaces/workspace-project-drawers';
import { WorkspaceProjectFilterBar } from '@/components/workspaces/workspace-project-filter';
import type { WorkspaceProjectPageResponse } from '@/modules/workspaces';

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(new Date(value))
    : 'Not set';

const label = (value: string) =>
  value.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());

const formatMinutes = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder === 0 ? `${String(hours)}h` : `${String(hours)}h ${String(remainder)}m`;
};

export function WorkspaceProjectDetail({
  response,
  basePath = '/app/workspaces',
  canManage = true,
  canManageCategories = canManage,
  employees = [],
  taskEmployees = [],
  employeeId,
  startDate,
  endDate,
  includeArchivedCategories = false
}: {
  response: WorkspaceProjectPageResponse;
  basePath?: string;
  canManage?: boolean;
  canManageCategories?: boolean;
  employees?: Array<{ id: string; label: string }>;
  taskEmployees?: Array<{ id: string; label: string }>;
  employeeId?: string;
  startDate?: string;
  endDate?: string;
  includeArchivedCategories?: boolean;
}) {
  const project = response.data;
  const apiBase = basePath.startsWith('/ess') ? '/api/ess/workspaces' : '/api/tenant/workspaces';
  const taskApiBase = basePath.startsWith('/ess') ? '/api/ess/work-management' : '/api/tenant/work-management';
  const availableEmployees = employees.filter(
    (employee) => !project.members.some((member) => member.employee.id === employee.id)
  );

  return (
    <div className="space-y-6">
      <Link href={`${basePath}/projects`} className="text-sm font-semibold text-blue-700 hover:underline">
        Back to projects
      </Link>

      <PageHeader
        label={`Project - ${project.projectCode}`}
        title={project.name}
        subtitle={project.description ?? 'No description added.'}
        actions={canManage ? <EditProjectDrawerButton project={project} apiBase={apiBase} employees={employees} /> : undefined}
      />

      <nav className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5" aria-label="Project navigation">
        <a href="#dashboard" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Dashboard</a>
        <a href="#categories" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Categories</a>
        <a href="#tasks" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Tasks</a>
        <a href="#team" className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Team</a>
      </nav>

      <section id="dashboard" className="scroll-mt-6 space-y-6">
        <SectionCard title="Project dashboard" description="The project summary shown immediately after opening this project.">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Client', project.client.displayName],
              ['Manager assigned', project.manager.displayName],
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

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="kpi-card">
            <p className="section-label">Open tasks</p>
            <p className="mt-4 text-3xl font-semibold text-slate-900">{project.taskSummary.activeTasks}</p>
            <p className="mt-2 text-sm text-slate-500">Pending or in progress work</p>
          </div>
          <div className="kpi-card">
            <p className="section-label">Completed tasks</p>
            <p className="mt-4 text-3xl font-semibold text-slate-900">{project.taskSummary.completedTasks}</p>
            <p className="mt-2 text-sm text-slate-500">
              {project.taskSummary.totalTasks
                ? `${String(Math.round((project.taskSummary.completedTasks / project.taskSummary.totalTasks) * 100))}% completion rate`
                : 'No tasks yet'}
            </p>
          </div>
          <div className="kpi-card">
            <p className="section-label">Logged hours</p>
            <p className="mt-4 text-3xl font-semibold text-slate-900">
              {formatMinutes(project.taskSummary.totalTimeLoggedMinutes)}
            </p>
            <p className="mt-2 text-sm text-slate-500">Recorded against project tasks</p>
          </div>
          <div className="kpi-card">
            <p className="section-label">Team members</p>
            <p className="mt-4 text-3xl font-semibold text-slate-900">{project.members.length}</p>
            <p className="mt-2 text-sm text-slate-500">{project.taskSummary.categoryCount} categories in use</p>
          </div>
        </div>
      </section>

      <section id="categories" className="scroll-mt-6">
        <SectionCard
          label="Project work classification"
          title="Work categories"
          description="Categories are the project activities used to classify work-management tasks."
          actions={(
            <div className="flex flex-wrap items-center justify-end gap-4">
              <WorkspaceArchivedCategoryToggle checked={includeArchivedCategories} />
              {canManageCategories ? <CategoryDrawerButton projectId={project.id} apiBase={apiBase} /> : null}
            </div>
          )}
        >
          <WorkspaceProjectFilterBar
            members={project.members}
            currentEmployeeId={employeeId}
            currentStartDate={startDate}
            currentEndDate={endDate}
          />

          <div className="table-shell mt-4">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Category</th>
                  <th className="px-5 py-3 text-center font-semibold">Members</th>
                  <th className="px-5 py-3 font-semibold">Tasks</th>
                  <th className="px-5 py-3 font-semibold">Completed tasks</th>
                  <th className="px-5 py-3 font-semibold">Logged time</th>
                  <th className="px-5 py-3 text-center font-semibold">Open issues</th>
                  <th className="px-5 py-3 font-semibold">Latest update</th>
                  <th className="px-5 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {project.categories.map((category) => (
                  <tr key={category.id} className="border-t border-[color:var(--border)]">
                    <td className="max-w-64 px-5 py-4">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-slate-900">{category.name}</p>
                        {category.archivedAt ? <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Archived</span> : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{category.description}</p>
                    </td>
                    <td className="px-5 py-4 text-center font-semibold text-slate-700">{category.memberCount}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{category.taskCount}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{category.completedTaskCount}</td>
                    <td className="px-5 py-4 font-semibold text-slate-700">{formatMinutes(category.completedTaskTimeMinutes)}</td>
                    <td className="px-5 py-4 text-center">
                      <span className="text-slate-500">-</span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(category.latestWorkUpdateAt)}</td>
                    <td className="px-5 py-4 text-right">
                      {canManageCategories ? (
                        <div className="flex flex-wrap items-center justify-end gap-3">
                          {!category.archivedAt ? <CategoryDrawerButton projectId={project.id} apiBase={apiBase} category={category} /> : null}
                          <ArchiveCategoryButton projectId={project.id} apiBase={apiBase} category={category} />
                        </div>
                      ) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {project.categories.length === 0 ? (
              <p className="py-8 text-sm text-slate-500">No work categories have been linked to this project.</p>
            ) : null}
          </div>
        </SectionCard>
      </section>

      <section id="tasks" className="scroll-mt-6">
        <SectionCard
          label="Project delivery"
          title="Tasks"
          description="Review assigned and completed project work, create tasks, and move active work between assignees."
        >
          <WorkspaceProjectTasks
            projectId={project.id}
            initialData={response}
            categories={project.categories}
            employees={taskEmployees}
            canManage={canManage}
            workspaceApiBase={apiBase}
            taskApiBase={taskApiBase}
            employeeId={employeeId}
            startDate={startDate}
            endDate={endDate}
          />
        </SectionCard>
      </section>

      <section id="team" className="scroll-mt-6">
        <SectionCard
          title="Members"
          description="Add employees involved in this project with an optional note. Roles and allocation are intentionally excluded."
          actions={canManage ? <AddMemberDrawerButton projectId={project.id} apiBase={apiBase} employees={availableEmployees} /> : undefined}
        >
          <div className="table-shell">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Member</th>
                  <th className="px-5 py-3 font-semibold">Job title</th>
                  <th className="px-5 py-3 font-semibold">Email</th>
                  <th className="px-5 py-3 font-semibold">Hours</th>
                  <th className="px-5 py-3 font-semibold">Note</th>
                  <th className="px-5 py-3 text-right font-semibold">Details{canManage ? ' / Action' : ''}</th>
                </tr>
              </thead>
              <tbody>
                {project.members.map((member) => (
                  <tr key={member.id} className="border-t border-[color:var(--border)]">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 font-semibold text-blue-700">
                          {member.employee.displayName
                            .split(' ')
                            .map((part) => part[0])
                            .join('')
                            .slice(0, 2)}
                        </div>
                        <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">{member.employee.jobTitle ?? 'Not set'}</td>
                    <td className="px-5 py-4 text-slate-600">{member.employee.email}</td>
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-700">
                      {formatMinutes(member.totalTimeLoggedMinutes ?? 0)}
                    </td>
                    <td className="max-w-80 px-5 py-4 leading-6 text-slate-600">{member.note ?? 'No note added.'}</td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-start justify-end gap-4">
                        <Link
                          href={`${basePath}/projects/${project.id}/members/${member.employee.id}`}
                          className="text-sm font-semibold text-blue-700 hover:underline"
                        >
                          View details
                        </Link>
                        {canManage ? (
                          <>
                            <EditMemberNoteDrawerButton projectId={project.id} apiBase={apiBase} member={member} isProjectManager={member.employee.id === project.manager.id} />
                            <WorkspaceMemberActions
                              apiBase={apiBase}
                              projectId={project.id}
                              memberId={member.id}
                              memberName={member.employee.displayName}
                            />
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {project.members.length === 0 ? (
              <p className="py-8 text-sm text-slate-500">No members have been added to this project.</p>
            ) : null}
          </div>
        </SectionCard>
      </section>

      <details className="surface-card p-6">
        <summary className="cursor-pointer font-semibold text-slate-900">System history</summary>
        <div className="mt-5 space-y-4">
          {project.history.map((event) => (
            <div key={event.id} className="border-l-2 border-slate-200 pl-4">
              <p className="text-sm font-semibold text-slate-800">{event.summary}</p>
              <p className="mt-1 text-xs text-slate-500">
                {event.actor.displayName} - {formatDate(event.occurredAt)}
              </p>
            </div>
          ))}
          {project.history.length === 0 ? <p className="text-sm text-slate-500">No history recorded.</p> : null}
        </div>
      </details>
    </div>
  );
}
