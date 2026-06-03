export function EssAttendanceMonthSkeleton() {
  return (
    <section className="surface-card animate-pulse p-6" aria-busy="true" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <div className="h-3 w-32 rounded bg-[color:var(--surface-muted)]" />
          <div className="h-8 w-64 rounded bg-[color:var(--surface-muted)]" />
          <div className="h-4 w-[28rem] max-w-full rounded bg-[color:var(--surface-muted)]" />
        </div>
        <div className="h-14 w-56 rounded-full border border-[color:var(--border)] bg-[color:var(--surface-muted)]" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.8fr)_minmax(16rem,0.9fr)]">
        <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-7 gap-2">
            {Array.from({ length: 42 }, (_, index) => (
              <div
                key={'skeleton-day-' + index.toString()}
                className="aspect-square rounded-[1.1rem] border border-[color:var(--border)] bg-white/70"
              />
            ))}
          </div>
        </div>

        <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5">
          <div className="mx-auto mt-4 h-36 w-36 rounded-full border border-[color:var(--border)] bg-[color:var(--surface-muted)]" />
          <div className="mt-5 grid gap-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={'skeleton-stat-' + index.toString()}
                className="rounded-[1.2rem] bg-[color:var(--surface-muted)] p-4"
              >
                <div className="h-3 w-24 rounded bg-white/80" />
                <div className="mt-3 h-6 w-12 rounded bg-white/80" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="h-3 w-28 rounded bg-white/80" />
            <div className="h-7 w-28 rounded-full bg-white/80" />
          </div>
          <div className="mt-4 h-7 w-40 rounded bg-white/80" />
          <div className="mt-4 grid gap-3">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={'skeleton-detail-' + index.toString()}
                className="rounded-[1.2rem] bg-white p-4"
              >
                <div className="h-3 w-16 rounded bg-[color:var(--surface-muted)]" />
                <div className="mt-3 h-5 w-24 rounded bg-[color:var(--surface-muted)]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
