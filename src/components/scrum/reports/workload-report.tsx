'use client';

import { SectionCard, SplitPanel, StatCard } from '@/components/ui/workspace-primitives';
import type { ScrumReportWorkspaceData } from './report-types';

type WorkloadReportProps = ScrumReportWorkspaceData;

type WorkloadTone = 'balanced' | 'warning' | 'risk';

const formatPercent = (value: number) => `${value}%`;

const getTaskLoadHours = (
  sprintStatus: string,
  task: {
    originalEstimateHours?: number;
    remainingEstimateHours: number;
    timeLoggedHours: number;
    status: string;
  }
) => {
  if (sprintStatus === 'completed') {
    return task.originalEstimateHours ?? task.timeLoggedHours ?? task.remainingEstimateHours;
  }

  return task.status === 'completed' || task.status === 'done' ? 0 : task.remainingEstimateHours;
};

const getToneClasses = (tone: WorkloadTone) =>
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

export function WorkloadReport({
  workspace,
  selectedSprint
}: WorkloadReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Workload"
        description="Remaining work distribution and blocked load by member."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review workload.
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
    const activeHours = Number(
      memberTasks.reduce((sum, task) => sum + getTaskLoadHours(sprint.status, task), 0).toFixed(1)
    );
    const blockedHours = Number(
      memberTasks
        .filter((task) => task.isBlocked || task.status === 'blocked')
        .reduce((sum, task) => sum + getTaskLoadHours(sprint.status, task), 0)
        .toFixed(1)
    );
    const status =
      activeHours === 0
        ? 'Idle'
        : blockedHours > 0
          ? 'Blocked'
          : 'Active';

    return {
      id: member.id,
      name: member.employee.displayName,
      taskCount: memberTasks.length,
      activeHours,
      blockedHours,
      status
    };
  });

  const totalWork = Number(memberLoad.reduce((sum, member) => sum + member.activeHours, 0).toFixed(1));
  const blockedWork = Number(memberLoad.reduce((sum, member) => sum + member.blockedHours, 0).toFixed(1));
  const loadedMembers = memberLoad.filter((member) => member.activeHours > 0);
  const idleMembers = memberLoad.filter((member) => member.activeHours === 0);
  const largestLoad = Math.max(0, ...memberLoad.map((member) => member.activeHours));
  const busiestMember = memberLoad.find((member) => member.activeHours === largestLoad) ?? null;
  const evenShare = workspace.members.length ? Number((totalWork / workspace.members.length).toFixed(1)) : 0;
  const concentratedShare =
    totalWork > 0 && busiestMember ? Math.round((busiestMember.activeHours / totalWork) * 100) : 0;

  const tone: WorkloadTone =
    loadedMembers.length <= 1 && totalWork > 0
      ? 'risk'
      : blockedWork > 0 || idleMembers.length >= Math.ceil(workspace.members.length / 2)
        ? 'warning'
        : 'balanced';
  const toneClasses = getToneClasses(tone);
  const verdictTitle =
    tone === 'balanced'
      ? 'Workload is reasonably spread - the team can move in parallel'
      : tone === 'warning'
        ? 'Workload needs rebalancing - too much work is sitting with too few people'
        : 'Work concentrated on one person - no parallel flow';
  const verdictBody =
    tone === 'balanced'
      ? `${totalWork}h is distributed across ${loadedMembers.length} member${loadedMembers.length === 1 ? '' : 's'}, with ${blockedWork}h blocked. Workload spread is supporting team flow.`
      : tone === 'warning'
        ? `${totalWork}h remains with ${loadedMembers.length}/${workspace.members.length} member${loadedMembers.length === 1 ? '' : 's'} loaded and ${blockedWork}h blocked. Reassigning work should improve sprint flow quickly.`
        : `${totalWork}h remains with a single member while ${idleMembers.length} people sit idle. Nothing is blocked, so the fix is distribution rather than escalation.`;

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${toneClasses.panel}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-lg font-semibold">{verdictTitle}</p>
            <p className="max-w-4xl text-sm leading-6">{verdictBody}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneClasses.badge}`}>
            {loadedMembers.length}/{workspace.members.length} loaded
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={sprint.status === 'completed' ? 'Sprint work' : 'Remaining work'}
          value={`${totalWork}h`}
          hint={sprint.status === 'completed' ? 'Estimated sprint load delivered' : 'Across the sprint'}
          tone="brand"
        />
        <StatCard
          label="Loaded members"
          value={`${loadedMembers.length}/${workspace.members.length}`}
          hint={idleMembers.length ? `${idleMembers.length} idle` : 'Everyone has work'}
          tone={idleMembers.length ? 'warning' : 'success'}
        />
        <StatCard
          label="Blocked load"
          value={`${blockedWork}h`}
          hint={blockedWork > 0 ? 'Blocked work needs follow-up' : 'Nothing blocked'}
          tone={blockedWork > 0 ? 'warning' : 'success'}
        />
        <StatCard
          label="Balance"
          value={busiestMember ? (concentratedShare >= 100 ? 'Skewed' : `${concentratedShare}%`) : 'N/A'}
          hint={busiestMember ? `${concentratedShare}% on ${busiestMember.name.split(' ')[0]}` : 'No assigned work'}
          tone={concentratedShare > 60 ? 'warning' : 'neutral'}
        />
      </div>

      <SplitPanel
        main={(
          <SectionCard
            title="Work distribution"
            description={
              sprint.status === 'completed'
                ? 'Delivered or estimated work by member in the selected sprint.'
                : 'Remaining work by member in the selected sprint.'
            }
            actions={
              <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
                {busiestMember ? `${busiestMember.name.split(' ')[0]} carries most` : 'No assigned work'}
              </span>
            }
          >
            <div className="space-y-3">
              {memberLoad.map((member) => {
                const width = Math.max(
                  (member.activeHours / Math.max(1, ...memberLoad.map((item) => item.activeHours))) * 100,
                  member.activeHours > 0 ? 6 : 0
                );

                return (
                  <div key={member.id} className="space-y-2 rounded-2xl border border-slate-100 p-4">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <p className="font-semibold text-slate-900">{member.name}</p>
                      <p className="text-[color:var(--text-muted)]">{member.activeHours}h</p>
                    </div>
                    <div className="h-3 rounded-full bg-slate-100">
                      <div className="h-3 rounded-full bg-blue-500" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        )}
        aside={(
          <SectionCard
            title="Blocked load"
            description="How much of the current workload is blocked rather than merely concentrated."
            actions={
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${blockedWork > 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                {blockedWork > 0 ? 'Needs follow-up' : 'Clear'}
              </span>
            }
          >
            <div className="space-y-5 text-center">
              <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 ${blockedWork > 0 ? 'border-rose-300 text-rose-700' : 'border-emerald-300 text-emerald-700'}`}>
                <span className="text-3xl font-semibold">{blockedWork > 0 ? '!' : 'O'}</span>
              </div>
              <div>
                <p className="text-4xl font-semibold tracking-tight text-slate-900">{blockedWork}h</p>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {blockedWork > 0
                    ? 'Blocked work needs intervention before the sprint can recover.'
                    : 'No member is carrying blocked workload. The issue is distribution rather than impediments.'}
                </p>
              </div>
            </div>
          </SectionCard>
        )}
      />

      <SectionCard
        title="Remaining work by member"
        description={
          sprint.status === 'completed'
            ? 'Delivered or estimated sprint work by member, separated into active and blocked load.'
            : 'Remaining load by member, separated into active and blocked work.'
        }
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            blue = active · red = blocked
          </span>
        }
      >
        <div className="space-y-4">
          {memberLoad.map((member) => {
            const base = Math.max(1, ...memberLoad.map((item) => item.activeHours));
            const activeWidth = Math.max((member.activeHours / base) * 100, member.activeHours > 0 ? 6 : 0);
            const blockedWidth =
              member.activeHours > 0 ? Math.max((member.blockedHours / base) * 100, member.blockedHours > 0 ? 3 : 0) : 0;

            return (
              <div key={member.id} className="rounded-2xl border border-slate-100 px-4 py-4">
                <div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)_5rem_6rem] md:items-center">
                  <div>
                    <p className="font-semibold text-slate-900">{member.name}</p>
                    <p className="text-sm text-[color:var(--text-muted)]">
                      {member.taskCount} task{member.taskCount === 1 ? '' : 's'} · {member.blockedHours}h blocked
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="h-3 rounded-full bg-slate-100">
                      <div className="h-3 rounded-full bg-blue-500" style={{ width: `${activeWidth}%` }} />
                    </div>
                    {blockedWidth > 0 ? (
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-rose-500" style={{ width: `${blockedWidth}%` }} />
                      </div>
                    ) : null}
                  </div>
                  <div className="text-sm text-right">
                    <p className="font-semibold text-slate-900">{member.activeHours}h</p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        member.status === 'Blocked'
                          ? 'bg-rose-50 text-rose-700'
                          : member.status === 'Idle'
                            ? 'bg-slate-100 text-slate-700'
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
            {totalWork > 0
              ? `A balanced spread would put about ${evenShare}h on each member.`
              : sprint.status === 'completed'
                ? 'This completed sprint shows no remaining load because the work is already closed.'
                : 'No remaining sprint work is currently assigned.'}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Implementation scaffold"
        description="This report is wired to live sprint task distribution by assignee."
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            Next slice
          </span>
        }
      >
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 text-sm leading-6 text-sky-900">
          This workload view is powered by live sprint tasks grouped by assignee, with blocked work tracked
          separately from active load. The next slice can add balancing targets, recommendations, and stronger
          anomaly explanations.
        </div>
      </SectionCard>
    </div>
  );
}
