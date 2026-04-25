import type { ReactNode } from 'react';

type TenantSettingsWorkspaceProps = {
  currentKey: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  showSectionIntro?: boolean;
  children: ReactNode;
};

export function TenantSettingsWorkspace({
  currentKey: _currentKey,
  title,
  subtitle,
  actions,
  showSectionIntro = true,
  children
}: TenantSettingsWorkspaceProps) {
  return (
    <div className="space-y-6">
      {showSectionIntro ? (
        <div className="surface-card p-6 md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="section-label">Setup</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">{subtitle}</p>
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
          </div>
        </div>
      ) : null}

      {children}
    </div>
  );
}
