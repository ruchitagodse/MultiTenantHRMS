'use client';

import { formatMinutes } from './work-management.utils';

type TimeLog = {
  id: string;
  logDate: string;
  minutesSpent: number;
  notes: string | null;
  employee: { id: string; displayName: string; email: string };
  createdAt: string;
  updatedAt: string;
  permissions: { canEdit: boolean; canDelete: boolean };
};

type TaskTimeLogHistoryProps = {
  timeLogs: TimeLog[];
  canLogTime: boolean;
  pending: boolean;
  formatDate: (value: string | null) => string;
  renderFormattedContent: (text: string | null, fallback?: string, textClassName?: string) => React.ReactNode;
  onAdd: () => void;
  onView: (entry: TimeLog) => void;
  onEdit: (entry: TimeLog) => void;
  onDelete: (entry: TimeLog) => void;
};

export function TaskTimeLogHistory({
  timeLogs,
  canLogTime,
  pending,
  formatDate,
  renderFormattedContent,
  onAdd,
  onView,
  onEdit,
  onDelete
}: TaskTimeLogHistoryProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3"><h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Time Logs</h3><span className="text-xs font-semibold text-slate-600">Total: {formatMinutes(timeLogs.reduce((total, entry) => total + entry.minutesSpent, 0))}</span></div>
        {canLogTime ? <button type="button" onClick={onAdd} className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline uppercase tracking-wide">+ Add Time Log</button> : null}
      </div>
      <div className="space-y-2">
        {timeLogs.length === 0 ? <p className="text-xs text-slate-400 italic">No logged hours yet.</p> : timeLogs.map((entry) => (
          <div key={entry.id} className="max-h-36 overflow-hidden p-3 rounded-xl border border-slate-150 bg-slate-50/50 flex justify-between items-start gap-2">
            <div className="min-w-0">
              <span className="text-xs font-semibold text-slate-800">{formatMinutes(entry.minutesSpent)}</span>
              <p className="text-[10px] font-semibold text-slate-700 mt-0.5">{entry.employee.displayName}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Logged on {formatDate(entry.logDate)}</p>
              <div className="mt-0.5 max-h-14 overflow-hidden pr-1 text-[10px] text-slate-500 break-words">{renderFormattedContent(entry.notes, 'No description', 'text-[10px]')}</div>
            </div>
            <button type="button" disabled={pending} onClick={() => onView(entry)} className="text-[10px] text-slate-600 hover:text-slate-900 font-semibold p-1">View</button>
            {entry.permissions.canEdit || entry.permissions.canDelete ? <div className="flex items-center gap-2">
              {entry.permissions.canEdit ? <button type="button" disabled={pending} onClick={() => onEdit(entry)} className="text-[10px] text-blue-600 hover:text-blue-800 font-semibold p-1">Edit</button> : null}
              {entry.permissions.canDelete ? <button type="button" disabled={pending} onClick={() => onDelete(entry)} className="text-[10px] text-red-500 hover:text-red-700 font-semibold p-1">Delete</button> : null}
            </div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
