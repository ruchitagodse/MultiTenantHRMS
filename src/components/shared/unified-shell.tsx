'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import { signOutFirebaseClient } from '@/lib/firebase-client';

type IconName =
  | 'home'
  | 'layers'
  | 'users'
  | 'building'
  | 'settings'
  | 'shield'
  | 'clock'
  | 'calendar'
  | 'folder'
  | 'menu'
  | 'logout';

type NavItem = {
  label: string;
  href?: string;
  icon?: IconName;
  badge?: string;
  children?: Array<{
    label: string;
    href: string;
  }>;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

type UnifiedShellProps = {
  workspaceLabel: string;
  title: string;
  subtitle: string;
  user: {
    displayName: string;
    email: string;
    tertiary?: string;
  };
  navGroups: NavGroup[];
  showWorkspaceIntro?: boolean;
  headerActions?: ReactNode;
  children: ReactNode;
};

const iconMap: Record<IconName, ReactNode> = {
  home: (
    <path
      d="M3.5 8.5 10 3l6.5 5.5V17a1 1 0 0 1-1 1h-3.5v-5h-4v5H4.5a1 1 0 0 1-1-1Z"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
    />
  ),
  layers: (
    <>
      <path d="m10 3 7 3.5-7 3.5-7-3.5Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="m3 10 7 3.5 7-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="m3 13.5 7 3.5 7-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </>
  ),
  users: (
    <>
      <circle cx="7" cy="7" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="14" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 16c.6-2 2.3-3.2 4.5-3.2s3.9 1.2 4.5 3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12.5 15c.3-1.4 1.5-2.4 3.1-2.4 1.2 0 2.3.5 2.9 1.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </>
  ),
  building: (
    <>
      <path d="M4 17.5h12V6.5L10 3 4 6.5Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 9.5h1.5M8 12h1.5M11 9.5h1.5M11 12h1.5M9.5 17.5v-3.3h1v3.3" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  ),
  settings: (
    <>
      <circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 2.8v2M10 15.2v2M17.2 10h-2M4.8 10h-2M15.1 4.9l-1.4 1.4M6.3 13.7l-1.4 1.4M15.1 15.1l-1.4-1.4M6.3 6.3 4.9 4.9" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  ),
  shield: (
    <path d="M10 3c2.3 1.5 4.7 2.3 6.8 2.6V10c0 4.3-2.6 6.9-6.8 8-4.2-1.1-6.8-3.7-6.8-8V5.6C5.3 5.3 7.7 4.5 10 3Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
  ),
  clock: (
    <>
      <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 6.5v4l2.8 1.8" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="13" height="11.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6.5 3.5v3M13.5 3.5v3M3.5 8.5h13" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  ),
  folder: (
    <path d="M3.5 6.5a2 2 0 0 1 2-2H8l1.5 1.7H14.5a2 2 0 0 1 2 2v5.3a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
  ),
  menu: (
    <>
      <path d="M4 6h12M4 10h12M4 14h12" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
    </>
  ),
  logout: (
    <>
      <path d="M8 4.5H5.8a1.8 1.8 0 0 0-1.8 1.8v7.4a1.8 1.8 0 0 0 1.8 1.8H8" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
      <path d="M11 7.2 14.8 10 11 12.8" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
      <path d="M8.5 10h6" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  )
};

function ShellIcon({ icon }: { icon: IconName }) {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      {iconMap[icon]}
    </svg>
  );
}

function isItemActive(pathname: string, item: NavItem) {
  if (item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) {
    return true;
  }

  if (item.children) {
    return item.children.some(
      (child) => pathname === child.href || pathname.startsWith(`${child.href}/`)
    );
  }

  return false;
}

export function UnifiedShell({
  workspaceLabel,
  title,
  subtitle,
  user,
  navGroups,
  showWorkspaceIntro = true,
  headerActions,
  children
}: UnifiedShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const storageKey = `shell:${workspaceLabel.toLowerCase().replace(/\s+/g, '-')}:collapsed`;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [logoutPending, startLogoutTransition] = useTransition();

  const initialGroups = useMemo(() => {
    const nextState: Record<string, boolean> = {};
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.children) {
          nextState[item.label] = isItemActive(pathname, item);
        }
      }
    }
    return nextState;
  }, [navGroups, pathname]);

  useEffect(() => {
    setOpenGroups((current) => ({ ...initialGroups, ...current }));
  }, [initialGroups]);

  useEffect(() => {
    const persisted = window.sessionStorage.getItem(storageKey);
    if (persisted) {
      setCollapsed(persisted === '1');
    }
  }, [storageKey]);

  useEffect(() => {
    window.sessionStorage.setItem(storageKey, collapsed ? '1' : '0');
  }, [collapsed, storageKey]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    startLogoutTransition(async () => {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include'
        });
      } finally {
        await signOutFirebaseClient().catch(() => undefined);
        router.replace('/');
        router.refresh();
      }
    });
  };

  return (
    <main className="app-shell-page">
      <div className="app-shell-frame">
        <div className="xl:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="btn-secondary !rounded-full !px-4 !py-2"
          >
            <span className="mr-2 inline-flex">
              <ShellIcon icon="menu" />
            </span>
            Menu
          </button>
        </div>

        {mobileOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-slate-900/30 xl:hidden"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
        ) : null}

        <aside
          className={[
            'surface-panel z-40 flex h-[calc(100vh-2rem)] flex-col overflow-hidden bg-[color:var(--sidebar)] transition-all duration-300 xl:sticky xl:top-4',
            collapsed ? 'w-[5.8rem]' : 'w-[18rem]',
            mobileOpen
              ? 'fixed inset-y-4 left-4 right-16 translate-x-0'
              : 'fixed inset-y-4 -translate-x-[120%] left-4 right-16 xl:static xl:translate-x-0'
          ].join(' ')}
        >
          <div className="border-b border-[color:var(--border)] px-4 py-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[color:var(--brand-soft)] text-[color:var(--brand)]">
                  <ShellIcon icon="building" />
                </div>
                {!collapsed ? (
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[color:var(--text)]">
                      SaaSHRMS
                    </p>
                    <p className="truncate text-xs uppercase tracking-[0.24em] text-[color:var(--text-soft)]">
                      {workspaceLabel}
                    </p>
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setCollapsed((current) => !current)}
                className="hidden rounded-xl border border-[color:var(--border)] p-2 text-[color:var(--sidebar-muted)] transition hover:bg-slate-50 xl:inline-flex"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <span className={`transition-transform ${collapsed ? 'rotate-180' : ''}`}>
                  <ShellIcon icon="menu" />
                </span>
              </button>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4">
            <div className="space-y-6">
              {navGroups.map((group) => (
                <section key={group.label} className="space-y-3">
                  {!collapsed ? (
                    <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-[color:var(--text-soft)]">
                      {group.label}
                    </p>
                  ) : null}
                  <div className="space-y-1.5">
                    {group.items.map((item) => {
                      const active = isItemActive(pathname, item);
                      const groupOpen = openGroups[item.label] ?? active;

                      if (item.children?.length) {
                        return (
                          <div
                            key={item.label}
                            className={[
                              'rounded-2xl border transition',
                              active
                                ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)]'
                                : 'border-transparent bg-transparent hover:border-[color:var(--border)] hover:bg-slate-50'
                            ].join(' ')}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenGroups((current) => ({
                                  ...current,
                                  [item.label]: !groupOpen
                                }))
                              }
                              className={[
                                'flex w-full items-center gap-3 px-3 py-3 text-left text-sm font-semibold',
                                active
                                  ? 'text-[color:var(--brand-deep)]'
                                  : 'text-[color:var(--sidebar-ink)]'
                              ].join(' ')}
                              title={collapsed ? item.label : undefined}
                            >
                              <span className="text-[color:var(--sidebar-muted)]">
                                <ShellIcon icon={item.icon ?? 'folder'} />
                              </span>
                              {!collapsed ? (
                                <>
                                  <span className="flex-1">{item.label}</span>
                                  <span
                                    className={`text-xs text-[color:var(--text-soft)] transition-transform ${
                                      groupOpen ? 'rotate-90' : ''
                                    }`}
                                  >
                                    &gt;
                                  </span>
                                </>
                              ) : null}
                            </button>
                            {!collapsed && groupOpen ? (
                              <div className="space-y-1 px-2 pb-2">
                                {item.children.map((child) => {
                                  const childActive =
                                    pathname === child.href ||
                                    pathname.startsWith(`${child.href}/`);

                                  return (
                                    <Link
                                      key={child.href}
                                      href={child.href}
                                      className={[
                                        'block rounded-xl px-10 py-2.5 text-sm no-underline transition',
                                        childActive
                                          ? 'bg-white text-[color:var(--brand-deep)] shadow-sm'
                                          : 'text-[color:var(--text-muted)] hover:bg-white/80 hover:text-[color:var(--text)]'
                                      ].join(' ')}
                                    >
                                      {child.label}
                                    </Link>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        );
                      }

                      return (
                        <Link
                          key={item.href ?? item.label}
                          href={item.href ?? '#'}
                          className={[
                            'flex items-center gap-3 rounded-2xl border px-3 py-3 text-sm font-semibold no-underline transition',
                            active
                              ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                              : 'border-transparent text-[color:var(--sidebar-ink)] hover:border-[color:var(--border)] hover:bg-slate-50'
                          ].join(' ')}
                          title={collapsed ? item.label : undefined}
                        >
                          <span className="text-[color:var(--sidebar-muted)]">
                            <ShellIcon icon={item.icon ?? 'folder'} />
                          </span>
                          {!collapsed ? <span className="flex-1">{item.label}</span> : null}
                          {!collapsed && item.badge ? (
                            <span className="status-pill-neutral">{item.badge}</span>
                          ) : null}
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </nav>

          <div className="border-t border-[color:var(--border)] p-3">
            <div className="rounded-[1.35rem] bg-[color:var(--surface-muted)] p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-sm font-semibold text-[color:var(--brand)] shadow-sm">
                  {user.displayName.slice(0, 1).toUpperCase()}
                </div>
                {!collapsed ? (
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[color:var(--text)]">
                      {user.displayName}
                    </p>
                    <p className="truncate text-xs text-[color:var(--text-muted)]">
                      {user.email}
                    </p>
                    {user.tertiary ? (
                      <p className="mt-1 truncate text-[11px] uppercase tracking-[0.2em] text-[color:var(--text-soft)]">
                        {user.tertiary}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {!collapsed ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={logoutPending}
                  className="mt-3 w-full rounded-xl border border-[color:var(--border)] bg-white px-3 py-2 text-sm font-semibold text-[color:var(--text)] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {logoutPending ? 'Signing out...' : 'Logout'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={logoutPending}
                  className="mt-3 flex h-10 w-full items-center justify-center rounded-xl border border-[color:var(--border)] bg-white text-[color:var(--text)] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Logout"
                  title="Logout"
                >
                  <ShellIcon icon="logout" />
                </button>
              )}
            </div>
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          {showWorkspaceIntro ? (
            <header className="surface-panel p-5 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-4xl">
                  <p className="section-label">{workspaceLabel}</p>
                  <h1 className="mt-2 text-[2rem] font-semibold tracking-tight text-slate-900 md:text-[2.35rem]">
                    {title}
                  </h1>
                  <p className="mt-3 max-w-4xl text-sm leading-7 text-[color:var(--text-muted)]">
                    {subtitle}
                  </p>
                </div>
                {headerActions ? (
                  <div className="flex flex-wrap items-center gap-3">{headerActions}</div>
                ) : null}
              </div>
            </header>
          ) : null}

          <section className="space-y-4">{children}</section>
        </div>
      </div>
    </main>
  );
}
