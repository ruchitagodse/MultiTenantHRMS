import type { ActiveTab } from './employee-band-report-types';

export function EmployeeBandReportTabs({
  activeTab,
  pending,
  onChange
}: {
  activeTab: ActiveTab;
  pending: boolean;
  onChange: (tab: ActiveTab) => void;
}) {
  return (
    <section className="border-b border-[color:var(--border-strong)]">
      <div className="flex flex-wrap gap-6">
        {([
          ['headcount', 'Headcount'],
          ['employees', 'Employees'],
          ['movements', 'Movement History']
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            disabled={pending}
            onClick={() => onChange(key)}
            className={`border-b-2 px-1 pb-3 text-sm font-semibold transition ${
              activeTab === key
                ? 'border-[color:var(--danger)] text-[color:var(--danger)]'
                : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

