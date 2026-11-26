'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  requestReportJson,
  type AttendanceReportAdjustTarget,
  type AttendanceReportHistoryTarget
} from './attendance-report-api';
import {
  describeAdjustmentEffect,
  describeAmountChange,
  describeAttendanceCode,
  describeChangeSource,
  describeResultChange,
  formatReportDateTime,
  formatReportLongDate
} from './attendance-report-wording';

type HistoryEntry = {
  id: string;
  changedAt: string;
  changeSource: string;
  changedBy: string | null;
  adjustmentId: string | null;
  periodStatusAtChange: string;
  oldCode: string | null;
  newCode: string;
  oldPayable: number | null;
  newPayable: number;
  oldLop: number | null;
  newLop: number;
  note: string | null;
};

type HistoryResponse = {
  employeeId: string;
  date: string;
  day: {
    calculatedCode: string;
    finalCode: string;
    isAdjusted: boolean;
    availableAdjustments: Array<{ type: string; label: string }>;
  } | null;
  history: HistoryEntry[];
  adjustments: Array<{
    id: string;
    adjustmentType: string;
    label: string;
    originalCode: string;
    newCode: string;
    reason: string;
    createdAt: string;
    createdBy: string | null;
    revokedAt: string | null;
    revokedBy: string | null;
    revokeReason: string | null;
    active: boolean;
  }>;
};

/** One recorded change to the day: what it was, what it became, and who or what caused it. */
function HistoryEntryCard({ entry }: { entry: HistoryEntry }) {
  return (
    <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4 text-sm">
      <p className="font-semibold text-slate-900">{describeResultChange(entry.oldCode, entry.newCode)}</p>
      {entry.oldPayable === null || entry.oldPayable !== entry.newPayable || entry.oldLop !== entry.newLop ? (
        <p className="mt-1 text-xs text-slate-700">
          {describeAmountChange('Paid days', entry.oldPayable, entry.newPayable)}.{' '}
          {describeAmountChange('Loss of pay days', entry.oldLop, entry.newLop)}.
        </p>
      ) : (
        <p className="mt-1 text-xs text-slate-700">Paid days and loss of pay days are unchanged.</p>
      )}
      <p className="mt-1 text-xs text-[color:var(--text-muted)]">
        {describeChangeSource(entry.changeSource)}
        {entry.changedBy ? `, by ${entry.changedBy}` : ''}, on {formatReportDateTime(entry.changedAt)}.
        {entry.periodStatusAtChange === 'finalized' ? ' This was after the month was finalized.' : ''}
      </p>
      {entry.note ? <p className="mt-1 text-xs text-slate-700">{entry.note}</p> : null}
    </div>
  );
}

type AttendanceReportHistoryDrawerProps = {
  target: AttendanceReportHistoryTarget | null;
  canAdjust: boolean;
  onClose: () => void;
  onAdjust: (target: Omit<AttendanceReportAdjustTarget, 'times'>) => void;
  onChanged: (message: string) => void;
};

export function AttendanceReportHistoryDrawer({
  target,
  canAdjust,
  onClose,
  onAdjust,
  onChanged
}: AttendanceReportHistoryDrawerProps) {
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!target) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ employeeId: target.employeeId, date: target.dateKey });
      setData(await requestReportJson<HistoryResponse>(`/api/tenant/attendance/report/history?${params.toString()}`));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the history');
    } finally {
      setLoading(false);
    }
  }, [target]);

  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  if (!target) {
    return null;
  }

  const revoke = async (adjustmentId: string) => {
    setRevoking(adjustmentId);
    setError(null);

    try {
      await requestReportJson('/api/tenant/attendance/report/adjustments', {
        method: 'DELETE',
        body: JSON.stringify({ adjustmentId })
      });
      onChanged(`${target.employeeName}: adjustment on ${target.dateKey} removed.`);
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : 'Unable to remove the adjustment');
    } finally {
      setRevoking(null);
    }
  };

  // Each adjustment is shown with the changes it caused, oldest first, so it reads in the order things
  // happened (adjusted, then removed). Changes that belong to no adjustment on this day (a sync, a corrected
  // attendance, or another day's adjustment moving the late-mark penalty) are listed separately.
  const allEntries = data?.history ?? [];
  const adjustmentIds = new Set((data?.adjustments ?? []).map((adjustment) => adjustment.id));
  const entriesFor = (adjustmentId: string) =>
    allEntries.filter((entry) => entry.adjustmentId === adjustmentId).reverse();
  const otherEntries = allEntries.filter(
    (entry) => entry.adjustmentId === null || !adjustmentIds.has(entry.adjustmentId)
  );

  return (
    <>
      <button type="button" aria-label="Close change history" className="app-drawer-backdrop" onClick={onClose} />
      <aside className="app-drawer-panel">
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] p-5">
          <div>
            <p className="section-label">Change history</p>
            <h2 className="mt-2 text-xl font-semibold text-slate-900">{target.employeeName}</h2>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">{formatReportLongDate(target.dateKey)}</p>
          </div>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {loading && !data ? <p className="text-sm text-[color:var(--text-muted)]">Loading...</p> : null}
          {error ? <p className="text-sm font-medium text-rose-700">{error}</p> : null}

          {data?.day ? (
            <div className="rounded-2xl border border-[color:var(--border)] bg-white p-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-[color:var(--text-muted)]">Calculated by the system</p>
                  <p className="mt-1 font-semibold text-slate-900">{describeAttendanceCode(data.day.calculatedCode)}</p>
                </div>
                <div>
                  <p className="text-xs text-[color:var(--text-muted)]">Shown in the report</p>
                  <p className="mt-1 font-semibold text-slate-900">{describeAttendanceCode(data.day.finalCode)}</p>
                </div>
              </div>
              {canAdjust && data.day.availableAdjustments.length > 0 ? (
                <button
                  type="button"
                  className="btn-secondary mt-3"
                  onClick={() => {
                    onAdjust({
                      employeeId: target.employeeId,
                      employeeName: target.employeeName,
                      dateKey: target.dateKey,
                      currentCode: data.day?.finalCode ?? '',
                      calculatedCode: data.day?.calculatedCode ?? '',
                      options: data.day?.availableAdjustments ?? []
                    });
                  }}
                >
                  Adjust this day
                </button>
              ) : null}
            </div>
          ) : null}

          <section>
            <h3 className="text-sm font-semibold text-slate-900">Adjustments</h3>
            {data && data.adjustments.length === 0 ? (
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">No adjustments on this day.</p>
            ) : null}
            <div className="mt-2 space-y-3">
              {data?.adjustments.map((adjustment) => (
                <div
                  key={adjustment.id}
                  className={`rounded-2xl border p-4 text-sm ${
                    adjustment.active ? 'border-amber-200 bg-amber-50' : 'border-[color:var(--border)] bg-slate-50'
                  }`}
                >
                  <p className="font-semibold text-slate-900">
                    {adjustment.label}
                    <span className="ml-2 text-xs font-normal text-[color:var(--text-muted)]">
                      {adjustment.active ? 'Active' : 'Removed'}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-700">
                    {describeAdjustmentEffect(adjustment.adjustmentType, adjustment.originalCode, adjustment.newCode)}
                  </p>
                  <p className="mt-1 text-slate-700">{adjustment.reason}</p>
                  <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                    Added by {adjustment.createdBy ?? 'an unknown user'}, on {formatReportDateTime(adjustment.createdAt)}.
                  </p>
                  {adjustment.revokedAt ? (
                    <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                      Removed by {adjustment.revokedBy ?? 'an unknown user'}, on {formatReportDateTime(adjustment.revokedAt)}
                      {adjustment.revokeReason ? `: ${adjustment.revokeReason}` : ''}
                    </p>
                  ) : null}
                  {adjustment.active && canAdjust ? (
                    <button
                      type="button"
                      className="btn-secondary mt-3"
                      disabled={revoking === adjustment.id}
                      onClick={() => void revoke(adjustment.id)}
                    >
                      {revoking === adjustment.id ? 'Removing...' : 'Remove adjustment'}
                    </button>
                  ) : null}
                  {entriesFor(adjustment.id).length > 0 ? (
                    <div className="mt-3 space-y-2 border-t border-[color:var(--border)] pt-3">
                      <p className="text-xs font-semibold text-slate-700">What this adjustment changed</p>
                      {entriesFor(adjustment.id).map((entry) => (
                        <HistoryEntryCard key={entry.id} entry={entry} />
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-slate-900">
              {data && data.adjustments.length > 0 ? 'Other changes' : 'History'}
            </h3>
            {data && allEntries.length === 0 ? (
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                No changes since this day was first saved.
              </p>
            ) : null}
            {data && allEntries.length > 0 && otherEntries.length === 0 ? (
              <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                No other changes: every change on this day came from the adjustments above.
              </p>
            ) : null}
            <div className="mt-2 space-y-3">
              {otherEntries.map((entry) => (
                <HistoryEntryCard key={entry.id} entry={entry} />
              ))}
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}
