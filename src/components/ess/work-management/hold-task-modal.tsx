'use client';

import { FormLabel } from '@/components/ui/workspace-primitives';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { WorkManagementModal } from '@/components/ess/work-management/work-management-modal';

type HoldTaskModalProps = { open: boolean; pending: boolean; logDate: string; minutes: string; reason: string; notes: string; onLogDateChange: (value: string) => void; onMinutesChange: (value: string) => void; onReasonChange: (value: string) => void; onNotesChange: (value: string) => void; onSubmit: () => void; onClose: () => void };

export function HoldTaskModal({ open, pending, logDate, minutes, reason, notes, onLogDateChange, onMinutesChange, onReasonChange, onNotesChange, onSubmit, onClose }: HoldTaskModalProps) {
  if (!open) return null;
  return <WorkManagementModal title="Pause task" description="Provide a reason for placing this task on hold." variant="popup" showHeaderClose={false} onClose={onClose}>
    <div className="space-y-4">
      <label className="space-y-2 text-sm font-medium"><FormLabel required>Work date</FormLabel><FormattedDateInput className="input-field" value={logDate} onChange={(event) => onLogDateChange(event.target.value)} /></label>
      <label className="space-y-2 text-sm font-medium"><FormLabel required>Time spent (minutes)</FormLabel><input type="number" min="1" max="1440" className="input-field" value={minutes} onChange={(event) => onMinutesChange(event.target.value)} /></label>
      <label className="space-y-2 text-sm font-medium"><FormLabel required>Reason for pausing</FormLabel><textarea className="input-field min-h-24" value={reason} onChange={(event) => onReasonChange(event.target.value)} placeholder="Explain why this task is being paused..." maxLength={2000} autoFocus /><p className="text-right text-xs text-slate-500">{2000 - reason.length} characters remaining</p></label>
      <label className="space-y-2 text-sm font-medium"><FormLabel>Work log notes</FormLabel><textarea className="input-field min-h-20" value={notes} onChange={(event) => onNotesChange(event.target.value)} placeholder="Add notes about the work completed before pausing..." maxLength={2000} /><p className="text-right text-xs text-slate-500">{2000 - notes.length} characters remaining</p></label>
      <div className="flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancel</button><button type="button" className="btn-primary" onClick={onSubmit} disabled={pending || !logDate || !minutes || Number(minutes) < 1 || !reason.trim()}>{pending ? 'Pausing...' : 'Pause Task'}</button></div>
    </div>
  </WorkManagementModal>;
}
