import Link from 'next/link';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { WorkspaceProjectCategoriesSection } from '@/components/workspaces/workspace-project-categories-section';
import { WorkspaceProjectMembersSection } from '@/components/workspaces/workspace-project-members-section';
import { WorkspaceProjectTasks } from '@/components/workspaces/workspace-project-tasks';
import {
  AddMemberDrawerButton,
  EditProjectDrawerButton
} from '@/components/workspaces/workspace-project-drawers';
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
  categoriesResponse,
  tasksResponse,
  membersResponse,
  basePath = '/app/workspaces',
  canManage = true,
  canCreateTasks = canManage,
  canManageCategories = canManage,
  employees = [],
  taskEmployees = [],
  categoryEmployeeId,
  categoryStartDate,
  categoryEndDate,
  taskEmployeeId,
  taskStartDate,
  taskEndDate,
  taskSearch,
  memberEmployeeId,
  memberStartDate,
  memberEndDate,
  includeArchivedCategories = false
}: {
  response: WorkspaceProjectPageResponse;
  categoriesResponse: WorkspaceProjectPageResponse;
  tasksResponse: WorkspaceProjectPageResponse;
  membersResponse: WorkspaceProjectPageResponse;
  basePath?: string;
  canManage?: boolean;
  canCreateTasks?: boolean;
  canManageCategories?: boolean;
  employees?: Array<{ id: string; label: string }>;
  taskEmployees?: Array<{ id: string; label: string }>;
  categoryEmployeeId?: string;
  categoryStartDate?: string;
  categoryEndDate?: string;
  taskEmployeeId?: string;
  taskStartDate?: string;
  taskEndDate?: string;
  taskSearch?: string;
  memberEmployeeId?: string;
  memberStartDate?: string;
  memberEndDate?: string;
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
        <WorkspaceProjectCategoriesSection
          apiBase={apiBase}
          canManageCategories={canManageCategories}
          categories={categoriesResponse.data.categories}
          currentEmployeeId={categoryEmployeeId}
          currentEndDate={categoryEndDate}
          currentStartDate={categoryStartDate}
          includeArchivedCategories={includeArchivedCategories}
          members={project.members}
          projectId={project.id}
        />
      </section>

      <section id="tasks" className="scroll-mt-6">
        <SectionCard
          label="Project delivery"
          title="Tasks"
          description="Review assigned and completed project work, create tasks, and move active work between assignees."
        >
          <WorkspaceProjectTasks
            projectId={project.id}
            initialData={tasksResponse}
            categories={response.data.categories}
            employees={taskEmployees}
            canManage={canManage}
            canCreateTasks={canCreateTasks}
            workspaceApiBase={apiBase}
            taskApiBase={taskApiBase}
            filterMembers={project.members}
            employeeId={taskEmployeeId}
            startDate={taskStartDate}
            endDate={taskEndDate}
            search={taskSearch}
          />
        </SectionCard>
      </section>

      <section id="team" className="scroll-mt-6">
        <WorkspaceProjectMembersSection
          apiBase={apiBase}
          actions={canManage ? <AddMemberDrawerButton projectId={project.id} apiBase={apiBase} employees={availableEmployees} /> : undefined}
          basePath={basePath}
          canManage={canManage}
          currentEmployeeId={memberEmployeeId}
          currentEndDate={memberEndDate}
          currentStartDate={memberStartDate}
          managerEmployeeId={project.manager.id}
          members={membersResponse.data.members}
          projectId={project.id}
        />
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
