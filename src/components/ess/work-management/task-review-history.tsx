'use client';

import { formatDateTimeValue, labelize } from './work-management.utils';

type Review = {
  id: string;
  cycleNumber: number;
  status: string;
  submissionNote: string | null;
  decisionNote: string | null;
  submittedAt: string;
  reviewer: { employeeId: string | null; displayName: string };
  submittedBy: { displayName: string };
  comments: Array<{ id: string; body: string; createdAt: string; author: { displayName: string } }>;
};

type TaskReviewHistoryProps = {
  reviews: Review[];
  currentEmployeeId: string;
  reviewComment: string;
  pending: boolean;
  dateDisplaySettings?: Parameters<typeof formatDateTimeValue>[1];
  renderFormattedContent: (text: string | null) => React.ReactNode;
  onReviewCommentChange: (value: string) => void;
  onPostComment: (reviewId: string) => void;
  onDecide: (reviewId: string, action: 'approve' | 'request-changes', note: string) => void;
};

export function TaskReviewHistory({
  reviews,
  currentEmployeeId,
  reviewComment,
  pending,
  dateDisplaySettings,
  renderFormattedContent,
  onReviewCommentChange,
  onPostComment,
  onDecide
}: TaskReviewHistoryProps) {
  if (reviews.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Review History</h3>
      <div className="space-y-3">
        {reviews.map((review) => {
          const isOpen = review.status === 'open';
          const isReviewer = review.reviewer.employeeId === currentEmployeeId;
          return (
            <div key={review.id} className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
              <div className="flex justify-between items-start gap-3">
                <div>
                  <span className="text-xs font-semibold text-slate-500">Review Cycle {review.cycleNumber}</span>
                  <div className="text-sm font-bold text-slate-800 capitalize mt-0.5">{labelize(review.status)}</div>
                  <div className="text-xs text-slate-500 mt-1">Reviewer: <span className="font-semibold text-slate-700">{review.reviewer.displayName}</span> | Submitted by: <span className="font-semibold text-slate-700">{review.submittedBy.displayName}</span></div>
                </div>
                <span className="text-[10px] text-slate-400">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</span>
              </div>
              {review.submissionNote ? <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100"><span className="font-semibold text-slate-700 block mb-1">Submission Note from {review.submittedBy.displayName}:</span>{renderFormattedContent(review.submissionNote)}</div> : null}
              {review.comments.length > 0 ? <div className="space-y-3 mt-2">{review.comments.map((comment) => <div key={comment.id} className="pl-3 border-l-2 border-slate-200 text-sm"><div className="flex items-baseline gap-2"><span className="font-bold text-slate-800">{comment.author.displayName}</span><span className="text-xs text-slate-400">{formatDateTimeValue(comment.createdAt, dateDisplaySettings)}</span></div><div className="text-slate-600 mt-1">{renderFormattedContent(comment.body)}</div></div>)}</div> : null}
              {review.decisionNote ? <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100"><span className="font-semibold text-slate-700 block mb-1">{review.status === 'approved' ? `Approved by ${review.reviewer.displayName}:` : review.status === 'changes_requested' ? `Changes Requested by ${review.reviewer.displayName}:` : `Decision Note from ${review.reviewer.displayName}:`}</span>{renderFormattedContent(review.decisionNote)}</div> : null}
              {isOpen ? <div className="space-y-2 mt-3 pt-3 border-t border-slate-100"><textarea className="input-field min-h-16 py-2 text-xs" value={reviewComment} onChange={(event) => onReviewCommentChange(event.target.value)} placeholder="Add a decision note (required when requesting changes)..." /><div className="flex gap-2 justify-end"><button type="button" disabled={pending || !reviewComment.trim()} onClick={() => onPostComment(review.id)} className="btn-secondary !py-1.5 !px-3 !text-xs">Comment</button>{isReviewer ? <><button type="button" disabled={pending} onClick={() => onDecide(review.id, 'request-changes', reviewComment)} className="btn-secondary !py-1.5 !px-3 !text-xs text-amber-700 border-amber-200 hover:bg-amber-50">Request Changes</button><button type="button" disabled={pending || !reviewComment.trim()} onClick={() => onDecide(review.id, 'approve', reviewComment)} className="btn-primary !py-1.5 !px-4 !text-xs">Approve</button></> : null}</div></div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
