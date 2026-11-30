'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  useEffect,
  type MouseEvent as ReactMouseEvent,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode
} from 'react';
import { signOutFirebaseClient } from '@/lib/firebase-client';
import { NotificationBell } from '@/components/shared/notification-bell';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';
import { PushNotificationListener } from '@/components/shared/push-notification-listener';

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
  | 'logout'
  | 'search'
  | 'bell'
  | 'message'
  | 'grid'
  | 'globe'
  | 'chevronDown'
  | 'close';

type NavItem = {
  label: string;
  href?: string;
  icon?: IconName;
  badge?: string;
  children?: Array<{
    label: string;
    href?: string;
    icon?: IconName;
    badge?: string;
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
    profilePhotoUrl?: string | null;
    tertiary?: string;
  };
  navGroups: NavGroup[];
  showWorkspaceIntro?: boolean;
  headerActions?: ReactNode;
  notificationContext?: {
    tenantId: string;
    membershipId: string;
    href: string;
  };
  profileHref?: string;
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
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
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
  ),
  search: (
    <>
      <circle cx="9" cy="9" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="m12.7 12.7 3.1 3.1" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  ),
  bell: (
    <>
      <path d="M10 4.2a3.4 3.4 0 0 0-3.4 3.4v1.1c0 .8-.2 1.5-.6 2.2l-.9 1.4a.8.8 0 0 0 .7 1.2h8.4a.8.8 0 0 0 .7-1.2L14 10.9a4.3 4.3 0 0 1-.6-2.2V7.6A3.4 3.4 0 0 0 10 4.2Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8.3 14.8a1.9 1.9 0 0 0 3.4 0" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    </>
  ),
  message: (
    <path
      d="M4 5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H8l-3.5 2V5.5Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="4.2" height="4.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="12.3" y="3.5" width="4.2" height="4.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="3.5" y="12.3" width="4.2" height="4.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="12.3" y="12.3" width="4.2" height="4.2" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </>
  ),
  globe: (
    <>
      <circle cx="10" cy="10" r="6.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3.8 10h12.4M10 3.2c1.7 1.8 2.6 4.2 2.6 6.8S11.7 15 10 16.8M10 3.2C8.3 5 7.4 7.4 7.4 10s.9 5 2.6 6.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  chevronDown: (
    <path d="m5.5 7.5 4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
  ),
  close: (
    <path d="M5 5 15 15M15 5 5 15" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
  )
};

function ShellIcon({ icon }: { icon: IconName }) {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
      {iconMap[icon]}
    </svg>
  );
}

function hasHref(href: string | undefined): href is string {
  return typeof href === 'string' && href.length > 0;
}

function isHrefActive(pathname: string, href: string) {
  if (pathname === href) {
    return true;
  }

  if (href === '/app' || href === '/ess' || href === '/') {
    return false;
  }

  return pathname.startsWith(`${href}/`);
}

type ActiveNavMatch = {
  href: string;
  section: string;
  page: string;
};

function getActiveNavMatch(pathname: string, navGroups: NavGroup[]): ActiveNavMatch | null {
  const matches: Array<{ href: string; section: string; page: string }> = [];

  for (const group of navGroups) {
    for (const item of group.items) {
      if (hasHref(item.href) && isHrefActive(pathname, item.href)) {
        matches.push({
          href: item.href,
          section: group.label,
          page: item.label
        });
      }

      if (item.children) {
        for (const child of item.children) {
          if (hasHref(child.href) && isHrefActive(pathname, child.href)) {
            matches.push({
              href: child.href,
              section: group.label,
              page: child.label
            });
          }
        }
      }
    }
  }

  if (matches.length === 0) {
    return null;
  }

  return matches.sort((first, second) => second.href.length - first.href.length)[0];
}

function isItemActive(pathname: string, item: NavItem, activeHref?: string | null) {
  if (activeHref) {
    return (
      item.href === activeHref || Boolean(item.children?.some((child) => child.href === activeHref))
    );
  }

  if (hasHref(item.href) && isHrefActive(pathname, item.href)) {
    return true;
  }

  if (item.children) {
    return item.children.some(
      (child) => hasHref(child.href) && isHrefActive(pathname, child.href)
    );
  }

  return false;
}

function getItemHref(item?: NavItem) {
  if (!item) {
    return null;
  }

  return item.href ?? item.children?.[0]?.href ?? null;
}

function getCurrentPageMeta(pathname: string, navGroups: NavGroup[]) {
  const activeMatch = getActiveNavMatch(pathname, navGroups);

  if (activeMatch) {
    return {
      section: activeMatch.section,
      page: activeMatch.page
    };
  }

  return {
    section: workspaceLabelFallback(navGroups),
    page: 'Workspace'
  };
}

function workspaceLabelFallback(navGroups: NavGroup[]) {
  return navGroups[0]?.label || 'Workspace';
}

type RailItem = {
  label: string;
  icon: IconName;
  group: NavGroup;
  expandable: boolean;
  href: string | null;
  disabled: boolean;
};

type VisibleNavEntry = {
  label: string;
  href?: string;
  icon?: IconName;
  badge?: string;
  children?: Array<{
    label: string;
    href?: string;
    icon?: IconName;
    badge?: string;
  }>;
};

type NavSearchResult = {
  label: string;
  href: string;
  icon?: IconName;
  badge?: string;
  breadcrumb: string;
};

function getNavSearchResults(navGroups: NavGroup[]): NavSearchResult[] {
  const results: NavSearchResult[] = [];

  for (const group of navGroups) {
    for (const item of group.items) {
      if (hasHref(item.href)) {
        results.push({
          label: item.label,
          href: item.href,
          icon: item.icon,
          badge: item.badge,
          breadcrumb: group.label
        });
      }

      for (const child of item.children ?? []) {
        if (!hasHref(child.href)) {
          continue;
        }

        results.push({
          label: child.label,
          href: child.href,
          icon: child.icon,
          badge: child.badge,
          breadcrumb: [group.label, ...(item.label === group.label ? [] : [item.label])].join(' › ')
        });
      }
    }
  }

  return results;
}

function groupIsExpandable(group: NavGroup) {
  return group.items.some((item) => Boolean(item.children?.length));
}

function getRailItems(navGroups: NavGroup[]): RailItem[] {
  return navGroups.map((group) => {
    const primaryItem = group.items[0];
    const expandable = groupIsExpandable(group);
    const href = getItemHref(primaryItem);
    return {
      label: group.label,
      icon: primaryItem.icon ?? 'folder',
      group,
      expandable,
      href,
      disabled: !expandable && !href
    };
  });
}

function getActiveGroupLabel(pathname: string, navGroups: NavGroup[]) {
  const activeMatch = getActiveNavMatch(pathname, navGroups);

  if (activeMatch) {
    return activeMatch.section;
  }

  const activeGroup = navGroups.find((group) =>
    group.items.some((item) => isItemActive(pathname, item))
  );

  if (activeGroup) {
    return activeGroup.label;
  }

  return navGroups[0]?.label || null;
}

function collectNavHrefs(navGroups: NavGroup[]) {
  const hrefs = new Set<string>();

  for (const group of navGroups) {
    for (const item of group.items) {
      if (item.href) {
        hrefs.add(item.href);
      }

      for (const child of item.children ?? []) {
        if (child.href) {
          hrefs.add(child.href);
        }
      }
    }
  }

  return Array.from(hrefs);
}

function shouldFlattenGroup(group: NavGroup) {
  return group.items.length === 1 && Boolean(group.items[0]?.children?.length);
}

function ShellPageSkeleton() {
  return (
    <div className="space-y-4">
      <div className="surface-panel p-5 md:p-6">
        <div className="animate-pulse space-y-3">
          <div className="h-3 w-32 rounded-full bg-slate-200" />
          <div className="h-8 w-80 max-w-full rounded-xl bg-slate-200" />
          <div className="h-4 w-full max-w-3xl rounded-full bg-slate-200" />
          <div className="h-4 w-2/3 max-w-2xl rounded-full bg-slate-200" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={`shell-skeleton-stat-${String(index)}`} className="surface-card p-5">
            <div className="animate-pulse space-y-3">
              <div className="h-3 w-24 rounded-full bg-slate-200" />
              <div className="h-7 w-16 rounded-xl bg-slate-200" />
              <div className="h-3 w-40 rounded-full bg-slate-200" />
            </div>
          </div>
        ))}
      </div>

      <div className="surface-card p-5 md:p-6">
        <div className="animate-pulse space-y-4">
          <div className="grid gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={`shell-skeleton-filter-${String(index)}`} className="h-11 rounded-2xl bg-slate-200" />
            ))}
          </div>
          <div className="space-y-3 pt-1">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={`shell-skeleton-row-${String(index)}`} className="h-14 rounded-2xl bg-slate-200/80" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function UnifiedShell({
  workspaceLabel,
  title,
  subtitle,
  user,
  navGroups,
  showWorkspaceIntro = true,
  headerActions,
  notificationContext,
  profileHref,
  children
}: UnifiedShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamString = searchParams.toString();
  const currentRouteKey = searchParamString ? `${pathname}?${searchParamString}` : pathname;
  const storageKey = `shell:${workspaceLabel.toLowerCase().replace(/\s+/g, '-')}:collapsed`;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [selectedRailLabel, setSelectedRailLabel] = useState<string | null>(null);
  const [navSearchQuery, setNavSearchQuery] = useState('');
  const [routePending, setRoutePending] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [navigationPending, setNavigationPending] = useState(false);
  const [logoutPending, startLogoutTransition] = useTransition();
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const navigationTimeoutRef = useRef<number | null>(null);
  const hasAutoSelectedGroupRef = useRef(false);
  const activeNavMatch = useMemo(
    () => getActiveNavMatch(pathname, navGroups),
    [navGroups, pathname]
  );
  const activeHref = activeNavMatch?.href ?? null;

  const initialGroups = useMemo(() => {
    const nextState: Record<string, boolean> = {};
    for (const group of navGroups) {
      for (const item of group.items) {
        if (item.children) {
          nextState[item.label] = isItemActive(pathname, item, activeHref);
        }
      }
    }
    return nextState;
  }, [activeHref, navGroups, pathname]);

  useEffect(() => {
    setOpenGroups((current) => ({ ...initialGroups, ...current }));
  }, [initialGroups]);

  const railItems = useMemo(() => getRailItems(navGroups), [navGroups]);
  const prefetchedHrefs = useMemo(() => collectNavHrefs(navGroups), [navGroups]);

  const currentPage = useMemo(
    () => getCurrentPageMeta(pathname, navGroups),
    [navGroups, pathname]
  );
  const activeGroupLabel = useMemo(
    () => getActiveGroupLabel(pathname, navGroups),
    [navGroups, pathname]
  );
  const expandedGroup = useMemo(
    () => railItems.find((item) => item.label === selectedRailLabel)?.group ?? null,
    [railItems, selectedRailLabel]
  );
  const navSearchResults = useMemo(() => {
    const query = navSearchQuery.trim().toLocaleLowerCase();
    if (!query) {
      return [];
    }

    return getNavSearchResults(expandedGroup ? [expandedGroup] : []).filter((item) =>
      `${item.label} ${item.breadcrumb}`.toLocaleLowerCase().includes(query)
    );
  }, [expandedGroup, navSearchQuery]);
  const visibleExpandedItems = useMemo(() => {
    if (!expandedGroup) {
      return [] as VisibleNavEntry[];
    }

    if (shouldFlattenGroup(expandedGroup)) {
      return (
        expandedGroup.items[0]?.children?.map<VisibleNavEntry>((child) => ({
          label: child.label,
          href: child.href,
          icon: child.icon,
          badge: child.badge
        })) ?? []
      );
    }

    return expandedGroup.items.map<VisibleNavEntry>((item) => ({
      label: item.label,
      href: item.href,
      icon: item.icon,
      badge: item.badge,
      children: item.children
    }));
  }, [expandedGroup]);
  const expandedRailItem = useMemo(
    () => railItems.find((item) => item.label === selectedRailLabel) ?? null,
    [railItems, selectedRailLabel]
  );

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
    setNavSearchQuery('');
  }, [pathname]);

  useEffect(() => {
    setNavigationPending(false);
    if (navigationTimeoutRef.current) {
      window.clearTimeout(navigationTimeoutRef.current);
      navigationTimeoutRef.current = null;
    }
    setRoutePending(false);
    setPendingHref(null);
  }, [currentRouteKey]);

  useEffect(
    () => () => {
      if (navigationTimeoutRef.current) {
        window.clearTimeout(navigationTimeoutRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (!mobileOpen) {
      hasAutoSelectedGroupRef.current = false;
      return;
    }

    // Auto-select only once per drawer open. This preserves manual "close menu" intent.
    if (!hasAutoSelectedGroupRef.current && !selectedRailLabel && activeGroupLabel) {
      hasAutoSelectedGroupRef.current = true;
      setSelectedRailLabel(activeGroupLabel);
    }
  }, [activeGroupLabel, mobileOpen, selectedRailLabel]);

  useEffect(() => {
    if (!profileMenuOpen) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);

    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    for (const href of prefetchedHrefs) {
      if (typeof href === 'string' && href.startsWith('/')) {
        router.prefetch(href);
      }
    }
  }, [prefetchedHrefs, router]);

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

  const startNavigationFeedback = (href?: string) => {
    if (!href || href === currentRouteKey) {
      return;
    }

    setNavigationPending(true);
    if (navigationTimeoutRef.current) {
      window.clearTimeout(navigationTimeoutRef.current);
    }
    navigationTimeoutRef.current = window.setTimeout(() => {
      setNavigationPending(false);
      setRoutePending(false);
      setPendingHref(null);
      navigationTimeoutRef.current = null;
    }, 9000);
  };

  const handleShellClickCapture = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.button !== 0) {
      return;
    }

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    const target = event.target as HTMLElement | null;
    const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;

    if (!anchor) {
      return;
    }

    const href = anchor.getAttribute('href');

    if (!href || href.startsWith('#')) {
      return;
    }

    if (
      anchor.target &&
      anchor.target.toLowerCase() !== '_self'
    ) {
      return;
    }

    if (anchor.hasAttribute('download')) {
      return;
    }

    try {
      const url = new URL(anchor.href, window.location.origin);
      const targetPath = `${url.pathname}${url.search}`;
      const inManagedWorkspace =
        url.pathname.startsWith('/app') || url.pathname.startsWith('/ess');

      if (url.origin !== window.location.origin || !inManagedWorkspace) {
        return;
      }

      if (targetPath !== currentRouteKey) {
        setRoutePending(true);
        setPendingHref(targetPath);
      }

      startNavigationFeedback(targetPath);
    } catch {
      // Ignore invalid URLs and let navigation continue.
    }
  };
  const beginRouteNavigation = (href?: string | null) => {
    if (!href || href === currentRouteKey || href.startsWith('#')) {
      return;
    }

    setRoutePending(true);
    setPendingHref(href);
  };
  const closeNavigationAfterSelection = () => {
    setNavSearchQuery('');
    setSelectedRailLabel(null);
    setMobileOpen(false);
  };

  return (
    <main
      className="app-shell-page"
      onClickCapture={handleShellClickCapture}
      aria-busy={routePending || navigationPending}
    >
      <PushNotificationListener />
      <div
        className={`app-route-progress ${navigationPending ? 'is-active' : ''}`}
        aria-hidden="true"
      />
      <div className="app-shell-frame">
        {mobileOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-30 bg-slate-900/30 xl:hidden"
            aria-label="Close navigation"
            onClick={() => {
              setMobileOpen(false);
              setNavSearchQuery('');
            }}
          />
        ) : null}

        <aside
          className={[
            'z-40 flex h-screen overflow-hidden border-r border-[color:var(--border)] bg-[color:var(--sidebar)] transition-all duration-300 xl:sticky xl:top-0',
            expandedGroup && !collapsed ? 'w-[23.75rem]' : 'w-[5.9rem]',
            mobileOpen
              ? 'fixed inset-y-0 left-0 right-16 translate-x-0'
              : 'fixed inset-y-0 -translate-x-[120%] left-0 right-16 xl:static xl:translate-x-0'
          ].join(' ')}
        >
          <div className="flex w-full">
            <div className="flex w-[5.9rem] flex-col items-center border-r border-[color:var(--border)] bg-[#f9fbfd] px-3 py-4">
              <div className="flex w-full justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen((current) => !current);
                  }}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl text-[color:var(--sidebar-muted)] transition hover:bg-white xl:hidden"
                  aria-label="Toggle navigation"
                >
                  <ShellIcon icon="menu" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCollapsed((current) => {
                      if (current) {
                        if (!selectedRailLabel) {
                          setSelectedRailLabel(
                            activeGroupLabel ||
                              railItems.find((item) => !item.disabled)?.label ||
                              null
                          );
                        }
                        return false;
                      }

                      return true;
                    });
                  }}
                  className="hidden h-11 w-11 items-center justify-center rounded-2xl border border-[color:var(--border)] bg-white text-[color:var(--sidebar-muted)] transition hover:bg-slate-50 xl:flex"
                  aria-label={collapsed ? 'Expand menu' : 'Collapse menu'}
                >
                  <ShellIcon icon="menu" />
                </button>
              </div>

              <div className="mt-8 flex w-full flex-1 flex-col items-center space-y-3">
                {railItems.map((item) => {
                  const active = item.label === (selectedRailLabel ?? activeGroupLabel);

                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        if (item.disabled) {
                          return;
                        }

                        if (!item.expandable && item.href) {
                          beginRouteNavigation(item.href);
                          setCollapsed(false);
                          setSelectedRailLabel(null);
                          startNavigationFeedback(item.href);
                          router.push(item.href);
                          return;
                        }

                        setCollapsed(false);
                        setSelectedRailLabel((current) =>
                          current === item.label ? null : item.label
                        );
                      }}
                      className={[
                        'flex h-12 w-12 items-center justify-center rounded-2xl border transition',
                        active
                          ? 'border-[color:var(--brand)] bg-[color:var(--brand)] text-white shadow-sm'
                          : item.disabled
                            ? 'cursor-not-allowed border-transparent bg-white text-slate-300'
                            : 'border-transparent bg-white text-[color:var(--sidebar-muted)] hover:border-[color:var(--border)] hover:bg-white'
                      ].join(' ')}
                      title={item.label}
                      aria-disabled={item.disabled ? true : undefined}
                    >
                      <ShellIcon icon={item.icon} />
                    </button>
                  );
                })}
              </div>

              <div className="w-full pt-4">
                <div className="flex justify-center">
                  <EmployeeAvatar
                    displayName={user.displayName}
                    profilePhotoUrl={user.profilePhotoUrl}
                    className="h-12 w-12 rounded-2xl border border-[color:var(--border)] bg-white text-base shadow-sm"
                  />
                </div>
              </div>
            </div>

            <div
              className={[
                'min-w-0 overflow-hidden transition-all duration-300 ease-out',
                expandedGroup && !collapsed ? 'w-[17.85rem] opacity-100' : 'w-0 opacity-0'
              ].join(' ')}
            >
              <div className="flex h-full min-w-[17.85rem] flex-col">
                <div className="border-b border-[color:var(--border)] px-5 py-6">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-4">
                      <div className="flex h-12 w-12 items-center justify-center rounded-[1.2rem] bg-[color:var(--brand-soft)] text-[color:var(--brand)]">
                        <ShellIcon icon={expandedRailItem?.icon ?? 'folder'} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[1.08rem] font-semibold text-[color:var(--text)]">
                          {expandedRailItem?.label ?? expandedGroup?.label ?? 'Workspace'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNavSearchQuery('');
                        if (mobileOpen) {
                          setMobileOpen(false);
                          return;
                        }
                        setSelectedRailLabel(null);
                      }}
                      className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--border)] bg-white text-[color:var(--sidebar-muted)] transition hover:bg-slate-50"
                      aria-label="Close menu"
                    >
                      <ShellIcon icon="close" />
                    </button>
                  </div>
                </div>

                <nav className="flex-1 overflow-y-auto px-5 py-6">
                  {expandedGroup ? (
                    <section className="space-y-5">
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--sidebar-muted)]">
                          <ShellIcon icon="search" />
                        </span>
                        <input
                          type="text"
                          value={navSearchQuery}
                          onChange={(event) => setNavSearchQuery(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape' && navSearchQuery) {
                              event.preventDefault();
                              setNavSearchQuery('');
                            }
                          }}
                          placeholder="Search menu"
                          aria-label="Search navigation menu"
                          aria-controls="shell-nav-search-results"
                          className="w-full rounded-xl border border-[color:var(--border)] bg-white py-3 pl-10 pr-10 text-sm text-[color:var(--text)] outline-none transition placeholder:text-[color:var(--text-soft)] focus:border-[color:var(--brand)] focus:ring-2 focus:ring-[color:var(--brand-soft)]"
                        />
                        {navSearchQuery ? (
                          <button
                            type="button"
                            onClick={() => setNavSearchQuery('')}
                            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[color:var(--sidebar-muted)] transition hover:bg-slate-100"
                            aria-label="Clear navigation search"
                          >
                            <ShellIcon icon="close" />
                          </button>
                        ) : null}
                      </div>

                      {navSearchQuery.trim() ? (
                        <div id="shell-nav-search-results" className="space-y-1.5" role="list">
                          {navSearchResults.length ? navSearchResults.map((result) => {
                            const active = result.href === activeHref;
                            return (
                              <Link
                                key={`${result.breadcrumb}:${result.href}`}
                                href={result.href}
                                role="listitem"
                                onClick={() => {
                                  beginRouteNavigation(result.href);
                                  startNavigationFeedback(result.href);
                                  closeNavigationAfterSelection();
                                }}
                                className={[
                                  'flex items-center gap-3 rounded-xl px-3 py-3 no-underline transition',
                                  pendingHref === result.href ? 'opacity-70' : '',
                                  active
                                    ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                                    : 'text-[color:var(--text-muted)] hover:bg-slate-50 hover:text-[color:var(--text)]'
                                ].join(' ')}
                              >
                                <span className="shrink-0 text-[color:var(--sidebar-muted)]">
                                  <ShellIcon icon={result.icon ?? 'folder'} />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-semibold">{result.label}</span>
                                  <span className="mt-0.5 block truncate text-xs text-[color:var(--text-soft)]">
                                    {result.breadcrumb} › {result.label}
                                  </span>
                                </span>
                                {result.badge ? <span className="status-pill-neutral">{result.badge}</span> : null}
                              </Link>
                            );
                          }) : (
                            <p className="px-3 py-5 text-center text-sm text-[color:var(--text-muted)]">
                              No matching pages.
                            </p>
                          )}
                        </div>
                      ) : (
                      <div className="space-y-2">
                        {visibleExpandedItems.map((item) => {
                          const active = isItemActive(pathname, item, activeHref);
                          const groupOpen = openGroups[item.label] ?? active;

                          if (item.children?.length) {
                            return (
                              <div key={item.label} className="space-y-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenGroups((current) => ({
                                      ...current,
                                      [item.label]: !groupOpen
                                    }));
                                  }}
                                  className={[
                                    'flex w-full items-center gap-4 rounded-[1.5rem] border px-4 py-3.5 text-left text-[1rem] font-semibold transition',
                                    active
                                      ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                                      : 'border-transparent text-[color:var(--sidebar-ink)] hover:border-[color:var(--border)] hover:bg-slate-50'
                                  ].join(' ')}
                                >
                                  <span className="shrink-0 text-[color:var(--sidebar-muted)]">
                                    <ShellIcon icon={item.icon ?? 'folder'} />
                                  </span>
                                  <span className="flex-1">{item.label}</span>
                                  <span
                                    className={`text-xs text-[color:var(--text-soft)] transition-transform ${
                                      groupOpen ? 'rotate-90' : ''
                                    }`}
                                  >
                                    &gt;
                                  </span>
                                </button>

                                {groupOpen ? (
                                  <div className="space-y-1.5 pl-5">
                                    {item.children.map((child) => {
                                      const childActive = child.href
                                        ? child.href === activeHref
                                        : false;

                                      return (
                                        child.href ? (
                                          <Link
                                            key={child.href}
                                            href={child.href}
                                            onClick={() => {
                                              beginRouteNavigation(child.href);
                                              startNavigationFeedback(child.href);
                                              closeNavigationAfterSelection();
                                            }}
                                            className={[
                                              'flex items-center gap-3 rounded-xl px-6 py-2.5 text-[0.98rem] no-underline transition',
                                              pendingHref === child.href ? 'opacity-70' : '',
                                              childActive
                                                ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                                                : 'text-[color:var(--text-muted)] hover:bg-slate-50 hover:text-[color:var(--text)]'
                                            ].join(' ')}
                                          >
                                            <span className="shrink-0 text-[color:var(--sidebar-muted)]">
                                              <ShellIcon icon={child.icon ?? 'folder'} />
                                            </span>
                                            <span className="flex-1">{child.label}</span>
                                            {child.badge ? (
                                              <span className="status-pill-neutral">{child.badge}</span>
                                            ) : null}
                                          </Link>
                                        ) : (
                                          <div
                                            key={child.label}
                                            className="flex cursor-not-allowed items-center gap-3 rounded-xl px-6 py-2.5 text-[0.98rem] text-slate-300"
                                            aria-disabled="true"
                                          >
                                            <span className="shrink-0">
                                              <ShellIcon icon={child.icon ?? 'folder'} />
                                            </span>
                                            <span className="flex-1">{child.label}</span>
                                            {child.badge ? (
                                              <span className="status-pill-neutral opacity-70">{child.badge}</span>
                                            ) : null}
                                          </div>
                                        )
                                      );
                                    })}
                                  </div>
                                ) : null}
                              </div>
                            );
                          }

                          return (
                            item.href ? (
                              <Link
                                key={item.href ?? item.label}
                                href={item.href}
                                onClick={() => {
                                  beginRouteNavigation(item.href);
                                  startNavigationFeedback(item.href);
                                  closeNavigationAfterSelection();
                                }}
                                className={[
                                  'flex items-center gap-4 rounded-[1.5rem] border px-4 py-3.5 text-[1rem] font-semibold no-underline transition',
                                  pendingHref === item.href ? 'opacity-70' : '',
                                  active
                                    ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                                    : 'border-transparent text-[color:var(--sidebar-ink)] hover:border-[color:var(--border)] hover:bg-slate-50'
                                ].join(' ')}
                              >
                                <span className="shrink-0 text-[color:var(--sidebar-muted)]">
                                  <ShellIcon icon={item.icon ?? 'folder'} />
                                </span>
                                <span className="flex-1">{item.label}</span>
                                {item.badge ? (
                                  <span className="status-pill-neutral">{item.badge}</span>
                                ) : null}
                              </Link>
                            ) : (
                              <div
                                key={item.label}
                                className="flex cursor-not-allowed items-center gap-4 rounded-[1.5rem] border border-transparent bg-white/70 px-4 py-3.5 text-[1rem] font-semibold text-slate-300"
                                aria-disabled="true"
                              >
                                <span className="shrink-0">
                                  <ShellIcon icon={item.icon ?? 'folder'} />
                                </span>
                                <span className="flex-1">{item.label}</span>
                                {item.badge ? (
                                  <span className="status-pill-neutral opacity-70">{item.badge}</span>
                                ) : null}
                              </div>
                            )
                          );
                        })}
                      </div>
                      )}
                    </section>
                  ) : (
                    <div className="flex h-full items-center justify-center px-4 text-center text-sm leading-7 text-[color:var(--text-muted)]">
                      Select a rail icon to open the related workspace menu.
                    </div>
                  )}
                </nav>
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-30 border-b border-[color:var(--border)] bg-white px-5 py-3.5 md:px-6">
            <div className="flex items-center justify-between gap-2 md:gap-4">
              <div className="flex min-w-0 items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(true);
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-[color:var(--sidebar-muted)] transition hover:bg-slate-50 xl:hidden"
                  aria-label="Open sidebar menu"
                >
                  <ShellIcon icon="menu" />
                </button>
                <div className="hidden min-w-0 items-center gap-3 md:flex">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold text-slate-900">UJustGrow</p>
                    <p className="truncate text-[11px] uppercase tracking-[0.24em] text-[color:var(--text-soft)]">
                      {currentPage.page}
                    </p>
                  </div>
                </div>

                <div className="md:hidden">
                  <p className="text-sm font-semibold text-slate-900">{currentPage.page}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 md:gap-3">
                {headerActions ? (
                  <div className="flex flex-wrap items-center gap-3">{headerActions}</div>
                ) : null}
                {notificationContext ? (
                  <NotificationBell
                    tenantId={notificationContext.tenantId}
                    membershipId={notificationContext.membershipId}
                    href={notificationContext.href}
                    icon={<ShellIcon icon="bell" />}
                  />
                ) : null}
                <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((current) => !current);
                  }}
                  className="flex items-center gap-2 rounded-2xl bg-white px-1.5 py-1.5 transition hover:bg-slate-50 md:gap-3 md:px-2"
                  aria-label="Open profile menu"
                  aria-expanded={profileMenuOpen}
                  >
                    <EmployeeAvatar
                      displayName={user.displayName}
                      profilePhotoUrl={user.profilePhotoUrl}
                      className="h-9 w-9 rounded-2xl text-sm"
                    />
                    <div className="hidden min-w-0 text-left md:block">
                      <p className="truncate text-sm font-semibold text-[color:var(--text)]">
                        {user.displayName}
                      </p>
                    </div>
                    <span
                      className={`text-[color:var(--text-soft)] transition-transform ${
                        profileMenuOpen ? 'rotate-180' : ''
                      } hidden md:block`}
                    >
                      <ShellIcon icon="chevronDown" />
                    </span>
                  </button>

                  {profileMenuOpen ? (
                    <div className="absolute right-0 top-[calc(100%+0.75rem)] z-40 w-[18rem] overflow-hidden rounded-[1.4rem] border border-[color:var(--border)] bg-white shadow-[0_20px_48px_rgba(15,23,42,0.12)]">
                      <div className="border-b border-[color:var(--border)] px-5 py-4">
                        <p className="truncate text-[1.05rem] font-semibold text-[color:var(--text)]">
                          {user.displayName}
                        </p>
                        <p className="mt-1 truncate text-sm text-[color:var(--text-muted)]">
                          {user.email}
                        </p>
                      </div>
                      <div className="p-2">
                        {profileHref ? (
                          <Link
                            href={profileHref}
                            onClick={() => {
                              beginRouteNavigation(profileHref);
                              setProfileMenuOpen(false);
                              startNavigationFeedback(profileHref);
                            }}
                            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-medium text-[color:var(--text)] no-underline transition hover:bg-slate-50"
                          >
                            <span className="text-[color:var(--sidebar-muted)]">
                              <ShellIcon icon="users" />
                            </span>
                            <span>Profile</span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-medium text-[color:var(--text)] transition hover:bg-slate-50"
                          >
                            <span className="text-[color:var(--sidebar-muted)]">
                              <ShellIcon icon="settings" />
                            </span>
                            <span>Settings</span>
                          </button>
                        )}
                        {notificationContext ? (
                          <Link
                            href={notificationContext.href}
                            onClick={() => {
                              beginRouteNavigation(notificationContext.href);
                              setProfileMenuOpen(false);
                              startNavigationFeedback(notificationContext.href);
                            }}
                            className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-medium text-[color:var(--text)] no-underline transition hover:bg-slate-50"
                          >
                            <span className="text-[color:var(--sidebar-muted)]">
                              <ShellIcon icon="bell" />
                            </span>
                            <span>Notifications</span>
                          </Link>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            handleLogout();
                          }}
                          disabled={logoutPending}
                          className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-medium text-[color:var(--text)] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <span className="text-[color:var(--sidebar-muted)]">
                            <ShellIcon icon="logout" />
                          </span>
                          <span>{logoutPending ? 'Signing out...' : 'Log out'}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </header>

          <div className="relative bg-[#f4f7fb] p-4 md:p-5">
            <div
              className={`space-y-4 transition-opacity duration-150 ${
                routePending ? 'pointer-events-none' : 'opacity-100'
              }`}
            >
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

              <section className="space-y-4">
                {navigationPending ? <ShellPageSkeleton /> : children}
              </section>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

