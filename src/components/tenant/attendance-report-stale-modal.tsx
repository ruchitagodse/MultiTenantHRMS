'use client';

import Link from 'next/link';
import { useEffect } from 'react';

type AttendanceReportStaleModalProps = {
  open: boolean;
  lastSyncedAt: string | null;
  changedAt: string | null;
  busy: boolean;
  liveHref: string;
  onSync: () => void;
  onDismiss: () => void;
};

const formatWhen = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : null);

/** Shown once per visit when data the saved report is built from changed after its last sync. */
export function AttendanceReportStaleModal({
  open,
  lastSyncedAt,
  changedAt,
  busy,
  liveHref,
  onSync,
  onDismiss
}: AttendanceReportStaleModalProps) {
  useEffect(() => {
    if (!open || busy) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, busy, onDismiss]);

  if (!open) {
    return null;
  }

  const syncedText = formatWhen(lastSyncedAt);
  const changedText = formatWhen(changedAt);

  return (
    <>
      <button
        type="button"
        aria-label="Close"
        className="app-drawer-backdrop !z-[90]"
        onClick={busy ? undefined : onDismiss}
      />
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-6"
        role="dialog"
        aria-modal="true"
        aria-label="Report out of date"
        onClick={busy ? undefined : onDismiss}
      >
        <section
          className="w-full max-w-md rounded-3xl border border-[color:var(--border)] bg-white p-6 text-left shadow-xl"
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">This report is out of date</h2>
          <p className="mt-3 text-sm leading-6 text-slate-700">
            Attendance, leave, holiday or schedule data changed after the report was last synced, so what you
            see may not match the latest data.
          </p>

          <dl className="mt-3 space-y-1 text-xs text-[color:var(--text-muted)]">
            {syncedText ? (
              <div className="flex gap-2">
                <dt>Last synced:</dt>
                <dd suppressHydrationWarning className="font-medium text-slate-700">
                  {syncedText}
                </dd>
              </div>
            ) : null}
            {changedText ? (
              <div className="flex gap-2">
                <dt>Latest change:</dt>
                <dd suppressHydrationWarning className="font-medium text-slate-700">
                  {changedText}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button type="button" className="btn-secondary" disabled={busy} onClick={onDismiss}>
              Not now
            </button>
            <Link href={liveHref} className="btn-secondary no-underline">
              View live calculation
            </Link>
            <button type="button" className="btn-primary" disabled={busy} onClick={onSync}>
              {busy ? 'Syncing...' : 'Sync now'}
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
