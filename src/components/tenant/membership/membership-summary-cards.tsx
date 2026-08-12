import type { Membership } from './membership-types';

type MembershipSummaryCardsProps = {
  memberships: Membership[];
};

export function MembershipSummaryCards({ memberships }: MembershipSummaryCardsProps) {
  const activeCount = memberships.filter((membership) => membership.status === 'active').length;
  const adminCount = memberships.filter((membership) => membership.role === 'tenant_admin').length;
  const unlinkedCount = memberships.filter((membership) => !membership.employee).length;

  const cards = [
    ['Total users', memberships.length, 'All access records', ''],
    ['Active access', activeCount, 'Can sign in now', ''],
    ['Tenant admins', adminCount, 'Organization managers', ''],
    ['Needs attention', unlinkedCount, 'Without an employee link', 'attention']
  ] as const;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([label, value, hint, tone]) => (
        <div key={label} className={`kpi-card ${tone === 'attention' ? 'border-amber-200 bg-amber-50' : ''}`}>
          <p className="text-sm font-medium">{label}</p>
          <p className={`mt-3 text-3xl font-semibold tracking-tight ${tone === 'attention' ? 'text-amber-700' : 'text-slate-900'}`}>{value}{tone === 'attention' ? ' →' : ''}</p>
          <p className="mt-1 text-sm opacity-70">{hint}</p>
        </div>
      ))}
    </div>
  );
}
