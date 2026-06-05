'use client';

import { SectionCard, SplitPanel, StatCard } from '@/components/ui/workspace-primitives';
import type { ScrumReportWorkspaceData } from './report-types';

type CapacityReportProps = ScrumReportWorkspaceData;

type CapacityTone = 'balanced' | 'warning' | 'risk';

const formatPercent = (value: number) => `${value}%`;

const getTaskLoadHours = (
  sprintStatus: string,
  task: {
    originalEstimateHours?: number;
    remainingEstimateHours: number;
    timeLoggedHours: number;
  }
) => {
  if (sprintStatus === 'completed') {
    return task.originalEstimateHours ?? task.timeLoggedHours ?? task.remainingEstimateHours;
  }

  return task.remainingEstimateHours;
};

const getToneClasses = (tone: CapacityTone) =>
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
            background: `conic-gradient(#f59e0b 0 ${bounded}%, #e5e7eb ${bounded}% 100%)`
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

export function CapacityReport({
  workspace,
  selectedSprint
}: CapacityReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Capacity"
        description="Per-member capacity, assigned work, and utilization."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review capacity.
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

  const memberCapacity = workspace.members.map((member) => {
    const memberTasks = sprintTasks.filter((task) => task.assigneeProjectMemberId === member.id);
    const assignedHours = Number(
      memberTasks.reduce((sum, task) => sum + getTaskLoadHours(sprint.status, task), 0).toFixed(1)
    );
    const capacityHours = Number((sprint.capacityHours * (member.allocationPercent / 100)).toFixed(1));
    const utilization = capacityHours > 0
      ? Number(((assignedHours / capacityHours) * 100).toFixed(1))
      : 0;
    const status =
      assignedHours === 0
        ? 'Idle'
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
      capacityHours,
      utilization,
      status
    };
  });

  const totalCapacity = Math.round(sprint.capacityHours);
  const assignedHours = Number(memberCapacity.reduce((sum, member) => sum + member.assignedHours, 0).toFixed(1));
  const idleHours = Math.max(0, Number((totalCapacity - assignedHours).toFixed(1)));
  const utilization = totalCapacity > 0 ? Math.round((assignedHours / totalCapacity) * 100) : 0;
  const idleMembers = memberCapacity.filter((member) => member.assignedHours === 0);
  const overloadedMembers = memberCapacity.filter((member) => member.utilization > 100);
  const busiestMember = memberCapacity.reduce<(typeof memberCapacity)[number] | null>((best, member) => {
    if (!best || member.assignedHours > best.assignedHours) {
      return member;
    }
    return best;
  }, null);

  const tone: CapacityTone =
    idleMembers.length >= Math.ceil(workspace.members.length / 2) || utilization < 40
      ? 'risk'
      : overloadedMembers.length > 0 || utilization < 65
        ? 'warning'
        : 'balanced';
  const toneClasses = getToneClasses(tone);
  const verdictTitle =
    tone === 'balanced'
      ? 'Capacity is balanced - work is reasonably distributed'
      : tone === 'warning'
        ? 'Capacity is uneven - rebalance before sprint pressure rises'
        : 'Severely under-utilized - work is not distributed';
  const verdictBody =
    tone === 'balanced'
      ? `${formatPercent(utilization)} utilization across ${workspace.members.length} members. Most of the sprint capacity is being used without obvious overload pockets.`
      : tone === 'warning'
        ? `${formatPercent(utilization)} utilization with ${idleMembers.length} idle member${idleMembers.length === 1 ? '' : 's'} and ${overloadedMembers.length} overloaded member${overloadedMembers.length === 1 ? '' : 's'}. The sprint needs redistribution before it drifts.`
        : `${formatPercent(utilization)} utilization with ${idleMembers.length} of ${workspace.members.length} members carrying no assigned work. This is likely the root cause of slow delivery and weak burndown movement.`;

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
          value={`${totalCapacity}h`}
          hint={`Across ${workspace.members.length} members`}
          tone="brand"
        />
        <StatCard
          label="Assigned work"
          value={`${assignedHours}h`}
          hint={
            sprint.status === 'completed'
              ? `${formatPercent(utilization)} of sprint capacity at completion`
              : `${formatPercent(utilization)} of sprint capacity`
          }
          tone={utilization >= 65 ? 'success' : 'warning'}
        />
        <StatCard
          label="Idle capacity"
          value={`${idleHours}h`}
          hint="Unused sprint capacity"
          tone={idleHours > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Members idle"
          value={`${idleMembers.length}/${workspace.members.length}`}
          hint={idleMembers.length ? 'No sprint tasks assigned' : 'All members have load'}
          tone={idleMembers.length ? 'warning' : 'success'}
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
            description={
              sprint.status === 'completed'
                ? 'Member-by-member delivered or estimated hours in the selected sprint.'
                : 'Member-by-member assigned hours in the selected sprint.'
            }
            actions={
              busiestMember ? (
                <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                  {busiestMember.name.split(' ')[0]} carries most
                </span>
              ) : null
            }
          >
            <div className="space-y-3">
              {memberCapacity.map((member) => {
                const width = Math.max(
                  (member.assignedHours / Math.max(1, ...memberCapacity.map((item) => item.assignedHours))) * 100,
                  member.assignedHours > 0 ? 6 : 0
                );

                return (
                  <div key={member.id} className="space-y-2 rounded-2xl border border-slate-100 p-4">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="font-semibold text-slate-900">{member.name}</p>
                      <p className="text-[color:var(--text-muted)]">{member.assignedHours}h</p>
                    </div>
                    <div className="h-3 rounded-full bg-slate-100">
                      <div className="h-3 rounded-full bg-amber-500" style={{ width: `${width}%` }} />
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
            ? 'Delivered or estimated work versus each member\'s sprint capacity.'
            : 'Assigned work versus each member\'s sprint capacity.'
        }
        actions={
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            faint line = capacity
          </span>
        }
      >
        <div className="space-y-4">
          {memberCapacity.map((member) => {
            const width = Math.min(member.utilization, 100);
            const toneClass =
              member.status === 'Overloaded'
                ? 'bg-rose-500'
                : member.status === 'Idle'
                  ? 'bg-slate-300'
                  : member.status === 'Light'
                    ? 'bg-amber-500'
                    : 'bg-lime-600';

            return (
              <div key={member.id} className="rounded-2xl border border-slate-100 px-4 py-4">
                <div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)_8rem_6rem] md:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{member.name}</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {member.tasks} task{member.tasks === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="h-3 rounded-full bg-slate-100">
                      <div className={`h-3 rounded-full ${toneClass}`} style={{ width: `${width}%` }} />
                    </div>
                    <p className="text-xs text-[color:var(--text-muted)]">
                      Assigned vs capacity (~{Math.round(member.capacityHours)}h each)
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
                        member.status === 'Overloaded'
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
            {idleMembers.length > 0
              ? `Rebalancing ${assignedHours}h across all ${workspace.members.length} members would reduce the current concentration and improve capacity usage.`
              : `Capacity is distributed across the full sprint team, which should support steadier burndown and less execution risk.`}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Implementation scaffold"
        description="This report is wired to live sprint member capacity and assignment data."
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            Next slice
          </span>
        }
      >
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 text-sm leading-6 text-sky-900">
          This capacity view now computes per-member sprint capacity from allocation percent and sprint hours, then
          compares that against assigned remaining task effort. The next slice can add leave adjustments, partial-day
          availability, and stronger overload thresholds.
        </div>
      </SectionCard>
    </div>
  );
}
