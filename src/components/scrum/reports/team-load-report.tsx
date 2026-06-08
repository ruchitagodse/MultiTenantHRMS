'use client';

import { SectionCard, SplitPanel, StatCard } from '@/components/ui/workspace-primitives';
import type { ScrumReportWorkspaceData } from './report-types';

type TeamLoadReportProps = ScrumReportWorkspaceData;

type TeamLoadTone = 'balanced' | 'warning' | 'risk';

const formatPercent = (value: number) => `${String(value)}%`;

const getTaskLoadHours = (
  sprintStatus: string,
  task: {
    originalEstimateHours?: number;
    remainingEstimateHours: number;
    timeLoggedHours: number;
  }
) => {
  if (sprintStatus === 'completed') {
    return task.originalEstimateHours != null ? task.originalEstimateHours : task.timeLoggedHours;
  }

  return task.remainingEstimateHours;
};

const getToneClasses = (tone: TeamLoadTone) =>
  tone === 'balanced'
    ? {
        panel: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        badge: 'bg-emerald-700 text-white'
      }
    : tone === 'warning'
      ? {
          panel: 'border-amber-200 bg-amber-50 text-amber-800',
          badge: 'bg-amber-700 text-white'
        }
      : {
          panel: 'border-rose-200 bg-rose-50 text-rose-800',
          badge: 'bg-rose-700 text-white'
        };

function UtilizationRing({
  utilization,
  assignedHours,
  idleHours
}: {
  utilization: number;
  assignedHours: number;
  idleHours: number;
}) {
  const bounded = Math.min(Math.max(utilization, 0), 100);

  return (
    <div className="space-y-5">
      <div className="mx-auto relative h-[220px] w-[220px]">
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `conic-gradient(#f59e0b 0 ${String(bounded)}%, #e5e7eb ${String(bounded)}% 100%)`
          }}
        />
        <div className="absolute inset-[28px] rounded-full bg-white" />
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-4xl font-semibold tracking-tight text-slate-900">{formatPercent(utilization)}</p>
          <p className="text-sm text-[color:var(--text-muted)]">utilized</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
        <span className="inline-flex items-center gap-2 text-[color:var(--text-muted)]">
          <span className="h-3 w-3 rounded-full bg-amber-500" />
          Assigned ({assignedHours}h)
        </span>
        <span className="inline-flex items-center gap-2 text-[color:var(--text-muted)]">
          <span className="h-3 w-3 rounded-full bg-slate-200" />
          Idle ({idleHours}h)
        </span>
      </div>
    </div>
  );
}

export function TeamLoadReport({
  workspace,
  selectedSprint
}: TeamLoadReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Team Load"
        description="Per-member capacity, utilization, and workload distribution."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review team load.
        </p>
      </SectionCard>
    );
  }

  const sprintStories = workspace.stories.filter((story) => story.sprintId === sprint.id);
  const sprintStoryKeys = new Set(sprintStories.map((story) => story.storyKey));
  const sprintTasks = workspace.tasks.filter((task) => {
    const storyKey = task.story?.storyKey ?? '';
    return Boolean(storyKey && sprintStoryKeys.has(storyKey));
  });

  const memberLoad = workspace.members.map((member) => {
    const memberTasks = sprintTasks.filter((task) => task.assigneeProjectMemberId === member.id);
    const assignedHours = Number(
      memberTasks.reduce((sum, task) => sum + getTaskLoadHours(sprint.status, task), 0).toFixed(1)
    );
    const blockedHours = Number(
      memberTasks
        .filter((task) => task.isBlocked || task.status === 'blocked')
        .reduce((sum, task) => sum + getTaskLoadHours(sprint.status, task), 0)
        .toFixed(1)
    );
    const capacityHours = Number((sprint.capacityHours * (member.allocationPercent / 100)).toFixed(1));
    const utilization = capacityHours > 0 ? Number(((assignedHours / capacityHours) * 100).toFixed(1)) : 0;
    const status =
      assignedHours === 0
        ? 'Idle'
        : blockedHours > 0
          ? 'Blocked'
          : utilization > 100
            ? 'Overloaded'
            : utilization < 40
              ? 'Light'
              : 'Active';

    return {
      id: member.id,
      name: member.employee.displayName,
      tasks: memberTasks.length,
      assignedHours,
      blockedHours,
      capacityHours,
      utilization,
      status
    };
  });

  const totalCapacity = Math.round(sprint.capacityHours);
  const assignedHours = Number(memberLoad.reduce((sum, member) => sum + member.assignedHours, 0).toFixed(1));
  const blockedWork = Number(memberLoad.reduce((sum, member) => sum + member.blockedHours, 0).toFixed(1));
  const idleHours = Math.max(0, Number((totalCapacity - assignedHours).toFixed(1)));
  const utilization = totalCapacity > 0 ? Math.round((assignedHours / totalCapacity) * 100) : 0;
  const idleMembers = memberLoad.filter((member) => member.assignedHours === 0);
  const loadedMembers = memberLoad.filter((member) => member.assignedHours > 0);
  const overloadedMembers = memberLoad.filter((member) => member.utilization > 100);
  const busiestMember = memberLoad.reduce<(typeof memberLoad)[number] | null>((best, member) => {
    if (!best || member.assignedHours > best.assignedHours) {
      return member;
    }
    return best;
  }, null);
  const evenShare = workspace.members.length ? Number((assignedHours / workspace.members.length).toFixed(1)) : 0;
  const concentratedShare =
    assignedHours > 0 && busiestMember ? Math.round((busiestMember.assignedHours / assignedHours) * 100) : 0;

  const tone: TeamLoadTone =
    idleMembers.length >= Math.ceil(workspace.members.length / 2) || utilization < 40 || (loadedMembers.length <= 1 && assignedHours > 0)
      ? 'risk'
      : overloadedMembers.length > 0 || blockedWork > 0 || utilization < 65
        ? 'warning'
        : 'balanced';
  const toneClasses = getToneClasses(tone);
  const verdictTitle =
    tone === 'balanced'
      ? 'Team load is balanced — work can move in parallel'
      : tone === 'warning'
        ? 'Team load is uneven — rebalance before sprint pressure rises'
        : 'Team load is concentrated — work is not distributed';
  const verdictBody =
    tone === 'balanced'
      ? `${formatPercent(utilization)} utilization across ${String(workspace.members.length)} members, with ${String(blockedWork)}h blocked. Capacity is being used without obvious overload pockets.`
      : tone === 'warning'
        ? `${formatPercent(utilization)} utilization with ${String(idleMembers.length)} idle and ${String(overloadedMembers.length)} overloaded member${overloadedMembers.length === 1 ? '' : 's'}, plus ${String(blockedWork)}h blocked. The sprint needs redistribution before it drifts.`
        : `${formatPercent(utilization)} utilization with ${String(idleMembers.length)} of ${String(workspace.members.length)} members carrying no assigned work. This concentration is a likely root cause of slow delivery and weak burndown movement.`;

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${toneClasses.panel}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-lg font-semibold">{verdictTitle}</p>
            <p className="max-w-4xl text-sm leading-6">{verdictBody}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneClasses.badge}`}>
            {formatPercent(utilization)} utilized
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total capacity"
          value={`${String(totalCapacity)}h`}
          hint={`Across ${String(workspace.members.length)} members`}
          tone="brand"
        />
        <StatCard
          label={sprint.status === 'completed' ? 'Work delivered' : 'Assigned work'}
          value={`${String(assignedHours)}h`}
          hint={`${formatPercent(utilization)} of sprint capacity`}
          tone={utilization >= 65 ? 'success' : 'warning'}
        />
        <StatCard
          label="Members idle"
          value={`${String(idleMembers.length)}/${String(workspace.members.length)}`}
          hint={idleMembers.length ? 'No sprint tasks assigned' : 'All members have load'}
          tone={idleMembers.length ? 'warning' : 'success'}
        />
        <StatCard
          label="Blocked load"
          value={`${String(blockedWork)}h`}
          hint={blockedWork > 0 ? 'Blocked work needs follow-up' : 'Nothing blocked'}
          tone={blockedWork > 0 ? 'warning' : 'success'}
        />
      </div>

      <SplitPanel
        main={(
          <SectionCard
            title="Team utilization"
            description={
              sprint.status === 'completed'
                ? 'Estimated work delivered in the sprint as a share of sprint capacity.'
                : 'Assigned remaining work as a share of sprint capacity.'
            }
          >
            <UtilizationRing utilization={utilization} assignedHours={assignedHours} idleHours={idleHours} />
          </SectionCard>
        )}
        aside={(
          <SectionCard
            title="Where the work sits"
            description="Member-by-member assigned hours in the selected sprint."
            actions={
              busiestMember && busiestMember.assignedHours > 0 ? (
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                  {concentratedShare}% on {busiestMember.name.split(' ')[0]}
                </span>
              ) : null
            }
          >
            <div className="space-y-3">
              {memberLoad.map((member) => {
                const width = Math.max(
                  (member.assignedHours / Math.max(1, ...memberLoad.map((item) => item.assignedHours))) * 100,
                  member.assignedHours > 0 ? 6 : 0
                );

                return (
                  <div key={member.id} className="space-y-2 rounded-2xl border border-slate-100 p-4">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="font-semibold text-slate-900">{member.name}</p>
                      <p className="text-[color:var(--text-muted)]">{member.assignedHours}h</p>
                    </div>
                    <div className="h-3 rounded-full bg-slate-100">
                    <div className="h-3 rounded-full bg-amber-500" style={{ width: `${String(width)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        )}
      />

      <SectionCard
        title="Per-member capacity & load"
        description={
          sprint.status === 'completed'
            ? "Delivered or estimated work versus each member's sprint capacity, with blocked load called out."
            : "Assigned work versus each member's sprint capacity, with blocked load called out."
        }
        actions={
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            blue bar = utilization · red = blocked
          </span>
        }
      >
        <div className="space-y-4">
          {memberLoad.map((member) => {
            const width = Math.min(member.utilization, 100);
            const toneClass =
              member.status === 'Overloaded'
                ? 'bg-rose-500'
                : member.status === 'Idle'
                  ? 'bg-slate-300'
                  : member.status === 'Blocked'
                    ? 'bg-rose-400'
                    : member.status === 'Light'
                      ? 'bg-amber-500'
                      : 'bg-lime-600';
            const blockedWidth =
              member.assignedHours > 0
                ? Math.max((member.blockedHours / Math.max(1, member.assignedHours)) * 100, member.blockedHours > 0 ? 3 : 0)
                : 0;

            return (
              <div key={member.id} className="rounded-2xl border border-slate-100 px-4 py-4">
                <div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)_8rem_6rem] md:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{member.name}</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {member.tasks} task{member.tasks === 1 ? '' : 's'}
                      {member.blockedHours > 0 ? ` · ${String(member.blockedHours)}h blocked` : ''}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="h-3 rounded-full bg-slate-100">
                      <div className={`h-3 rounded-full ${toneClass}`} style={{ width: `${String(width)}%` }} />
                    </div>
                    {blockedWidth > 0 ? (
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-rose-500" style={{ width: `${String(blockedWidth)}%` }} />
                      </div>
                    ) : null}
                    <p className="text-xs text-[color:var(--text-muted)]">
                      Assigned vs capacity (~{Math.round(member.capacityHours)}h)
                    </p>
                  </div>
                  <div className="text-sm text-right">
                    <p className="font-semibold text-slate-900">
                      {member.assignedHours}h / {Math.round(member.capacityHours)}h
                    </p>
                    <p className="text-[color:var(--text-muted)]">{formatPercent(Math.round(member.utilization))}</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        member.status === 'Overloaded' || member.status === 'Blocked'
                          ? 'bg-rose-50 text-rose-700'
                          : member.status === 'Idle'
                            ? 'bg-slate-100 text-slate-700'
                            : member.status === 'Light'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {member.status}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
            {idleMembers.length > 0 && assignedHours > 0
              ? `A balanced spread would put about ${String(evenShare)}h on each member; rebalancing would reduce the current concentration.`
              : assignedHours > 0
                ? 'Capacity is distributed across the sprint team, which should support steadier burndown and less execution risk.'
                : sprint.status === 'completed'
                  ? 'This completed sprint shows no remaining load because the work is already closed.'
                  : 'No sprint work is currently assigned.'}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
