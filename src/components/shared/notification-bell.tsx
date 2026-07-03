'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/lib/firebase-client';

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
};

type NotificationsResponse = {
  notifications: NotificationItem[];
  unreadCount: number;
};

type NotificationSnapshotData = {
  unreadCount?: unknown;
  updatedAt?: unknown;
};

type NotificationBellProps = {
  tenantId?: string;
  membershipId?: string;
  href: string;
  icon: React.ReactNode;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const parseJson = (text: string): unknown => {
    if (!text) {
      return null;
    }

    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  };

  const data = parseJson(await response.text());

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const formatRelativeTime = (value: string) => {
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60_000));

  if (minutes < 1) {
    return 'Now';
  }

  if (minutes < 60) {
    return String(minutes) + 'm';
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return String(hours) + 'h';
  }

  return String(Math.floor(hours / 24)) + 'd';
};

export function NotificationBell({
  tenantId,
  membershipId,
  href,
  icon
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const loadingRef = useRef(false);
  const latestSnapshotKeyRef = useRef<string | null>(null);
  const latestResponseKeyRef = useRef<string | null>(null);

  const loadNotifications = useCallback(async () => {
    if (loadingRef.current) {
      return;
    }

    loadingRef.current = true;

    try {
      const response = await requestJson<NotificationsResponse>(
        '/api/tenant/notifications?page=1&pageSize=5'
      );
      const responseKey = JSON.stringify({
        unreadCount: response.unreadCount,
        notifications: response.notifications.map((notification) => ({
          id: notification.id,
          readAt: notification.readAt,
          createdAt: notification.createdAt
        }))
      });

      if (!mountedRef.current) {
        return;
      }

      if (latestResponseKeyRef.current !== responseKey) {
        latestResponseKeyRef.current = responseKey;
        setNotifications(response.notifications);
        setUnreadCount(response.unreadCount);
      }

      setLoadFailed(false);
    } catch {
      if (mountedRef.current) {
        setLoadFailed(true);
      }
    } finally {
      loadingRef.current = false;
    }
  }, []);

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  useEffect(() => {
    const initialLoadId = window.setTimeout(() => {
      void loadNotifications();
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadNotifications();
    }, 60_000);

    return () => {
      window.clearTimeout(initialLoadId);
      window.clearInterval(intervalId);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!tenantId || !membershipId) {
      return;
    }

    let unsubscribe: (() => void) | undefined;

    getFirebaseFirestore()
      .then((firestore) => {
        unsubscribe = onSnapshot(
          doc(
            firestore,
            'tenants',
            tenantId,
            'notificationRecipients',
            membershipId,
            'events',
            'latest'
          ),
          (snapshot) => {
            const data = snapshot.data() as NotificationSnapshotData | undefined;
            const snapshotKey = JSON.stringify({
              exists: snapshot.exists(),
              unreadCount: typeof data?.unreadCount === 'number' ? data.unreadCount : null,
              updatedAt: data?.updatedAt ?? null
            });

            if (latestSnapshotKeyRef.current === snapshotKey) {
              return;
            }

            latestSnapshotKeyRef.current = snapshotKey;

            if (typeof data?.unreadCount === 'number') {
              setUnreadCount(data.unreadCount);
            }
            void loadNotifications();
          },
          () => undefined
        );
      })
      .catch(() => undefined);

    return () => {
      unsubscribe?.();
    };
  }, [loadNotifications, membershipId, tenantId]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);

    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  const markRead = async (notification: NotificationItem) => {
    if (notification.readAt) {
      return;
    }

    await requestJson(`/api/tenant/notifications/${notification.id}/read`, {
      method: 'PATCH'
    }).catch(() => undefined);
    void loadNotifications();
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          void loadNotifications();
        }}
        className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-[color:var(--sidebar-muted)] transition hover:bg-slate-50"
        aria-label="Notifications"
        aria-expanded={open}
      >
        {icon}
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="fixed left-1/2 top-[4.5rem] z-40 w-[min(22rem,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-[1.4rem] border border-[color:var(--border)] bg-white shadow-[0_20px_48px_rgba(15,23,42,0.12)] md:absolute md:left-auto md:right-0 md:top-[calc(100%+0.75rem)] md:w-[22rem] md:translate-x-0">
          <div className="flex items-center justify-between border-b border-[color:var(--border)] px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">Notifications</p>
              <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                {unreadCount} unread
              </p>
            </div>
            <Link
              href={href}
              onClick={() => {
                setOpen(false);
              }}
              className="text-sm font-semibold text-[color:var(--brand)] no-underline"
            >
              View more
            </Link>
          </div>

          <div className="max-h-[24rem] overflow-y-auto p-2">
            {loadFailed ? (
              <p className="px-3 py-6 text-sm text-[color:var(--text-muted)]">
                Unable to load notifications.
              </p>
            ) : notifications.length === 0 ? (
              <p className="px-3 py-6 text-sm text-[color:var(--text-muted)]">
                No notifications yet.
              </p>
            ) : (
              notifications.map((notification) => {
                const content = (
                  <div
                    className={[
                      'rounded-2xl px-3 py-3 transition hover:bg-slate-50',
                      notification.readAt ? '' : 'bg-[color:var(--brand-soft)]'
                    ].join(' ')}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {notification.title}
                      </p>
                      <span className="shrink-0 text-xs text-[color:var(--text-muted)]">
                        {formatRelativeTime(notification.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-[color:var(--text-muted)]">
                      {notification.message}
                    </p>
                  </div>
                );

                return notification.actionUrl ? (
                  <Link
                    key={notification.id}
                    href={notification.actionUrl}
                    onClick={() => {
                      void markRead(notification);
                      setOpen(false);
                    }}
                    className="block no-underline"
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => {
                      void markRead(notification);
                    }}
                    className="block w-full text-left"
                  >
                    {content}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
