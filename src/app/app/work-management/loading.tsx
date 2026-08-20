import { TableLoading } from '@/components/ui/table-loading';

export default function WorkManagementLoading() {
  return (
    <div className="relative min-h-[34rem] space-y-6" aria-busy="true">
      <TableLoading pending />
      <div className="h-32 rounded-2xl bg-slate-100" />
      <div className="h-14 rounded-2xl bg-slate-100" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl bg-slate-100" />)}
      </div>
      <div className="h-[30rem] rounded-2xl bg-slate-100" />
    </div>
  );
}
