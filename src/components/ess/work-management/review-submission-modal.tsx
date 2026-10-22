'use client';

import { FormLabel } from '@/components/ui/workspace-primitives';
import { WorkManagementModal } from '@/components/ess/work-management/work-management-modal';

type Reviewer = { id: string; displayName: string };

type ReviewSubmissionModalProps = {
  reviewers: Reviewer[];
  reviewerId: string;
  note: string;
  pending: boolean;
  onReviewerChange: (value: string) => void;
  onNoteChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
};

export function ReviewSubmissionModal({
  reviewers,
  reviewerId,
  note,
  pending,
  onReviewerChange,
  onNoteChange,
  onSubmit,
  onClose,
}: ReviewSubmissionModalProps) {
  return (
    <WorkManagementModal
      title="Submit for Approval"
      description="Choose a reviewer and write an optional handover note to submit your work."
      onClose={onClose}
    >
      <div className="space-y-4">
        <label className="space-y-2 text-sm font-medium">
          <FormLabel required>Choose Reviewer</FormLabel>
          <select className="input-field" value={reviewerId} onChange={(event) => onReviewerChange(event.target.value)}>
            <option value="">Choose reviewer</option>
            {reviewers.map((employee) => <option key={employee.id} value={employee.id}>{employee.displayName}</option>)}
          </select>
        </label>
        <label className="space-y-2 text-sm font-medium">
          <FormLabel>Handover Notes</FormLabel>
          <textarea className="input-field min-h-28" value={note} onChange={(event) => onNoteChange(event.target.value)} placeholder="Optional handover notes describing your work..." />
        </label>
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={pending}>Cancel</button>
          <button type="button" className="btn-primary" onClick={onSubmit} disabled={pending || !reviewerId}>{pending ? 'Submitting...' : 'Send Request'}</button>
        </div>
      </div>
    </WorkManagementModal>
  );
}
