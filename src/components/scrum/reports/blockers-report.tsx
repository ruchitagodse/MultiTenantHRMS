'use client';

import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';

type BlockersReportProps = ScrumReportWorkspaceData;

type BlockerTone = 'clear' | 'warning' | 'critical';

const formatPriority = (priority: string) => {
  if (priority === 'critical') {
    return 'Critical';
  }
  if (priority === 'high') {
    return 'High';
  }
  if (priority === 'low') {
    return 'Low';
  }
  return 'Medium';
};

const getToneClasses = (tone: BlockerTone) =>
  tone === 'clear'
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

export function BlockersReport({
  workspace,
  selectedSprint
}: BlockersReportProps) {
  const sprint = selectedSprint;

  if (!sprint) {
    return (
      <SectionCard
        title="Blockers"
        description="Open blocked work and the follow-up needed to unblock delivery."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          Select an active or completed sprint to review blockers.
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
  const blockedTasks = sprintTasks.filter((task) => task.isBlocked || task.status === 'blocked');
  const blockedHours = Number(blockedTasks.reduce((sum, task) => sum + task.remainingEstimateHours, 0).toFixed(1));
  const affectedMemberIds = new Set(
    blockedTasks.map((task) => task.assigneeProjectMemberId).filter(Boolean)
  );
  const followUpsDue = blockedTasks.filter((task) => {
    if (!task.dueDate) {
      return false;
    }

    return new Date(task.dueDate) <= new Date();
  }).length;
  const criticalBlockers = blockedTasks.filter((task) => task.priority === 'critical' || task.priority === 'high').length;

  const tone: BlockerTone =
    blockedTasks.length === 0
      ? 'clear'
      : criticalBlockers > 0 || followUpsDue > 0
        ? 'critical'
        : 'warning';
  const toneClasses = getToneClasses(tone);
  const verdictTitle =
    tone === 'clear'
      ? 'No open blockers - delivery path is clear'
      : tone === 'warning'
        ? 'Open blockers need follow-up - clear owners and next steps'
        : 'Blockers need immediate attention - delivery is at risk';
  const verdictBody =
    tone === 'clear'
      ? `Nothing is blocked across ${sprint.name}. There is no impediment queue to chase right now.`
      : tone === 'warning'
        ? `${blockedTasks.length} blocked task${blockedTasks.length === 1 ? '' : 's'} are open across ${affectedMemberIds.size} member${affectedMemberIds.size === 1 ? '' : 's'}. Follow-up is needed, but the issues look containable.`
        : `${blockedTasks.length} blocked task${blockedTasks.length === 1 ? '' : 's'} are open, including ${criticalBlockers} high-severity item${criticalBlockers === 1 ? '' : 's'} and ${followUpsDue} due follow-up${followUpsDue === 1 ? '' : 's'}. These need direct intervention.`;

  return (
    <div className="space-y-6">
      <section className={`rounded-[28px] border px-6 py-5 ${toneClasses.panel}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <p className="text-lg font-semibold">{verdictTitle}</p>
            <p className="max-w-4xl text-sm leading-6">{verdictBody}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneClasses.badge}`}>
            {blockedTasks.length === 0 ? 'All clear' : `${blockedTasks.length} open`}
          </span>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open blockers"
          value={blockedTasks.length}
          hint={blockedTasks.length ? 'Active impediments in sprint scope' : 'None active'}
          tone={blockedTasks.length ? 'warning' : 'success'}
        />
        <StatCard
          label="Blocked hours"
          value={`${blockedHours}h`}
          hint={blockedHours ? 'Stalled work estimate' : 'No stalled work'}
          tone={blockedHours ? 'warning' : 'success'}
        />
        <StatCard
          label="Members affected"
          value={`${affectedMemberIds.size}/${workspace.members.length}`}
          hint={affectedMemberIds.size ? 'Members carrying blocked work' : 'All unblocked'}
          tone={affectedMemberIds.size ? 'warning' : 'success'}
        />
        <StatCard
          label="Follow-ups due"
          value={followUpsDue}
          hint={followUpsDue ? 'Due dates need attention' : 'Nothing to chase'}
          tone={followUpsDue ? 'warning' : 'success'}
        />
      </div>

      <SectionCard
        title="Open blocked work"
        description="Every blocked task in the selected sprint with owner, blocker note, and follow-up signal."
        actions={
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${blockedTasks.length ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
            {blockedTasks.length} item{blockedTasks.length === 1 ? '' : 's'}
          </span>
        }
      >
        {blockedTasks.length ? (
          <div className="space-y-4">
            {blockedTasks.map((task) => (
              <div key={task.id} className="rounded-2xl border border-slate-100 px-4 py-4">
                <div className="grid gap-4 md:grid-cols-[minmax(0,1.5fr)_10rem_8rem_8rem] md:items-start">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {task.taskKey} · {task.title}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {task.story?.storyKey ?? 'No story'} · {task.assignee?.displayName ?? 'Unassigned'}
                    </p>
                    <p className="mt-3 text-sm text-rose-700">
                      {task.blockerDescription ?? 'Blocked without a note yet.'}
                    </p>
                  </div>
                  <div className="text-sm">
                    <p className="text-[color:var(--text-muted)]">Blocked work</p>
                    <p className="font-semibold text-slate-900">{task.remainingEstimateHours}h</p>
                  </div>
                  <div className="text-sm">
                    <p className="text-[color:var(--text-muted)]">Severity</p>
                    <span
                      className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        task.priority === 'critical'
                          ? 'bg-rose-50 text-rose-700'
                          : task.priority === 'high'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {formatPriority(task.priority)}
                    </span>
                  </div>
                  <div className="text-sm">
                    <p className="text-[color:var(--text-muted)]">Follow-up</p>
                    <p className={task.dueDate && new Date(task.dueDate) <= new Date() ? 'font-semibold text-rose-700' : 'font-semibold text-slate-900'}>
                      {task.dueDate ? formatDisplayDate(task.dueDate) : 'No due date'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-5 py-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-emerald-300 text-emerald-700">
              <span className="text-3xl font-semibold">O</span>
            </div>
            <div>
              <p className="text-3xl font-semibold tracking-tight text-slate-900">No blocked work right now</p>
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                When a sprint task is flagged blocked, it will appear here with its owner, severity, and the next thing to chase.
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="How blockers will appear"
        description="The live layout this report uses when blocked tasks are present."
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            Live fields
          </span>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 px-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)] md:grid-cols-[minmax(0,1.4fr)_10rem_8rem_8rem]">
            <span>Blocked task</span>
            <span>Owner</span>
            <span>Severity</span>
            <span>Follow-up</span>
          </div>
          {blockedTasks.slice(0, 2).map((task) => (
            <div key={task.id} className="grid gap-3 rounded-2xl border border-slate-100 px-4 py-4 text-sm md:grid-cols-[minmax(0,1.4fr)_10rem_8rem_8rem]">
              <div>
                <p className="font-semibold text-slate-900">{task.title}</p>
                <p className="text-[color:var(--text-muted)]">{task.blockerDescription ?? 'Blocked without a note yet.'}</p>
              </div>
              <p className="text-slate-900">{task.assignee?.displayName ?? 'Unassigned'}</p>
              <p className="text-slate-900">{formatPriority(task.priority)}</p>
              <p className="text-slate-900">{task.dueDate ? formatDisplayDate(task.dueDate) : 'No due date'}</p>
            </div>
          ))}
          {!blockedTasks.length ? (
            <p className="text-sm text-[color:var(--text-muted)]">
              This section will populate from real blocked sprint tasks as soon as any blocker is recorded.
            </p>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Implementation scaffold"
        description="This report is wired to live blocked sprint tasks and their follow-up fields."
        actions={
          <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
            Next slice
          </span>
        }
      >
        <div className="rounded-2xl border border-sky-100 bg-sky-50 px-4 py-4 text-sm leading-6 text-sky-900">
          The blockers report now uses the selected sprint's blocked tasks, owner assignment, blocker description,
          remaining hours, priority, and due date dynamically. The next slice can add richer blocker aging once a
          blocked-since timestamp is available in the task payload.
        </div>
      </SectionCard>
    </div>
  );
}
