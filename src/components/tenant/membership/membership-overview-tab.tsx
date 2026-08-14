import type { Membership, ModuleRoleRegistry } from './membership-types';

type MembershipOverviewTabProps = {
  membership: Membership;
  registry: ModuleRoleRegistry;
};

export function MembershipOverviewTab({
  membership,
  registry
}: MembershipOverviewTabProps) {
  const enabledModules = registry.modules.filter((module) =>
    membership.moduleRoles?.some(
      (role) => role.moduleKey === module.key && role.status === 'active'
    )
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="surface-card p-6">
        <p className="section-label">Login access</p>
        <dl className="mt-5 space-y-4 text-sm">
          <div>
            <dt className="text-[color:var(--text-muted)]">Tenant role</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {membership.role === 'tenant_admin' ? 'Tenant admin' : 'Employee'}
            </dd>
          </div>
          <div>
            <dt className="text-[color:var(--text-muted)]">Employee link</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {membership.employee
                ? `${membership.employee.displayName} · ${membership.employee.employmentStatus}`
                : 'No employee linked'}
            </dd>
          </div>
          <div>
            <dt className="text-[color:var(--text-muted)]">Computer-only attendance actions</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {membership.desktopOnlyAttendanceActions.length
                ? `${membership.desktopOnlyAttendanceActions.length} selected`
                : 'None'}
            </dd>
          </div>
        </dl>
      </section>
      <section className="surface-card p-6">
        <p className="section-label">Enabled modules</p>
        {enabledModules.length ? (
          <ul className="mt-5 space-y-3">
            {enabledModules.map((module) => (
              <li key={module.key} className="font-semibold text-slate-900">
                {module.label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-5 text-sm text-[color:var(--text-muted)]">
            No modules are enabled.
          </p>
        )}
      </section>
    </div>
  );
}
