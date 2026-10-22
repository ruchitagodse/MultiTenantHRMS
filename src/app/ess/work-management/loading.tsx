export default function WorkManagementLoading() {
  return (
    <main className="space-y-6 p-4 md:p-6" aria-busy="true" aria-label="Loading work management">
      <div className="surface-card animate-pulse space-y-3 p-6">
        <div className="h-3 w-24 rounded bg-slate-200" />
        <div className="h-8 w-72 max-w-full rounded bg-slate-200" />
        <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="surface-card h-24 animate-pulse bg-slate-100" />
        ))}
      </div>
      <div className="surface-card min-h-96 animate-pulse bg-slate-50" />
    </main>
  );
}
