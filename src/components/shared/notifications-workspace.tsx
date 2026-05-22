'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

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
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

type FilterStatus = 'all' | 'unread' | 'read';

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));

type NotificationsWorkspaceProps = {
  initialData?: NotificationsResponse | null;
};

export function NotificationsWorkspace({ initialData }: NotificationsWorkspaceProps) {
  const [status, setStatus] = useState<FilterStatus>('all');
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState<NotificationsResponse | null>(initialData ?? null);
  const [skipInitialLoad, setSkipInitialLoad] = useState(Boolean(initialData));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadNotifications = useCallback((nextStatus = status, nextPage = page) => {
    startTransition(async () => {
      setError(null);
      try {
        const nextResponse = await requestJson<NotificationsResponse>(
          `/api/tenant/notifications?status=${nextStatus}&page=${nextPage}&pageSize=10`
        );
        setResponse(nextResponse);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load notifications');
      }
    });
  }, [page, startTransition, status]);

  useEffect(() => {
    if (skipInitialLoad && status === 'all' && page === 1) {
      setSkipInitialLoad(false);
      return;
    }

    loadNotifications(status, page);
  }, [loadNotifications, page, skipInitialLoad, status]);

  const markRead = (notificationId: string) => {
    startTransition(async () => {
      await requestJson(`/api/tenant/notifications/${notificationId}/read`, {
        method: 'PATCH'
      }).catch(() => undefined);
      loadNotifications(status, page);
    });
  };

  const markAllRead = () => {
    startTransition(async () => {
      setError(null);
      try {
        await requestJson('/api/tenant/notifications/mark-all-read', {
          method: 'PATCH'
        });
        loadNotifications(status, page);
      } catch (markError) {
        setError(markError instanceof Error ? markError.message : 'Unable to mark notifications read');
      }
    });
  };

  const notifications = response?.notifications ?? [];
  const pagination = response?.pagination;

  return (
    <div className="space-y-6">
      <SectionCard
        title="Notifications"
        description="Review workflow updates and tenant-scoped alerts assigned to you."
        actions={
          <button
            type="button"
            onClick={markAllRead}
            disabled={pending || (response?.unreadCount ?? 0) === 0}
            className="btn-secondary"
          >
            Mark all read
          </button>
        }
      >
        <div className="flex flex-wrap gap-3">
          {(['all', 'unread', 'read'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setStatus(option);
                setPage(1);
              }}
              className={option === status ? 'btn-primary' : 'btn-secondary'}
            >
              {option === 'all' ? 'All' : option === 'unread' ? 'Unread' : 'Read'}
            </button>
          ))}
        </div>

        <div className="mt-6 overflow-hidden rounded-[1.5rem] border border-[color:var(--border)] bg-white">
          {notifications.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No notifications found.
            </div>
          ) : (
            notifications.map((notification) => {
              const row = (
                <div
                  className={[
                    'flex w-full flex-col gap-4 border-t border-[color:var(--border)] px-5 py-4 md:flex-row md:items-start md:justify-between',
                    notification.readAt ? 'bg-white' : 'bg-[color:var(--brand-soft)]'
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-sm font-semibold text-slate-900">
                        {notification.title}
                      </p>
                      {!notification.readAt ? (
                        <span className="status-pill-brand">Unread</span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                      {notification.message}
                    </p>
                    <p className="mt-2 text-xs text-[color:var(--text-soft)]">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>
                  {!notification.readAt ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        markRead(notification.id);
                      }}
                      className="btn-secondary w-fit !rounded-full !px-4 !py-2"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              );

              return notification.actionUrl ? (
                <Link
                  key={notification.id}
                  href={notification.actionUrl}
                  onClick={() => markRead(notification.id)}
                  className="block w-full no-underline"
                >
                  {row}
                </Link>
              ) : (
                <div key={notification.id}>{row}</div>
              );
            })
          )}
        </div>

        {pagination ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[color:var(--text-muted)]">
              Page {pagination.page} of {pagination.totalPages} · {pagination.total} notifications
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={pending || pagination.page <= 1}
                className="btn-secondary"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() =>
                  setPage((current) => Math.min(pagination.totalPages, current + 1))
                }
                disabled={pending || pagination.page >= pagination.totalPages}
                className="btn-secondary"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}

        {error ? <p className="feedback-error mt-4">{error}</p> : null}
      </SectionCard>
    </div>
  );
}


