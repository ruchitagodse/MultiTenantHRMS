import type { Membership, ModuleRoleRegistry } from './membership-types';

type ModuleAccessCardProps = { module: ModuleRoleRegistry['modules'][number]; membership: Membership; children?: React.ReactNode };

export function ModuleAccessCard({ module, membership, children }: ModuleAccessCardProps) {
  const assignedCount = membership.moduleRoles?.filter((role) => role.moduleKey === module.key && role.status === 'active').length ?? 0;
  return <section className="surface-card p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="section-label">Module access</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{module.label}</h2><p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">{module.description}</p></div><span className={assignedCount ? 'status-pill-success' : 'status-pill-neutral'}>{assignedCount ? `${assignedCount} role${assignedCount === 1 ? '' : 's'} assigned` : 'Not enabled'}</span></div><div className="mt-6">{children}</div></section>;
}
