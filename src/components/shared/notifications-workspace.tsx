'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { PushNotificationEnabler } from '@/components/shared/push-notification-enabler';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDateTime } from '@/shared/config/date-display';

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
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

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

const formatDateTime = (value: string) => formatDisplayDateTime(value);

type NotificationsWorkspaceProps = {
  initialData?: NotificationsResponse | null;
};

export function NotificationsWorkspace({ initialData }: NotificationsWorkspaceProps) {
  const isEssMode = !initialData;
  const PAGE_SIZE_OPTIONS = [10, 30, 50] as const;
  const [status, setStatus] = useState<FilterStatus>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialData?.pagination.pageSize ?? 10);
  const [pageSizeMode, setPageSizeMode] = useState<'preset' | 'custom'>('preset');
  const [customPageSize, setCustomPageSize] = useState(
    String(initialData?.pagination.pageSize ?? 10)
  );
  const [response, setResponse] = useState<NotificationsResponse | null>(initialData ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadNotifications = useCallback((nextStatus = status, nextPage = page, nextPageSize = pageSize) => {
    startTransition(async () => {
      setError(null);
      try {
        const effectivePageSize = isEssMode ? 10 : nextPageSize;
        const nextResponse = await requestJson<NotificationsResponse>(
          '/api/tenant/notifications?status=' +
            nextStatus +
            '&page=' +
            String(nextPage) +
            '&pageSize=' +
            String(effectivePageSize)
        );
        setResponse(nextResponse);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load notifications');
      }
    });
  }, [isEssMode, page, pageSize, startTransition, status]);

  useEffect(() => {
    if (initialData && status === 'all' && page === 1) {
      return;
    }

    loadNotifications(status, page, pageSize);
  }, [initialData, loadNotifications, page, pageSize, status]);

  const markRead = (notificationId: string) => {
    startTransition(async () => {
      await requestJson(`/api/tenant/notifications/${notificationId}/read`, {
        method: 'PATCH'
      }).catch(() => undefined);
      loadNotifications(status, page, pageSize);
    });
  };

  const markAllRead = () => {
    startTransition(async () => {
      setError(null);
      try {
        await requestJson('/api/tenant/notifications/mark-all-read', {
          method: 'PATCH'
        });
        loadNotifications(status, page, pageSize);
      } catch (markError) {
        setError(markError instanceof Error ? markError.message : 'Unable to mark notifications read');
      }
    });
  };

  const notifications = response?.notifications ?? [];
  const pagination = response?.pagination;
  const applyPageSize = (nextSize: number) => {
    const sanitized = Math.min(1000, Math.max(1, Number.isFinite(nextSize) ? nextSize : 10));
    setPageSize(sanitized);
    setCustomPageSize(String(sanitized));
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Push notifications"
        description="Enable this browser or installed app to receive alerts outside the active UJustGrow tab."
      >
        <PushNotificationEnabler />
      </SectionCard>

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
          {!isEssMode ? (
            <>
              <select
                value={pageSizeMode === 'custom' ? 'custom' : String(pageSize)}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === 'custom') {
                    setPageSizeMode('custom');
                    return;
                  }
                  setPageSizeMode('preset');
                  applyPageSize(Number(value));
                }}
                className="control-input min-w-[10rem]"
                title="Rows per page"
              >
                {PAGE_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    Show {option}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </select>
              {pageSizeMode === 'custom' ? (
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={customPageSize}
                  onChange={(event) => {
                    setCustomPageSize(event.target.value);
                  }}
                  onBlur={() => {
                    applyPageSize(Number(customPageSize));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      applyPageSize(Number(customPageSize));
                    }
                  }}
                  className="control-input w-28"
                  placeholder="1-1000"
                  title="Custom rows per page"
                />
              ) : null}
            </>
          ) : null}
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
                  onClick={() => {
                    markRead(notification.id);
                  }}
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
              Page {String(pagination.page)} of {String(pagination.totalPages)} · {String(pagination.total)} notifications
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setPage((current) => Math.max(1, current - 1));
                }}
                disabled={pending || pagination.page <= 1}
                className="btn-secondary"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  setPage((current) => Math.min(pagination.totalPages, current + 1));
                }}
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


