export default function EmployeeDetailLoading() {
  return (
    <div className="space-y-6">
      <div className="surface-panel p-5 md:p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-8 w-64 max-w-full rounded-xl bg-slate-200" />
          <div className="h-11 w-44 rounded-full bg-slate-200" />
        </div>
      </div>

      <div className="surface-card p-5 md:p-6">
        <div className="mb-6 flex flex-wrap gap-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={`employee-detail-loading-tab-${String(index)}`}
              className="h-8 w-24 rounded-full bg-slate-200/90"
            />
          ))}
        </div>

        <div className="relative overflow-hidden rounded-[1.25rem] border border-[color:var(--border)] bg-white">
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/55 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-medium text-[color:var(--text-muted)] shadow-sm">
              <span
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--brand)] border-r-transparent"
                aria-hidden="true"
              />
              Opening employee profile...
            </div>
          </div>

          <div className="animate-pulse space-y-4 p-6 opacity-60">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-12 rounded-2xl bg-slate-200/90" />
              <div className="h-12 rounded-2xl bg-slate-200/90" />
              <div className="h-12 rounded-2xl bg-slate-200/80" />
              <div className="h-12 rounded-2xl bg-slate-200/80" />
            </div>
            <div className="h-28 rounded-3xl bg-slate-200/75" />
            <div className="h-11 w-36 rounded-full bg-slate-200/90" />
          </div>
        </div>
      </div>
    </div>
  );
}
