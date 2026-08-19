import { TableLoading } from '@/components/ui/table-loading';

export default function WorkspaceProjectsLoading() {
  return (
    <div className="relative min-h-[32rem] space-y-6" aria-busy="true">
      <TableLoading pending />
      <div className="h-12 rounded-2xl bg-slate-100" />
      <div className="h-24 rounded-2xl bg-slate-100" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl bg-slate-100" />)}
      </div>
      <div className="h-[28rem] rounded-2xl bg-slate-100" />
    </div>
  );
}
