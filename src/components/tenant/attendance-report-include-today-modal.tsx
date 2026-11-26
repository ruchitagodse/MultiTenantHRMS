'use client';

import { useEffect, useState } from 'react';

type AttendanceReportSyncModalProps = {
  open: boolean;
  busy: boolean;
  /** "Generate report" when the month has never been saved, otherwise "Sync report". */
  actionLabel: string;
  onConfirm: (includeToday: boolean) => void;
  onCancel: () => void;
};

/** Lets HR choose how far the sync goes: up to yesterday (default) or including today. */
export function AttendanceReportSyncModal({
  open,
  busy,
  actionLabel,
  onConfirm,
  onCancel
}: AttendanceReportSyncModalProps) {
  const [includeToday, setIncludeToday] = useState(false);

  useEffect(() => {
    if (!open || busy) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, busy, onCancel]);

  if (!open) {
    return null;
  }

  const optionClass = (selected: boolean) =>
    `flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${
      selected ? 'border-sky-400 bg-sky-50' : 'border-[color:var(--border)] bg-white'
    }`;

  return (
    <>
      <button
        type="button"
        aria-label="Close"
        className="app-drawer-backdrop !z-[90]"
        onClick={busy ? undefined : onCancel}
      />
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-6"
        role="dialog"
        aria-modal="true"
        aria-label={actionLabel}
        onClick={busy ? undefined : onCancel}
      >
        <section
          className="w-full max-w-md rounded-3xl border border-[color:var(--border)] bg-white p-6 text-left shadow-xl"
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">{actionLabel}</h2>
          <p className="mt-2 text-sm text-slate-700">Choose how far the attendance should be saved.</p>

          <div className="mt-4 space-y-3">
            <label className={optionClass(!includeToday)}>
              <input
                type="radio"
                name="sync-range"
                className="mt-1"
                checked={!includeToday}
                disabled={busy}
                onChange={() => {
                  setIncludeToday(false);
                }}
              />
              <span>
                <span className="block font-semibold text-slate-900">Up to yesterday</span>
                <span className="block text-slate-600">Recommended. Only finished days are saved.</span>
              </span>
            </label>
            <label className={optionClass(includeToday)}>
              <input
                type="radio"
                name="sync-range"
                className="mt-1"
                checked={includeToday}
                disabled={busy}
                onChange={() => {
                  setIncludeToday(true);
                }}
              />
              <span>
                <span className="block font-semibold text-slate-900">Include today</span>
                <span className="block text-slate-600">Also saves today&apos;s attendance so far.</span>
              </span>
            </label>
          </div>

          {includeToday ? (
            <div className="mt-4 space-y-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
              <p>
                Today&rsquo;s workday isn&rsquo;t over yet, so employees are still clocking in and out, and
                their statuses (like &quot;Half day&quot;) are still changing.
              </p>
              <p>
                If you save the attendance report right now, saving it again later today will create messy
                duplicate updates and extra markers. It&apos;s best to wait until the end of the day to save
                it, unless you urgently need to see today&apos;s current status in a report right now.
              </p>
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                onConfirm(includeToday);
              }}
            >
              {busy ? 'Working...' : includeToday ? `${actionLabel} including today` : actionLabel}
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
