import { TableLoading } from '@/components/ui/table-loading';

export default function AttendanceAuditLoading() {
  return (
    <>
      <div className="h-12 border-b border-[color:var(--border)]" />
      <div className="mt-6 h-24 animate-pulse rounded-[1.25rem] bg-[color:var(--surface-muted)]" />
      <section className="mt-6 rounded-[1.5rem] border border-[color:var(--border)] bg-white p-5">
        <div className="h-5 w-24 animate-pulse rounded bg-[color:var(--surface-muted)]" />
        <div className="relative mt-5 min-h-[22rem] overflow-hidden rounded-[1.25rem] border border-[color:var(--border)]">
          <TableLoading pending />
        </div>
      </section>
    </>
  );
}
