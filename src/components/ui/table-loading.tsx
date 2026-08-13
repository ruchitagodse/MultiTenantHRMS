export function TableLoading({ pending }: { pending: boolean }) {
  if (!pending) return null;

  return (
    <div className="absolute inset-0 z-20 flex min-h-full min-w-full items-center justify-center bg-white/70 backdrop-blur-[1px]" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-full border border-[color:var(--border)] bg-white px-4 py-2 text-sm font-medium text-[color:var(--text-muted)] shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--border)] border-t-[color:var(--danger)]" aria-hidden="true" />
        Loading...
      </div>
    </div>
  );
}
