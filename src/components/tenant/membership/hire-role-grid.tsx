'use client';

import type { ModuleRoleDefinition } from './membership-types';

const HIRE_ROLE_TABS: Record<string, string[]> = {
  recruiter: ['Requisitions', 'Candidates', 'Onboarding', 'Reports'],
  ta_lead: ['Requisitions', 'Candidates', 'Onboarding', 'Reports'],
  hiring_manager: ['Requisitions', 'Candidates', 'Onboarding', 'Reports'],
  account_manager: ['Clients', 'Requisitions', 'Candidates', 'Onboarding', 'Placements', 'Contracts', 'Reports'],
  hr_manager: ['Placements', 'Contracts', 'Onboarding', 'Reports'],
  finance: ['Finance', 'Reports'],
  hire_admin: ['Masters', 'Reports'],
  management: ['Reports']
};

type HireRoleGridProps = { roles: ModuleRoleDefinition[]; selectedRoles: string[]; onToggle: (roleKey: string, checked: boolean) => void };

export function HireRoleGrid({ roles, selectedRoles, onToggle }: HireRoleGridProps) {
  return <div className="grid gap-4 md:grid-cols-2">{roles.map((role) => <label key={role.key} className="flex min-h-44 gap-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4"><input type="checkbox" checked={selectedRoles.includes(role.key)} onChange={(event) => { onToggle(role.key, event.target.checked); }} className="mt-1 h-4 w-4" /><span><span className="block font-semibold text-slate-900">{role.label}</span><span className="mt-2 block text-sm leading-6 text-[color:var(--text-muted)]">{role.description}</span>{HIRE_ROLE_TABS[role.key] ? <span className="mt-4 flex flex-wrap gap-1">{HIRE_ROLE_TABS[role.key].map((tab) => <span key={tab} className="rounded border border-[color:var(--border)] bg-white px-2 py-1 text-xs text-slate-700">{tab}</span>)}</span> : null}</span></label>)}</div>;
}
