import { TableLoading } from '@/components/ui/table-loading';

export default function WorkspaceClientDetailLoading() {
  return (
    <section className="surface-card relative min-h-80 p-6" aria-busy="true">
      <TableLoading pending />
    </section>
  );
}
