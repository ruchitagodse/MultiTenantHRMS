'use client';

import type { MembershipAccessTab } from './membership-types';

export type { MembershipAccessTab } from './membership-types';

const tabs: Array<{ key: MembershipAccessTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'login', label: 'Login' },
  { key: 'role', label: 'Role' },
  { key: 'hire', label: 'Hire' }
];

type MembershipAccessTabsProps = {
  activeTab: MembershipAccessTab;
  onChange: (tab: MembershipAccessTab) => void;
};

export function MembershipAccessTabs({ activeTab, onChange }: MembershipAccessTabsProps) {
  return (
    <nav className="flex flex-wrap gap-6 border-b border-[color:var(--border)]" aria-label="Access sections">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => { onChange(tab.key); }}
          className={`tab-button ${activeTab === tab.key ? 'tab-button-active' : ''}`}
          aria-current={activeTab === tab.key ? 'page' : undefined}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
