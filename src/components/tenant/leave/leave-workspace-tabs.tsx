'use client';

type LeaveWorkspaceTabsProps = {
  activeSection: 'requests' | 'accrual' | 'report';
  disabled?: boolean;
  showReport?: boolean;
  onChange: (section: 'requests' | 'accrual' | 'report') => void;
};

export function LeaveWorkspaceTabs({ activeSection, disabled = false, showReport = false, onChange }: LeaveWorkspaceTabsProps) {
  const tabs: Array<readonly ['requests' | 'accrual' | 'report', string]> = [
    ['requests', 'Leave requests'],
    ['accrual', 'Accrual']
  ];
  if (showReport) tabs.push(['report', 'Annual report']);
  return (
    <nav
      className="flex flex-wrap gap-1 border-b border-[color:var(--border)]"
      role="tablist"
      aria-label="Leave workspace tabs"
    >
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={activeSection === key}
          disabled={disabled}
          onClick={() => onChange(key)}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
            activeSection === key
              ? 'border-slate-950 text-slate-950'
              : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'
          }`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
