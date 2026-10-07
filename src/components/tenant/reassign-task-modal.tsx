'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { FormLabel } from '@/components/ui/workspace-primitives';
import type { TaskSummary } from '@/modules/work-management/work-management.types';

type Employee = { id: string; displayName: string };
type Feedback = { tone: 'success' | 'error'; message: string } | null;

type ReassignTaskModalProps = {
  task: Pick<TaskSummary, 'workspaceProjectId'>;
  employees: Employee[];
  employeeId: string;
  onEmployeeIdChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  reason: string;
  onReasonChange: (value: string) => void;
  holdLogDate: string;
  onHoldLogDateChange: (value: string) => void;
  holdMinutes: string;
  onHoldMinutesChange: (value: string) => void;
  holdNotes: string;
  onHoldNotesChange: (value: string) => void;
  feedback: Feedback;
  pending: boolean;
  onClose: () => void;
  onSubmit: () => void;
};

export function ReassignTaskModal({
  task,
  employees,
  employeeId,
  onEmployeeIdChange,
  status,
  onStatusChange,
  reason,
  onReasonChange,
  holdLogDate,
  onHoldLogDateChange,
  holdMinutes,
  onHoldMinutesChange,
  holdNotes,
  onHoldNotesChange,
  feedback,
  pending,
  onClose,
  onSubmit
}: ReassignTaskModalProps) {
  const invalidHold = status === 'on_hold' && (!reason.trim() || !holdLogDate || Number(holdMinutes) < 1);
  return (
    <>
      <button type="button" className="app-drawer-backdrop" aria-label="Close Reassign task" onClick={pending ? undefined : onClose} />
      <aside className="app-drawer-panel xl:max-w-4xl" role="dialog" aria-modal="true" aria-label="Reassign task">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="space-y-2"><p className="section-label">{task.workspaceProjectId ? 'Reassign this task to an active member of its project.' : 'Reassign this task to any active employee.'}</p><h3 className="text-2xl font-semibold tracking-tight text-slate-900">Reassign task</h3></div><button type="button" className="btn-secondary !px-4 !py-2" onClick={onClose} disabled={pending}>Close</button></div>
        <div className="relative mt-6"><div className="space-y-4">
          {feedback ? <p className={feedback.tone === 'success' ? 'feedback-success' : 'feedback-error'} role="alert">{feedback.message}</p> : null}
          <label className="space-y-2 text-sm font-medium"><FormLabel required>New assignee</FormLabel><select className="input-field" value={employeeId} onChange={(event) => { onEmployeeIdChange(event.target.value); }}><option value="">Choose assignee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.displayName}</option>)}</select></label>
          <label className="space-y-2 text-sm font-medium"><FormLabel required>Status</FormLabel><select className="input-field" value={status} onChange={(event) => { onStatusChange(event.target.value); }}><option value="pending">To-Do</option><option value="in_progress">In Progress</option><option value="on_hold">On Hold</option><option value="completed">Completed</option></select></label>
          {status === 'on_hold' ? <>
            <label className="space-y-2 text-sm font-medium"><FormLabel required>Pause reason</FormLabel><textarea className="input-field min-h-24" value={reason} onChange={(event) => { onReasonChange(event.target.value); }} required /></label>
            <label className="space-y-2 text-sm font-medium"><FormLabel required>Work date</FormLabel><FormattedDateInput className="input-field" value={holdLogDate} onChange={(event) => { onHoldLogDateChange(event.target.value); }} /></label>
            <label className="space-y-2 text-sm font-medium"><FormLabel required>Time spent (minutes)</FormLabel><input type="number" min="1" max="1440" className="input-field" value={holdMinutes} onChange={(event) => { onHoldMinutesChange(event.target.value); }} /></label>
            <label className="space-y-2 text-sm font-medium"><FormLabel>Work log notes</FormLabel><textarea className="input-field min-h-20" value={holdNotes} onChange={(event) => { onHoldNotesChange(event.target.value); }} maxLength={2000} /></label>
          </> : null}
          <div className="flex justify-end"><button type="button" className="btn-primary" onClick={onSubmit} disabled={pending || invalidHold}>{pending ? 'Saving...' : 'Reassign Task'}</button></div>
        </div></div>
      </aside>
    </>
  );
}
