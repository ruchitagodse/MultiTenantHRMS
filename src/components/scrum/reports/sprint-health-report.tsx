'use client';

import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import type { ScrumReportWorkspaceData } from './report-types';

type SprintHealthReportProps = ScrumReportWorkspaceData;

export function SprintHealthReport({
  workspace,
  burndownReport
}: SprintHealthReportProps) {
  const activeSprint = workspace.activeSprint;

  if (!activeSprint) {
    return (
      <SectionCard
        title="Sprint Health"
        description="Current sprint commitment, progress, and blockers."
      >
        <p className="text-sm text-[color:var(--text-muted)]">
          No active sprint is running for this project yet.
        </p>
      </SectionCard>
    );
  }

  const activeSprintStories = workspace.stories.filter((story) => story.sprintId === activeSprint.id);
  const activeSprintStoryKeys = new Set(activeSprintStories.map((story) => story.storyKey));
  const activeSprintTasks = workspace.tasks.filter((task) => {
    const storyKey = task.story?.storyKey ?? '';
    return Boolean(storyKey && activeSprintStoryKeys.has(storyKey));
  });
  const blockedTasks = activeSprintTasks.filter((task) => task.isBlocked || task.status === 'blocked');
  const remainingHours = activeSprintTasks.reduce((total, task) => total + task.remainingEstimateHours, 0);
  const completionPercent =
    activeSprint.committedPoints > 0
      ? Number(((activeSprint.completedPoints / activeSprint.committedPoints) * 100).toFixed(1))
      : 0;
  const remainingPoints = burndownReport
    ? burndownReport.burndown.committedPoints - burndownReport.burndown.completedPoints
    : Math.max(0, activeSprint.committedPoints - activeSprint.completedPoints);
  const memberLoad = workspace.members.map((member) => {
    const memberTasks = activeSprintTasks.filter((task) => task.assigneeProjectMemberId === member.id);
    const memberRemainingHours = memberTasks.reduce((total, task) => total + task.remainingEstimateHours, 0);
    const memberBlockedTasks = memberTasks.filter((task) => task.isBlocked || task.status === 'blocked').length;

    return {
      id: member.id,
      displayName: member.employee.displayName,
      remainingHours: memberRemainingHours,
      blockedTasks: memberBlockedTasks,
      taskCount: memberTasks.length
    };
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Committed" value={activeSprint.committedPoints} hint="Story points committed to the active sprint" tone="brand" />
        <StatCard label="Completed" value={activeSprint.completedPoints} hint="Story points finished in the active sprint" tone="success" />
        <StatCard label="Remaining" value={remainingPoints} hint="Story points still left in the active sprint" tone="neutral" />
        <StatCard label="Blocked" value={blockedTasks.length} hint="Blocked tasks inside the active sprint" tone="warning" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <SectionCard title="Sprint summary" description="Goal, duration, and completion snapshot for the active sprint.">
          <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
            <p className="text-base font-semibold text-slate-900">{activeSprint.name}</p>
            <p>{activeSprint.goal || 'No sprint goal recorded yet.'}</p>
            <p>
              {formatDisplayDate(activeSprint.startDate)} to {formatDisplayDate(activeSprint.endDate)}
            </p>
            <p>{activeSprintStories.length} stories / {activeSprintTasks.length} tasks in sprint scope</p>
            <p>{completionPercent}% of committed points completed</p>
            <p>{Math.round(activeSprint.capacityHours)} capacity hours / {remainingHours}h remaining task effort</p>
          </div>
        </SectionCard>

        <SectionCard title="Burndown pulse" description="Latest remaining scope signal from the sprint burndown.">
          {burndownReport?.burndown.points.length ? (
            <div className="space-y-3">
              {burndownReport.burndown.points.slice(-5).map((point) => (
                <div key={point.date} className="grid grid-cols-[8rem_1fr_1fr] gap-3 text-sm">
                  <span className="text-[color:var(--text-muted)]">{point.date}</span>
                  <div className="rounded-full bg-slate-100 px-3 py-2">Ideal: {point.idealRemaining}</div>
                  <div className="rounded-full bg-[color:var(--brand-soft)] px-3 py-2 text-[color:var(--brand-deep)]">
                    Actual: {point.actualRemaining}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[color:var(--text-muted)]">
              Burndown data is not available for the active sprint yet.
            </p>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Member load" description="How active sprint work is distributed across the current project team.">
        <div className="grid gap-3 md:grid-cols-2">
          {memberLoad.map((member) => (
            <div key={member.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold text-slate-900">{member.displayName}</p>
                <p className="text-[color:var(--text-muted)]">{member.remainingHours}h left</p>
              </div>
              <p className="mt-2 text-[color:var(--text-muted)]">
                {member.taskCount} active sprint tasks / {member.blockedTasks} blocked
              </p>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
