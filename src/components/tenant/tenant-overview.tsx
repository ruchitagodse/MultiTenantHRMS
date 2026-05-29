import Link from 'next/link';
import {
  InfoCard,
  PageHeader,
  SplitPanel,
  StatCard
} from '@/components/ui/workspace-primitives';

type TenantOverviewProps = {
  tenant: {
    name: string;
    slug: string;
    subdomain: string;
    status: string;
  } | null;
  session: {
    displayName: string;
    email: string;
    onboardingState?: string;
    onboardingCompleted?: boolean;
  } | null;
  hostLabel?: string;
};

export function TenantOverview({ tenant, session, hostLabel }: TenantOverviewProps) {
  const resolvedHostLabel =
    hostLabel && hostLabel.trim().length > 0
      ? hostLabel.trim()
      : `${tenant?.subdomain ?? 'n/a'}.localhost:3000`;
  return (
    <div className="space-y-6">
      <PageHeader
        label="Tenant overview"
        title="The workspace is live and ready for organization buildout"
        subtitle="The home page now follows the overview pattern: quick metrics first, then the current readiness snapshot and the next operational path for tenant admins."
        actions={
          <Link href="/app/departments" className="btn-primary no-underline">
            Open departments
          </Link>
        }
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Workspace"
          value={tenant?.name ?? 'Unknown'}
          hint={resolvedHostLabel}
        />
        <StatCard
          label="Lifecycle"
          value={tenant?.status ?? 'Unknown'}
          hint={
            session?.onboardingCompleted
              ? 'Tenant onboarding complete'
              : 'Setup still pending'
          }
          tone={tenant?.status === 'active' ? 'success' : 'warning'}
        />
        <StatCard
          label="Admin owner"
          value={session?.displayName ?? 'Unknown'}
          hint={session?.email ?? 'Unknown'}
          tone="neutral"
        />
        <StatCard
          label="Onboarding state"
          value={session?.onboardingState ?? 'Unknown'}
          hint="This stays visible so tenant lifecycle remains clear post-activation."
          tone="brand"
        />
      </section>

      <SplitPanel
        main={
          <div className="space-y-6">
            <section className="surface-card overflow-hidden">
              <div className="grid gap-6 border-b border-[color:var(--border)] p-6 lg:grid-cols-[1.2fr_0.8fr]">
                <div>
                  <p className="section-label">Tenant pulse</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                    What is ready now
                  </h2>
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    Tenant onboarding is complete, so this workspace can move into structure and people operations. The next productive step is building departments before deeper HR modules like attendance, leave, and documents are layered in.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href="/app/departments" className="btn-primary no-underline">
                      Go to departments
                    </Link>
                    <Link
                      href="/app/settings/organization"
                      className="btn-secondary no-underline"
                    >
                      Review organization settings
                    </Link>
                  </div>
                </div>
                <div className="surface-muted p-5">
                  <p className="section-label">Workspace detail</p>
                  <div className="mt-4 space-y-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    <p>
                      <strong className="text-slate-900">Slug:</strong> {tenant?.slug ?? 'Unknown'}
                    </p>
                    <p>
                      <strong className="text-slate-900">Host:</strong> {resolvedHostLabel}
                    </p>
                    <p>
                      <strong className="text-slate-900">Readiness:</strong>{' '}
                      {session?.onboardingCompleted ? 'Ready for operational modules' : 'Pending'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 p-6 md:grid-cols-3">
                {[
                  {
                    title: 'Organization structure',
                    text: 'Create departments first so downstream assignment has clean boundaries.'
                  },
                  {
                    title: 'Users and access',
                    text: 'Grant or review tenant access after structure is in place.'
                  },
                  {
                    title: 'Employee master',
                    text: 'Move into employee records once departments and access patterns are clear.'
                  }
                ].map((item) => (
                  <div key={item.title} className="surface-muted p-5">
                    <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        }
        aside={
          <>
            <InfoCard label="Completed module">
              <p>
                <strong className="text-slate-900">Onboarding state:</strong>{' '}
                {session?.onboardingState ?? 'Unknown'}
              </p>
              <p>
                <strong className="text-slate-900">Workspace status:</strong>{' '}
                {tenant?.status ?? 'Unknown'}
              </p>
            </InfoCard>
            <InfoCard label="Recommended order">
              <ul className="space-y-3 pl-4">
                <li>Set up departments before employee records.</li>
                <li>Use employees as the primary HR entry point, not access records alone.</li>
                <li>Keep organization settings updated so future attendance and leave rules stay reliable.</li>
              </ul>
            </InfoCard>
          </>
        }
      />
    </div>
  );
}
