export default function TenantAppLoading() {
  return (
    <div className="space-y-4">
      <div className="surface-panel p-5 md:p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-3 w-36 rounded-full bg-slate-200" />
          <div className="h-8 w-80 max-w-full rounded-xl bg-slate-200" />
          <div className="h-4 w-full max-w-3xl rounded-full bg-slate-200" />
          <div className="h-4 w-2/3 max-w-2xl rounded-full bg-slate-200" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={`tenant-loading-stat-${String(index)}`}
            className="surface-card p-5"
          >
            <div className="animate-pulse space-y-3">
              <div className="h-3 w-24 rounded-full bg-slate-200" />
              <div className="h-7 w-16 rounded-xl bg-slate-200" />
              <div className="h-3 w-40 rounded-full bg-slate-200" />
            </div>
          </div>
        ))}
      </div>

      <div className="surface-card p-5 md:p-6">
        <div className="animate-pulse space-y-4">
          <div className="grid gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={`tenant-loading-filter-${String(index)}`}
                className="h-11 rounded-2xl bg-slate-200"
              />
            ))}
          </div>

          <div className="space-y-3 pt-1">
            {Array.from({ length: 7 }).map((_, index) => (
              <div
                key={`tenant-loading-row-${String(index)}`}
                className="h-14 rounded-2xl bg-slate-200/80"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
