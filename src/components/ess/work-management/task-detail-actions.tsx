'use client';

type TaskDetailActionsProps = {
  canReassign: boolean;
  canArchive: boolean;
  pending: boolean;
  onReassign: () => void;
  onArchive: () => void;
};

export function TaskDetailActions({
  canReassign,
  canArchive,
  pending,
  onReassign,
  onArchive,
}: TaskDetailActionsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-slate-150">
      <div className="flex gap-2">
        {canReassign ? (
          <button
            type="button"
            onClick={onReassign}
            className="btn-secondary !py-2 !px-4 text-xs font-medium"
          >
            Reassign
          </button>
        ) : null}
      </div>
      {canArchive ? (
        <button
          type="button"
          disabled={pending}
          onClick={onArchive}
          className="btn-secondary !py-2 !px-4 text-xs font-medium text-red-600 border-red-200 hover:bg-red-50"
        >
          Archive Task
        </button>
      ) : null}
    </div>
  );
}
