'use client';

import { formatDateTimeValue, labelize, priorityTone } from './work-management.utils';

type ReviewRow = {
  id: string;
  taskId: string;
  title: string;
  priority: string;
  categoryName: string;
  submittedAt: string;
  status: string;
  taskStatus: string;
  submittedByName: string;
  reviewerName: string;
};

type ReviewsViewProps = {
  receivedReviews: ReviewRow[];
  sentReviews: ReviewRow[];
  reviewScope: 'received' | 'sent';
  dateDisplaySettings?: Parameters<typeof formatDateTimeValue>[1];
  onReviewScopeChange: (scope: 'received' | 'sent') => void;
  onOpenTask: (taskId: string) => void;
  statusTone: (status: string) => string;
};

const reviewStatusTone = (status: string) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'changes_requested'
      ? 'status-pill-warning'
      : 'status-pill-brand';

function ReviewTable({
  reviews,
  reviewerColumn,
  dateDisplaySettings,
  statusTone,
  onOpenTask
}: {
  reviews: ReviewRow[];
  reviewerColumn: 'submittedByName' | 'reviewerName';
  dateDisplaySettings?: Parameters<typeof formatDateTimeValue>[1];
  statusTone: (status: string) => string;
  onOpenTask: (taskId: string) => void;
}) {
  return (
    <div className="table-shell">
      <table className="w-full min-w-[1050px] text-left text-sm">
        <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
          <tr>
            <th className="px-5 py-3">Task</th>
            <th className="px-5 py-3">{reviewerColumn === 'submittedByName' ? 'Submitted by' : 'Reviewer'}</th>
            <th className="px-5 py-3">Sent for review</th>
            <th className="px-5 py-3">Review status</th>
            <th className="px-5 py-3">Task status</th>
            <th className="px-5 py-3">Priority</th>
            <th className="px-5 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {reviews.map((review) => (
            <tr key={review.id} className="border-t border-[color:var(--border)]">
              <td className="px-5 py-4">
                <p className="font-semibold text-slate-900">{review.title}</p>
                <p className="mt-1 text-xs text-slate-500">{review.categoryName}</p>
              </td>
              <td className="px-5 py-4">{review[reviewerColumn]}</td>
              <td className="px-5 py-4">{formatDateTimeValue(review.submittedAt, dateDisplaySettings)}</td>
              <td className="px-5 py-4">
                <span className={reviewStatusTone(review.status)}>{labelize(review.status)}</span>
              </td>
              <td className="px-5 py-4">
                <span className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusTone(review.taskStatus).replace('hover:', 'no-hover:')}`}>
                  {labelize(review.taskStatus)}
                </span>
              </td>
              <td className="px-5 py-4"><span className={priorityTone(review.priority)}>{labelize(review.priority)}</span></td>
              <td className="px-5 py-4 text-right">
                <button type="button" className="btn-primary" onClick={() => onOpenTask(review.taskId)}>
                  {review.status === 'open' && reviewerColumn === 'submittedByName' ? 'Review' : 'View'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReviewsView({
  receivedReviews,
  sentReviews,
  reviewScope,
  dateDisplaySettings,
  onReviewScopeChange,
  onOpenTask,
  statusTone
}: ReviewsViewProps) {
  if (receivedReviews.length === 0 && sentReviews.length === 0) {
    return <p className="py-16 text-center text-sm text-slate-500">No reviews found.</p>;
  }

  const isReceived = reviewScope === 'received';
  const reviews = isReceived ? receivedReviews : sentReviews;

  return (
    <div className="space-y-8">
      <div className="flex gap-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Review direction">
        <button type="button" role="tab" aria-selected={isReceived} className={isReceived ? 'btn-primary !rounded-lg !px-4 !py-2' : 'btn-secondary !rounded-lg !px-4 !py-2'} onClick={() => onReviewScopeChange('received')}>
          Review received ({receivedReviews.length})
        </button>
        <button type="button" role="tab" aria-selected={!isReceived} className={!isReceived ? 'btn-primary !rounded-lg !px-4 !py-2' : 'btn-secondary !rounded-lg !px-4 !py-2'} onClick={() => onReviewScopeChange('sent')}>
          Sent for review ({sentReviews.length})
        </button>
      </div>
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">{isReceived ? 'Received for review' : 'Sent for review'}</h3>
            <p className="text-xs text-slate-500">{isReceived ? 'Tasks waiting for your review or previously reviewed by you.' : 'Tasks you submitted, with the selected reviewer and submission time.'}</p>
          </div>
          <span className={isReceived ? 'status-pill-brand' : 'status-pill-neutral'}>{reviews.length}</span>
        </div>
        {reviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500">No {isReceived ? 'received' : 'sent'} reviews match this search.</p>
        ) : (
          <ReviewTable
            reviews={reviews}
            reviewerColumn={isReceived ? 'submittedByName' : 'reviewerName'}
            dateDisplaySettings={dateDisplaySettings}
            statusTone={statusTone}
            onOpenTask={onOpenTask}
          />
        )}
      </section>
    </div>
  );
}
