export type BirthdaySectionTab = 'celebrations' | 'readiness' | 'settings';

export function BirthdaySectionTabs({ activeTab, pending, onChange }: { activeTab: BirthdaySectionTab; pending: boolean; onChange: (tab: BirthdaySectionTab) => void }) {
  const tabs: Array<{ id: BirthdaySectionTab; label: string }> = [
    { id: 'celebrations', label: 'Celebrations' },
    { id: 'readiness', label: 'Employee readiness' },
    { id: 'settings', label: 'Settings' }
  ];

  return (
    <nav className="flex flex-wrap gap-1 border-b border-[color:var(--border)]" aria-label="Celebration sections" role="tablist">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={pending}
            onClick={() => { onChange(tab.id); }}
            className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${active ? 'border-slate-950 text-slate-950' : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
