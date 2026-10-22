'use client';

import { formatDate, formatDateTimeValue, formatEstimatedMinutes, labelize } from './work-management.utils';

type Activity = {
  id: string;
  eventType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: { displayName: string };
};

type TaskActivityHistoryProps = {
  activity: Activity[];
  taskTitle: string;
  dateDisplaySettings?: Parameters<typeof formatDateTimeValue>[1];
};

export function TaskActivityHistory({ activity, taskTitle, dateDisplaySettings }: TaskActivityHistoryProps) {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Recent Activity</h3>
      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
        {activity.length === 0 ? <p className="text-xs text-slate-400 italic">No activity registered.</p> : activity.map((entry) => {
          const label = labelize(entry.eventType.replace('work_', ''));
          const createdAtLabel = formatDateTimeValue(entry.createdAt, dateDisplaySettings);
          const actorName = entry.actor.displayName;
          const fromStatus = typeof entry.metadata.fromStatus === 'string' ? entry.metadata.fromStatus : null;
          const toStatus = typeof entry.metadata.toStatus === 'string' ? entry.metadata.toStatus : null;
          const statusReason = typeof entry.metadata.reason === 'string' ? entry.metadata.reason : null;
          const previousDueDate = typeof entry.metadata.previousDueDate === 'string' ? entry.metadata.previousDueDate : null;
          const newDueDate = typeof entry.metadata.newDueDate === 'string' ? entry.metadata.newDueDate : null;
          const dueDateChanged = previousDueDate !== newDueDate && (previousDueDate !== null || newDueDate !== null);
          const estimateChanged = entry.metadata.estimatedMinutesChanged === true;
          const previousEstimate = typeof entry.metadata.previousEstimatedMinutes === 'number' ? entry.metadata.previousEstimatedMinutes : null;
          const newEstimate = typeof entry.metadata.newEstimatedMinutes === 'number' ? entry.metadata.newEstimatedMinutes : null;
          const previousTaskType = typeof entry.metadata.previousTaskType === 'string' ? entry.metadata.previousTaskType : null;
          const newTaskType = typeof entry.metadata.newTaskType === 'string' ? entry.metadata.newTaskType : null;
          const taskTypeChanged = entry.metadata.taskTypeChanged === true && previousTaskType && newTaskType;
          const detailText = entry.eventType === 'work_task_review_approved'
            ? `${actorName} Approved Review on ${createdAtLabel} on ${taskTitle}`
            : entry.eventType === 'work_task_review_submitted'
              ? `${actorName} Submitted Review on ${createdAtLabel} on ${taskTitle}`
              : entry.eventType === 'work_task_status_updated'
                ? fromStatus && toStatus ? `${actorName} Changed Status from ${labelize(fromStatus)} to ${labelize(toStatus)} on ${createdAtLabel} on ${taskTitle}` : `${actorName} Updated Status on ${createdAtLabel} on ${taskTitle}`
                : taskTypeChanged
                  ? `${actorName} Changed Task Type from ${labelize(previousTaskType)} and Added to ${labelize(newTaskType)} on ${createdAtLabel} on ${taskTitle}`
                  : entry.eventType === 'work_task_created' ? `${actorName} Created Task on ${createdAtLabel} on ${taskTitle}` : `${actorName} ${label} on ${createdAtLabel} on ${taskTitle}`;
          const displayParts = detailText.split(/(Approved Review|Submitted Review|Changed Status|Updated Status|Changed Task Type|Added to|Created Task|\b\w+\b)/);
          return (
            <div key={entry.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-sm">
              <p className="text-[11px] leading-6 text-slate-700">{displayParts.map((part, index) => <span key={`${entry.id}-${index}`} className={part === actorName ? 'italic text-slate-700' : ['Approved Review', 'Submitted Review', 'Changed Status', 'Updated Status', 'Changed Task Type', 'Added to', 'Created Task'].includes(part) ? 'font-semibold text-slate-900' : undefined}>{part}</span>)}</p>
              {statusReason ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600"><span className="font-semibold text-slate-700">Reason:</span> {statusReason}</p> : null}
              {dueDateChanged ? <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[10px] text-amber-800"><span className="font-semibold">End date:</span> {previousDueDate ? formatDate(previousDueDate) : 'No end date'} -&gt; {newDueDate ? formatDate(newDueDate) : 'No end date'}</p> : null}
              {estimateChanged ? <p className="mt-2 rounded-lg bg-blue-50 p-2 text-[10px] text-blue-800"><span className="font-semibold">Estimated time:</span> {formatEstimatedMinutes(previousEstimate)} -&gt; {formatEstimatedMinutes(newEstimate)}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
