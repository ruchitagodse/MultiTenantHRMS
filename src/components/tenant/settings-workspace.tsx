import Link from 'next/link';
import type { ReactNode } from 'react';

type SettingsSection = {
  key: string;
  label: string;
  href: string;
};

type TenantSettingsWorkspaceProps = {
  currentKey: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
};

const settingsSections: SettingsSection[] = [
  { key: 'company', label: 'Company Info', href: '/app/settings/company' },
  { key: 'offices', label: 'Offices', href: '/app/settings/offices' },
  { key: 'departments', label: 'Department', href: '/app/settings/departments' },
  { key: 'job-titles', label: 'Job Titles', href: '/app/settings/job-titles' },
  { key: 'work-schedules', label: 'Work Schedule', href: '/app/settings/work-schedules' },
  { key: 'notifications', label: 'Notification Preferences', href: '/app/settings/notifications' },
  { key: 'subscription', label: 'Subscription', href: '/app/settings/subscription' },
  { key: 'password', label: 'Password', href: '/app/settings/password' },
  { key: 'integrations', label: 'Integration', href: '/app/settings/integrations' },
  { key: 'permissions', label: 'Permission', href: '/app/settings/permissions' }
];

export function TenantSettingsWorkspace({
  currentKey,
  title,
  subtitle,
  actions,
  children
}: TenantSettingsWorkspaceProps) {
  return (
    <div className="space-y-6">
      <header className="surface-panel p-6 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-4xl space-y-3">
            <p className="section-label">Settings workspace</p>
            <div>
              <h1 className="page-title">Settings</h1>
              <p className="page-subtitle mt-3">
                Configure tenant-wide company settings and the modules that power the Work domain.
              </p>
            </div>
          </div>
          <div className="min-w-[18rem] flex-1 max-w-md">
            <div className="control-input flex items-center gap-3">
              <svg viewBox="0 0 20 20" className="h-5 w-5 text-[color:var(--text-soft)]" aria-hidden="true">
                <circle cx="9" cy="9" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d="M13.2 13.2 16.5 16.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
              </svg>
              <input
                aria-label="Search settings"
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search what you need"
                readOnly
              />
            </div>
          </div>
        </div>
      </header>

      <section className="grid gap-6 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="surface-panel p-4">
          <nav className="space-y-2">
            {settingsSections.map((section) => {
              const active = section.key === currentKey;

              return (
                <Link
                  key={section.key}
                  href={section.href}
                  className={[
                    'block rounded-2xl px-4 py-3 text-sm font-semibold no-underline transition',
                    active
                      ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                      : 'text-[color:var(--text-muted)] hover:bg-slate-50 hover:text-[color:var(--text)]'
                  ].join(' ')}
                >
                  {section.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <div className="space-y-4">
          <div className="surface-card p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">{subtitle}</p>
              </div>
              {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
            </div>
          </div>

          {children}
        </div>
      </section>
    </div>
  );
}
