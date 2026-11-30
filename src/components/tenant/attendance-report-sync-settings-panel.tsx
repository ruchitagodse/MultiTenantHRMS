export function AttendanceReportSyncSettingsPanel() {
  return (
    <div className="surface-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="section-label">Scheduled attendance job</p>
          <h2 className="mt-2 text-xl font-semibold text-slate-900">Attendance report sync</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[color:var(--text-muted)]">
            Configure and monitor the scheduled sync that keeps attendance reports up to date.
          </p>
        </div>
        <span className="status-pill-neutral">Settings preview</span>
      </div>
      <div className="mt-5 rounded-xl border border-dashed border-[color:var(--border)] bg-slate-50 px-4 py-8 text-center">
        <p className="font-semibold text-slate-900">Sync options are not available yet</p>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-muted)]">
          The sync schedule, scope, and run history will be added here after those rules are defined.
        </p>
      </div>
    </div>
  );
}
