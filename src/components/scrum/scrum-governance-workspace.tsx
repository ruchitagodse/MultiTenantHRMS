'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { FormLabel, PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type GovernanceProjectListItem = {
  project: {
    id: string;
    projectKey: string;
    name: string;
    description: string | null;
    status: string;
    counts: {
      members?: number;
      stories?: number;
      tasks?: number;
      sprints?: number;
    };
  };
  activeSprint: {
    id: string;
    name: string;
    status: string;
    completedPoints: number;
    committedPoints: number;
  } | null;
  nextSprint: {
    id: string;
    name: string;
    status: string;
  } | null;
  blockedTasks: number;
  workloadRisk: string;
  missingRoles: string[];
  owners: {
    productOwner: { displayName: string; email: string } | null;
    scrumMaster: { displayName: string; email: string } | null;
  };
};

type GovernanceProjectDetail = {
  project: {
    id: string;
    projectKey: string;
    name: string;
    description: string | null;
    status: string;
    counts: {
      members?: number;
      stories?: number;
      tasks?: number;
      sprints?: number;
    };
  };
  activeSprint: {
    id: string;
    name: string;
    goal: string;
    status: string;
    startDate: string;
    endDate: string;
    committedPoints: number;
    completedPoints: number;
  } | null;
  sprints: Array<{
    id: string;
    name: string;
    status: string;
    startDate: string;
    endDate: string;
    committedPoints: number;
    completedPoints: number;
  }>;
  members: Array<{
    id: string;
    role: string;
    allocationPercent: number;
    hoursPerDay: number;
    status: string;
    employee: {
      id: string;
      displayName: string;
      email: string;
      designation: string | null;
      employmentStatus?: string;
    };
  }>;
  blockedTasks: Array<{
    id: string;
    taskKey: string;
    title: string;
    blockerDescription: string | null;
    assignee: {
      displayName: string;
      email: string;
    } | null;
    story: {
      storyKey: string;
      title: string;
    } | null;
    remainingEstimateHours: number;
  }>;
  workload: Array<{
    memberId: string;
    role: string;
    status: string;
    employee: {
      id: string;
      displayName: string;
      email: string;
      designation: string | null;
      employmentStatus?: string;
    };
    taskCount: number;
    blockedCount: number;
    remainingHours: number;
    weeklyCapacity: number;
    risk: string;
  }>;
  recentActivity: Array<{
    id: string;
    eventType: string;
    createdAt: string;
    actor: {
      displayName: string;
      email: string;
    };
  }>;
};

type GovernanceAudit = {
  project: {
    id: string;
    projectKey: string;
    name: string;
  };
  events: Array<{
    id: string;
    entityType: string;
    entityId: string;
    eventType: string;
    createdAt: string;
    metadata: unknown;
    actor: {
      displayName: string;
      email: string;
    };
  }>;
};

type GovernanceReports = {
  summary: {
    totalProjects: number;
    blockedTasks: number;
    overloadedMembers: number;
    averagePredictability: number;
  };
  projects: Array<{
    project: {
      id: string;
      projectKey: string;
      name: string;
      status: string;
    };
    blockedTasks: number;
    remainingHours: number;
    weeklyCapacity: number;
    predictability: number;
    memberRiskCount: number;
  }>;
};

type ScrumSettings = {
  projectCreatorPolicy: string;
};

type EmployeeOption = {
  id: string;
  displayName: string;
  email: string;
  designation: string | null;
};

type Props =
  | {
      mode: 'overview';
      overview: {
        projects: Array<{
          id: string;
          projectKey: string;
          name: string;
          status: string;
          counts: { members?: number; stories?: number; tasks?: number; sprints?: number };
        }>;
        summary: {
          totalProjects: number;
          activeProjects: number;
          activeSprints: number;
          blockedTasks: number;
        };
      };
    }
  | {
      mode: 'projects';
      projects: GovernanceProjectListItem[];
    }
  | {
      mode: 'project';
      detail: GovernanceProjectDetail;
    }
  | {
      mode: 'access';
      detail: GovernanceProjectDetail;
      employees: EmployeeOption[];
    }
  | {
      mode: 'audit';
      audit: GovernanceAudit;
    }
  | {
      mode: 'reports';
      reports: GovernanceReports;
    }
  | {
      mode: 'settings';
      settings: ScrumSettings;
    };

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const parseJson = (text: string): unknown => {
    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  };

  const data = parseJson(await response.text());

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const labelize = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const riskToneClass = (risk: string) =>
  risk === 'high'
    ? 'status-pill-warning'
    : risk === 'watch'
      ? 'status-pill-neutral'
      : 'status-pill-success';

export function ScrumGovernanceWorkspace(props: Props) {
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [settingsForm, setSettingsForm] = useState(
    props.mode === 'settings' ? props.settings.projectCreatorPolicy : 'managers_and_tenant_admins'
  );
  const [memberForm, setMemberForm] = useState({
    employeeId: '',
    role: 'developer'
  });
  const [memberEdits, setMemberEdits] = useState<Record<string, { role: string; allocationPercent: number; hoursPerDay: number }>>(
    props.mode === 'access'
      ? Object.fromEntries(
          props.detail.members.map((member) => [
            member.id,
            {
              role: member.role,
              allocationPercent: member.allocationPercent,
              hoursPerDay: member.hoursPerDay
            }
          ])
        )
      : {}
  );

  const renderTopNav = () => (
    <div className="flex flex-wrap gap-3">
      {[
        ['/app/scrum', 'Overview'],
        ['/app/scrum/projects', 'Projects'],
        ['/app/scrum/reports', 'Reports'],
        ['/app/scrum/settings', 'Settings']
      ].map(([href, label]) => (
        <Link key={href} className="btn-secondary" href={href}>
          {label}
        </Link>
      ))}
    </div>
  );

  if (props.mode === 'overview') {
    return (
      <div className="space-y-6">
        <PageHeader
          label="Scrum governance"
          title="Tenant-wide project oversight"
          subtitle="Use the tenant panel for health checks, access correction, and governance actions. Daily Scrum execution still belongs in ESS."
          actions={renderTopNav()}
        />
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Projects" value={props.overview.summary.totalProjects} hint="All Scrum projects in this tenant" />
          <StatCard label="Active" value={props.overview.summary.activeProjects} hint="Projects currently active" tone="success" />
          <StatCard label="Sprints" value={props.overview.summary.activeSprints} hint="Active sprints running now" />
          <StatCard label="Blocked" value={props.overview.summary.blockedTasks} hint="Blocked tasks across projects" tone="warning" />
        </div>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_22rem]">
          <SectionCard title="Project health" description="Start here to identify projects that need intervention.">
            <div className="space-y-3">
              {props.overview.projects.map((project) => (
                <Link key={project.id} href={`/app/scrum/projects/${project.id}`} className="surface-panel block p-4 transition hover:bg-slate-50">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {project.projectKey} / {project.name}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {project.counts.members ?? 0} members, {project.counts.stories ?? 0} stories, {project.counts.tasks ?? 0} tasks
                      </p>
                    </div>
                    <span className="status-pill-neutral">{labelize(project.status)}</span>
                  </div>
                </Link>
              ))}
            </div>
          </SectionCard>
          <SectionCard title="Governance actions" description="The tenant panel is for admin correction, not daily Scrum work.">
            <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
              <p>Open Projects for access correction and ownership fixes.</p>
              <p>Open Reports for cross-project workload and predictability.</p>
              <p>Open Settings to control who can create projects in this tenant.</p>
            </div>
          </SectionCard>
        </div>
      </div>
    );
  }

  if (props.mode === 'projects') {
    return (
      <div className="space-y-6">
        <PageHeader
          label="Scrum governance"
          title="All tenant Scrum projects"
          subtitle="Review health, missing ownership, blockers, and workload risk before taking admin action."
          actions={renderTopNav()}
        />
        <div className="grid gap-4">
          {props.projects.map((item) => (
            <SectionCard
              key={item.project.id}
              title={`${item.project.projectKey} / ${item.project.name}`}
              description={item.project.description ?? 'No project description'}
            >
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_14rem_14rem_14rem]">
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <span className="status-pill-neutral">{labelize(item.project.status)}</span>
                    <span className={riskToneClass(item.workloadRisk)}>{labelize(item.workloadRisk)} workload risk</span>
                    {item.missingRoles.length ? <span className="status-pill-warning">Missing {item.missingRoles.join(', ')}</span> : null}
                  </div>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    PO: {item.owners.productOwner?.displayName ?? 'Not assigned'} / SM: {item.owners.scrumMaster?.displayName ?? 'Not assigned'}
                  </p>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    {item.project.counts.members ?? 0} members / {item.project.counts.tasks ?? 0} tasks / {item.blockedTasks} blocked
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Link className="btn-secondary" href={`/app/scrum/projects/${item.project.id}`}>
                      Governance detail
                    </Link>
                    <Link className="btn-secondary" href={`/app/scrum/projects/${item.project.id}/access`}>
                      Fix access
                    </Link>
                    <Link className="btn-secondary" href={`/app/scrum/projects/${item.project.id}/audit`}>
                      Audit
                    </Link>
                  </div>
                </div>
                <div className="surface-panel p-4">
                  <p className="section-label">Active sprint</p>
                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                    {item.activeSprint
                      ? item.activeSprint.name +
                        ' / ' +
                        String(item.activeSprint.completedPoints) +
                        '-' +
                        String(item.activeSprint.committedPoints) +
                        ' pts'
                      : 'No active sprint'}
                  </p>
                </div>
                <div className="surface-panel p-4">
                  <p className="section-label">Next sprint</p>
                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                    {item.nextSprint ? item.nextSprint.name : 'Nothing planned'}
                  </p>
                </div>
                <div className="surface-panel p-4">
                  <p className="section-label">ESS workspace</p>
                  <Link className="mt-3 inline-flex text-sm font-semibold text-[color:var(--brand-deep)]" href={`/ess/projects/${item.project.id}`}>
                    Open project workspace
                  </Link>
                </div>
              </div>
            </SectionCard>
          ))}
        </div>
      </div>
    );
  }

  if (props.mode === 'project') {
    const { detail } = props;
    return (
      <div className="space-y-6">
        <PageHeader
          label="Scrum governance"
          title={`${detail.project.projectKey} / ${detail.project.name}`}
          subtitle="Tenant oversight for project health, blockers, workload risk, and recent admin-relevant activity."
          actions={
            <div className="flex flex-wrap gap-3">
              <Link className="btn-secondary" href="/app/scrum/projects">Back to projects</Link>
              <Link className="btn-secondary" href={`/app/scrum/projects/${detail.project.id}/access`}>Access correction</Link>
              <Link className="btn-secondary" href={`/app/scrum/projects/${detail.project.id}/audit`}>Audit log</Link>
            </div>
          }
        />
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Members" value={detail.members.length} hint="Current member access" />
          <StatCard label="Blocked" value={detail.blockedTasks.length} hint="Tasks needing intervention" tone="warning" />
          <StatCard label="Sprints" value={detail.sprints.length} hint="Planned + active + completed" />
          <StatCard label="Active sprint" value={detail.activeSprint ? detail.activeSprint.name : 'None'} hint="Current sprint state" tone="brand" />
        </div>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_22rem]">
          <SectionCard title="Blocked tasks" description="Use these signals to decide whether admin correction is needed.">
            <div className="space-y-3">
              {detail.blockedTasks.length ? detail.blockedTasks.map((task) => (
                <div key={task.id} className="surface-panel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{task.taskKey} / {task.title}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {task.story?.storyKey ?? 'No story'} / {task.assignee?.displayName ?? 'Unassigned'} / {task.remainingEstimateHours}h remaining
                      </p>
                      <p className="mt-2 text-sm text-red-600">{task.blockerDescription ?? 'Blocked without a note'}</p>
                    </div>
                    <Link className="btn-secondary" href={`/ess/projects/${detail.project.id}/board`}>
                      Open board
                    </Link>
                  </div>
                </div>
              )) : <p className="text-sm text-[color:var(--text-muted)]">No blocked tasks right now.</p>}
            </div>
          </SectionCard>
          <SectionCard title="Recent activity" description="Admin-relevant changes from the latest project activity.">
            <div className="space-y-3">
              {detail.recentActivity.map((event) => (
                <div key={event.id} className="surface-panel p-3 text-sm">
                  <p className="font-semibold text-slate-900">{labelize(event.eventType.replace('scrum_', ''))}</p>
                  <p className="mt-1 text-[color:var(--text-muted)]">{event.actor.displayName} / {event.createdAt.slice(0, 16).replace('T', ' ')}</p>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
        <SectionCard title="Workload risk" description="Cross-check remaining hours against weekly capacity to spot overload.">
          <div className="grid gap-3 lg:grid-cols-2">
            {detail.workload.map((entry) => (
              <div key={entry.memberId} className="surface-panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{entry.employee.displayName}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {labelize(entry.role)} / {entry.taskCount} tasks / {entry.blockedCount} blocked
                    </p>
                  </div>
                  <span className={riskToneClass(entry.risk)}>{labelize(entry.risk)}</span>
                </div>
                <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                  {entry.remainingHours}h remaining / {entry.weeklyCapacity}h weekly capacity
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  }

  if (props.mode === 'access') {
    const { detail, employees } = props;

    const addMember = () => {
      startTransition(async () => {
        setError(null);
        setStatusMessage(null);
        try {
          await requestJson(`/api/v1/scrum/projects/${detail.project.id}/members`, {
            method: 'POST',
            body: JSON.stringify(memberForm)
          });
          setStatusMessage('Project member added. Refresh this page to review the updated access list.');
          setMemberForm({ employeeId: '', role: 'developer' });
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : 'Unable to add project member');
        }
      });
    };

    const saveMember = (memberId: string) => {
      const next = memberEdits[memberId];

      startTransition(async () => {
        setError(null);
        setStatusMessage(null);
        try {
          await requestJson(`/api/v1/scrum/project-members/${memberId}`, {
            method: 'PATCH',
            body: JSON.stringify(next)
          });
          setStatusMessage('Member access corrected. Refresh this page to confirm the latest state.');
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : 'Unable to update project member');
        }
      });
    };

    const removeMember = (memberId: string) => {
      const reason = window.prompt('Why are you removing this member?')?.trim() ?? '';
      if (!reason) {
        return;
      }

      startTransition(async () => {
        setError(null);
        setStatusMessage(null);
        try {
          await requestJson(`/api/v1/scrum/project-members/${memberId}`, {
            method: 'DELETE',
            body: JSON.stringify({ reason })
          });
          setStatusMessage('Member removed. Refresh this page to confirm the latest state.');
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : 'Unable to remove project member');
        }
      });
    };

    const archiveProject = () => {
      const reason = window.prompt('Why are you archiving this project?')?.trim() ?? '';
      if (!reason) {
        return;
      }

      startTransition(async () => {
        setError(null);
        setStatusMessage(null);
        try {
          await requestJson(`/api/v1/scrum/projects/${detail.project.id}`, {
            method: 'DELETE',
            body: JSON.stringify({ reason })
          });
          setStatusMessage('Project archived. Refresh the page to confirm the latest status.');
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : 'Unable to archive project');
        }
      });
    };

    return (
      <div className="space-y-6">
        <PageHeader
          label="Scrum governance"
          title={`Access correction / ${detail.project.projectKey}`}
          subtitle="Use this page for tenant-level fixes: role correction, emergency replacement, inactive-user cleanup, and archive decisions."
          actions={
            <div className="flex flex-wrap gap-3">
              <Link className="btn-secondary" href={`/app/scrum/projects/${detail.project.id}`}>Project governance</Link>
              <Link className="btn-secondary" href={`/app/scrum/projects/${detail.project.id}/audit`}>Audit log</Link>
            </div>
          }
        />
        {error ? <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
        {statusMessage ? <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{statusMessage}</p> : null}
        <SectionCard title="Add or restore member access" description="Bring a tenant employee into this project when ownership or delivery access needs correction.">
          <div className="grid gap-4 md:grid-cols-[1fr_12rem_auto]">
            <select
              className="input-field"
              value={memberForm.employeeId}
              onChange={(event) => {
                setMemberForm((current) => ({ ...current, employeeId: event.target.value }));
              }}
            >
              <option value="">Choose employee</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.displayName} / {employee.email}
                </option>
              ))}
            </select>
            <select
              className="input-field"
              value={memberForm.role}
              onChange={(event) => {
                setMemberForm((current) => ({ ...current, role: event.target.value }));
              }}
            >
              {['product_owner', 'scrum_master', 'developer', 'qa', 'designer'].map((role) => (
                <option key={role} value={role}>
                  {labelize(role)}
                </option>
              ))}
            </select>
            <button className="btn-primary" type="button" disabled={pending} onClick={addMember}>
              Add member
            </button>
          </div>
        </SectionCard>
        <SectionCard title="Current project access" description="Correct roles, rebalance allocation, or remove inactive access with an audited reason.">
          <div className="grid gap-4">
            {detail.members.map((member) => {
              const currentEdit =
                memberEdits[member.id] ?? {
                  role: member.role,
                  allocationPercent: member.allocationPercent,
                  hoursPerDay: member.hoursPerDay
                };

              return (
                <div key={member.id} className="surface-panel p-4">
                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_12rem_10rem_10rem_auto_auto]">
                    <div>
                      <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {member.employee.email} / {member.employee.designation ?? 'No designation'} / {labelize(member.employee.employmentStatus ?? 'active')}
                      </p>
                    </div>
                    <select
                      className="input-field"
                      value={currentEdit.role}
                      onChange={(event) => {
                        setMemberEdits((current) => ({
                          ...current,
                          [member.id]: {
                            ...currentEdit,
                            role: event.target.value
                          }
                        }));
                      }}
                    >
                      {['product_owner', 'scrum_master', 'developer', 'qa', 'designer'].map((role) => (
                        <option key={role} value={role}>
                          {labelize(role)}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input-field"
                      type="number"
                      min={1}
                      max={100}
                      value={currentEdit.allocationPercent}
                      onChange={(event) => {
                        setMemberEdits((current) => ({
                          ...current,
                          [member.id]: {
                            ...currentEdit,
                            allocationPercent: Number(event.target.value)
                          }
                        }));
                      }}
                    />
                    <input
                      className="input-field"
                      type="number"
                      min={1}
                      max={24}
                      value={currentEdit.hoursPerDay}
                      onChange={(event) => {
                        setMemberEdits((current) => ({
                          ...current,
                          [member.id]: {
                            ...currentEdit,
                            hoursPerDay: Number(event.target.value)
                          }
                        }));
                      }}
                    />
                    <button className="btn-secondary" type="button" disabled={pending} onClick={() => { saveMember(member.id); }}>
                      Save
                    </button>
                    <button className="btn-secondary" type="button" disabled={pending} onClick={() => { removeMember(member.id); }}>
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
        <SectionCard title="Admin correction tools" description="Use archive only when the project should no longer be used operationally.">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[color:var(--text-muted)]">
              Archiving is a tenant-admin governance action and requires an audit reason.
            </p>
            <button className="btn-secondary" type="button" disabled={pending} onClick={archiveProject}>
              Archive project
            </button>
          </div>
        </SectionCard>
      </div>
    );
  }

  if (props.mode === 'audit') {
    return (
      <div className="space-y-6">
        <PageHeader
          label="Scrum governance"
          title={`Audit log / ${props.audit.project.projectKey}`}
          subtitle="Sensitive Scrum changes, admin corrections, and lifecycle events are reviewed here."
          actions={
            <div className="flex flex-wrap gap-3">
              <Link className="btn-secondary" href={`/app/scrum/projects/${props.audit.project.id}`}>Project governance</Link>
              <Link className="btn-secondary" href={`/app/scrum/projects/${props.audit.project.id}/access`}>Access correction</Link>
            </div>
          }
        />
        <SectionCard title="Recorded events" description="Newest events appear first so tenant admins can audit recent corrections and role changes.">
          <div className="space-y-3">
            {props.audit.events.map((event) => (
              <div key={event.id} className="surface-panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">{labelize(event.eventType.replace('scrum_', ''))}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {event.actor.displayName} / {event.actor.email} / {event.createdAt.slice(0, 16).replace('T', ' ')}
                    </p>
                  </div>
                  <span className="status-pill-neutral">{labelize(event.entityType)}</span>
                </div>
                {Object.keys(event.metadata ?? {}).length ? (
                  <pre className="mt-3 overflow-x-auto rounded-2xl bg-slate-50 p-3 text-xs text-slate-700">
                    {JSON.stringify(event.metadata, null, 2)}
                  </pre>
                ) : null}
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  }

  if (props.mode === 'reports') {
    const exportReports = () => {
      startTransition(async () => {
        setError(null);
        setStatusMessage(null);
        try {
          await requestJson('/api/v1/scrum/governance/reports/export', {
            method: 'POST',
            body: JSON.stringify({})
          });
          setStatusMessage('Tenant Scrum report export was generated and audited.');
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : 'Unable to export Scrum reports');
        }
      });
    };

    return (
      <div className="space-y-6">
        <PageHeader
          label="Scrum governance"
          title="Tenant Scrum reports"
          subtitle="Cross-project health for workload risk, blocked work, and delivery predictability."
          actions={
            <div className="flex flex-wrap gap-3">
              {renderTopNav()}
              <button className="btn-primary" type="button" disabled={pending} onClick={exportReports}>
                Export audited summary
              </button>
            </div>
          }
        />
        {error ? <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
        {statusMessage ? <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{statusMessage}</p> : null}
        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Projects" value={props.reports.summary.totalProjects} hint="Total Scrum projects" />
          <StatCard label="Blocked" value={props.reports.summary.blockedTasks} hint="Blocked tasks across tenant" tone="warning" />
          <StatCard label="Overloaded" value={props.reports.summary.overloadedMembers} hint="Members above safe weekly capacity" />
          <StatCard label="Predictability" value={String(props.reports.summary.averagePredictability) + '%'} hint="Average committed vs completed points" tone="brand" />
        </div>
        <SectionCard title="Portfolio view" description="Review which projects need intervention first.">
          <div className="grid gap-3">
            {props.reports.projects.map((entry) => (
              <div key={entry.project.id} className="surface-panel p-4">
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_10rem_10rem_10rem_10rem_auto]">
                  <div>
                    <p className="font-semibold text-slate-900">{entry.project.projectKey} / {entry.project.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">{labelize(entry.project.status)}</p>
                  </div>
                  <div className="text-sm text-[color:var(--text-muted)]">
                    <p className="font-semibold text-slate-900">{entry.blockedTasks}</p>
                    <p>Blocked</p>
                  </div>
                  <div className="text-sm text-[color:var(--text-muted)]">
                    <p className="font-semibold text-slate-900">{entry.remainingHours}h</p>
                    <p>Remaining</p>
                  </div>
                  <div className="text-sm text-[color:var(--text-muted)]">
                    <p className="font-semibold text-slate-900">{entry.weeklyCapacity}h</p>
                    <p>Weekly capacity</p>
                  </div>
                  <div className="text-sm text-[color:var(--text-muted)]">
                    <p className="font-semibold text-slate-900">{entry.predictability}%</p>
                    <p>Predictability</p>
                  </div>
                  <Link className="btn-secondary" href={`/app/scrum/projects/${entry.project.id}`}>
                    Open
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    );
  }

  const saveSettings = () => {
    startTransition(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson('/api/v1/scrum/governance/settings', {
          method: 'PATCH',
          body: JSON.stringify({
            projectCreatorPolicy: settingsForm
          })
        });
        setStatusMessage('Tenant Scrum settings updated.');
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update Scrum settings');
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Scrum governance"
        title="Tenant Scrum settings"
        subtitle="Control tenant-level Scrum policy here. This does not replace project-level day-to-day settings in ESS."
        actions={renderTopNav()}
      />
      {error ? <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
      {statusMessage ? <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{statusMessage}</p> : null}
      <SectionCard title="Project creation policy" description="Decide who is allowed to start v1 Scrum projects in this tenant.">
        <div className="space-y-4 rounded-[1.5rem] border bg-slate-50/70 p-5" style={{ borderColor: 'var(--border)' }}>
          <label className="space-y-2 text-sm font-medium">
            <FormLabel>Who may create Scrum projects</FormLabel>
            <select
              className="input-field"
              value={settingsForm}
              onChange={(event) => {
                setSettingsForm(event.target.value);
              }}
            >
              <option value="managers_and_tenant_admins">Reporting managers and tenant admins</option>
              <option value="tenant_admin_only">Tenant admins only</option>
              <option value="selected_employees">Selected employees (deferred policy placeholder)</option>
            </select>
          </label>
          <p className="text-sm text-[color:var(--text-muted)]">
            Current v1 recommendation remains managers and tenant admins, because most project setup work starts with managers while governance remains under tenant admin oversight.
          </p>
          <div className="flex justify-end">
            <button className="btn-primary min-w-40" type="button" disabled={pending} onClick={saveSettings}>
              Save settings
            </button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
