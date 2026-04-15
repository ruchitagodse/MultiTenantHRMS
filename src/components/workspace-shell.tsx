import type { ReactNode } from 'react';

type WorkspaceShellProps = {
  badge: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  aside?: ReactNode;
};

export function WorkspaceShell({
  badge,
  title,
  subtitle,
  children,
  aside
}: WorkspaceShellProps) {
  return (
    <main className="app-shell-page">
      <div className="mx-auto flex max-w-7xl flex-col gap-6">
        <header className="surface-panel grid gap-4 p-6 md:grid-cols-[minmax(0,1fr)_20rem] md:p-8">
          <div className="space-y-4">
            <span className="status-pill-brand w-fit">
              {badge}
            </span>
            <div className="space-y-3">
              <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-slate-900 md:text-6xl">
                {title}
              </h1>
              <p className="max-w-2xl text-base leading-8 text-[color:var(--text-muted)] md:text-lg">
                {subtitle}
              </p>
            </div>
          </div>
          {aside ? (
            <div className="surface-muted p-5 text-slate-900">
              {aside}
            </div>
          ) : null}
        </header>
        {children}
      </div>
    </main>
  );
}
