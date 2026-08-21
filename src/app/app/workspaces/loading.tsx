import { TableLoading } from '@/components/ui/table-loading';

export default function WorkspacesLoading() {
  return (
    <div className="relative min-h-[32rem] space-y-6" aria-busy="true">
      <TableLoading pending />
      <div className="h-12 rounded-2xl bg-slate-100" />
      <div className="h-32 rounded-2xl bg-slate-100" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 rounded-2xl bg-slate-100" />)}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
        <div className="h-[28rem] rounded-2xl bg-slate-100" />
        <div className="h-[28rem] rounded-2xl bg-slate-100" />
      </div>
    </div>
  );
}
