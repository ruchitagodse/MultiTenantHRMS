'use client';

import { AnnouncementType } from '@prisma/client';
import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDateTime } from '@/shared/config/date-display';

type Attachment = {
  id: string;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  fileSizeBytes: number;
};

type AnnouncementItem = {
  id: string;
  title: string;
  subject: string;
  contentHtml: string;
  contentText: string;
  announcementType: AnnouncementType;
  status: string;
  publishAt: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  readAt?: string | null;
  bannerImageUrl: string | null;
  attachments: Attachment[];
};

type ListResponse = {
  announcements: AnnouncementItem[];
  unreadCount: number;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

type DetailResponse = {
  announcement: AnnouncementItem;
};

type EssAnnouncementsWorkspaceProps = {
  initialData: ListResponse;
  initialAnnouncementId?: string | null;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);
  const errorData = data as { error?: { message?: string } } | null;
  if (!response.ok) {
    throw new Error(errorData?.error?.message ?? 'Request failed');
  }
  return data as T;
};

const typeLabels: Record<AnnouncementType, string> = {
  general: 'General',
  hr_update: 'HR Update',
  event: 'Event',
  holiday: 'Holiday',
  policy_update: 'Policy Update',
  emergency: 'Emergency',
  custom: 'Custom'
};

function AnnouncementSpinner({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]" role="status" aria-live="polite">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EssAnnouncementsWorkspace({
  initialData,
  initialAnnouncementId
}: EssAnnouncementsWorkspaceProps) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const formatDateTime = (value: string | null) =>
    formatDisplayDateTime(value, '--', dateDisplaySettings);
  const PAGE_SIZE_OPTIONS = [10, 30, 50] as const;
  const initialPageSize = initialData.pagination.pageSize;
  const initialPage = initialData.pagination.page;
  const firstAnnouncementId = initialData.announcements[0]?.id ?? null;
  const initialSelectedId =
    initialAnnouncementId !== undefined && initialAnnouncementId !== null
      ? initialAnnouncementId
      : firstAnnouncementId;
  const [filters, setFilters] = useState({
    search: '',
    announcementType: '',
    status: 'active' as 'active' | 'expired',
    unreadOnly: false
  });
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [pageSizeMode, setPageSizeMode] = useState<'preset' | 'custom'>('preset');
  const [customPageSize, setCustomPageSize] = useState(String(initialPageSize));
  const [page, setPage] = useState(initialPage);
  const [data, setData] = useState<ListResponse>(initialData);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [drawerOpen, setDrawerOpen] = useState(Boolean(initialAnnouncementId));
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pending, startTransition] = useTransition();

  const selectedAnnouncementFromList = useMemo(
    () => data.announcements.find((item) => item.id === selectedId) ?? null,
    [data.announcements, selectedId]
  );
  const activeDetail = selectedId ? detail : null;

  const loadList = (
    targetId?: string | null,
    nextPage = page,
    nextPageSize = pageSize,
    nextStatus = filters.status
  ) => {
    setListLoading(true);
    startTransition(() => {
      void (async () => {
        try {
          setError(null);
          const query = new URLSearchParams();
        if (filters.search.trim()) {
          query.set('search', filters.search.trim());
        }
        if (filters.announcementType) {
          query.set('announcementType', filters.announcementType);
        }
        query.set('status', nextStatus);
        if (filters.unreadOnly) {
          query.set('unreadOnly', 'true');
        }
        query.set('page', String(nextPage));
        query.set('pageSize', String(nextPageSize));

        const response = await requestJson<ListResponse>(
          `/api/ess/announcements?${query.toString()}`
        );
        setData(response);
        const nextId = targetId ?? selectedId;
        if (!nextId) {
          setSelectedId(response.announcements[0]?.id ?? null);
          return;
        }
        const exists = response.announcements.some((item) => item.id === nextId);
        setSelectedId(exists ? nextId : response.announcements[0]?.id ?? null);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load announcements');
      } finally {
        setListLoading(false);
      }
      })();
    });
  };

  const loadDetail = (announcementId: string) => {
    setDetailLoading(true);
    startTransition(() => {
      void (async () => {
        try {
          setError(null);
          const response = await requestJson<DetailResponse>(
          `/api/ess/announcements/${announcementId}`
        );
        setDetail(response);
      } catch (detailError) {
        setDetail(null);
        setError(
          detailError instanceof Error ? detailError.message : 'Unable to load announcement detail'
        );
      } finally {
        setDetailLoading(false);
      }
      })();
    });
  };

  const markRead = (announcementId: string) => {
    startTransition(() => {
      void (async () => {
        try {
          await requestJson(`/api/ess/announcements/${announcementId}/read`, {
            method: 'PATCH'
          });
          loadList(announcementId);
        } catch (readError) {
          setError(readError instanceof Error ? readError.message : 'Unable to mark as read');
        }
      })();
    });
  };

  const openAnnouncement = (item: AnnouncementItem) => {
    setSelectedId(item.id);
    setDrawerOpen(true);
    if (!item.readAt) {
      markRead(item.id);
    }
  };

  useEffect(() => {
    if (!selectedId) {
      return;
    }
    loadDetail(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (page === initialData.pagination.page && pageSize === initialData.pagination.pageSize) {
      return;
    }
    loadList(undefined, page, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const applyPageSize = (nextSize: number) => {
    const sanitized = Math.min(1000, Math.max(1, Number.isFinite(nextSize) ? nextSize : 10));
    setPageSize(sanitized);
    setCustomPageSize(String(sanitized));
    setPage(1);
  };

  useEffect(() => {
    if (initialAnnouncementId && selectedAnnouncementFromList && !selectedAnnouncementFromList.readAt) {
      markRead(selectedAnnouncementFromList.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAnnouncementId, selectedAnnouncementFromList?.id]);

  return (
    <div className="space-y-6">
      <SectionCard title="Announcements" description="Review employee announcements in a table and open details in a side drawer.">
        <div className="grid gap-3 md:grid-cols-4">
          <input
            className="control-input"
            placeholder="Search announcements"
            value={filters.search}
            onChange={(event) => {
              setFilters((current) => ({ ...current, search: event.target.value }));
            }}
          />
          <select
            className="control-input"
            value={filters.announcementType}
            onChange={(event) => {
              setFilters((current) => ({ ...current, announcementType: event.target.value }));
            }}
          >
            <option value="">All types</option>
            {Object.values(AnnouncementType).map((type) => (
              <option key={type} value={type}>
                {typeLabels[type]}
              </option>
            ))}
          </select>
          <select
            className="control-input"
            value={filters.status}
            onChange={(event) => {
              const status = event.target.value === 'expired' ? 'expired' : 'active';
              setFilters((current) => ({ ...current, status }));
              setPage(1);
              loadList(undefined, 1, pageSize, status);
            }}
          >
            <option value="active">Active announcements</option>
            <option value="expired">Expired announcements</option>
          </select>
          <label className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--border)] px-3">
            <input
              type="checkbox"
              checked={filters.unreadOnly}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  unreadOnly: event.target.checked
                }));
              }}
            />
            <span className="text-sm text-slate-700">Unread only</span>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                loadList(undefined, 1, pageSize);
              }}
              disabled={pending}
            >
            Search
          </button>
          <p className="text-sm text-[color:var(--text-muted)]">Unread: {data.unreadCount}</p>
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
        </div>

        <div className="relative table-shell mt-6 overflow-x-auto">
          {listLoading ? (
            <div className="absolute inset-0 z-10 flex items-start justify-center bg-white/75 pt-8 backdrop-blur-[1px]">
              <AnnouncementSpinner label="Loading announcements..." />
            </div>
          ) : null}
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Sr</th>
                <th className="px-4 py-3 font-semibold">Title</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Published</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Attachments</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.announcements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No announcements found.
                  </td>
                </tr>
              ) : (
                data.announcements.map((item, index) => (
                  <tr
                    key={item.id}
                    className={[
                      'border-t border-[color:var(--border)]',
                      selectedId === item.id ? 'bg-[color:var(--brand-soft)]' : ''
                    ].join(' ')}
                  >
                  <td className="px-4 py-4">
                    {String((data.pagination.page - 1) * data.pagination.pageSize + index + 1)}
                  </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">{item.title}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">{item.subject}</p>
                    </td>
                    <td className="px-4 py-4">
                      <span className="status-pill-brand">{typeLabels[item.announcementType]}</span>
                    </td>
                    <td className="px-4 py-4">{formatDateTime(item.publishedAt)}</td>
                    <td className="px-4 py-4">
                      {filters.status === 'expired' ? (
                        <span className="status-pill-neutral">Expired</span>
                      ) : item.readAt ? (
                        <span className="status-pill-neutral">Read</span>
                      ) : (
                        <span className="status-pill-warning">Unread</span>
                      )}
                    </td>
                    <td className="px-4 py-4">{item.attachments.length}</td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => {
                          openAnnouncement(item);
                        }}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} announcements
          </p>
          <div className="flex gap-3">
              <button
                type="button"
                className="btn-secondary"
                disabled={pending || data.pagination.page <= 1}
                onClick={() => {
                  setPage((current) => Math.max(1, current - 1));
                }}
              >
              Previous
            </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={pending || data.pagination.page >= data.pagination.totalPages}
                onClick={() => {
                  setPage((current) => Math.min(data.pagination.totalPages, current + 1));
                }}
              >
              Next
            </button>
          </div>
        </div>

        {error ? <p className="feedback-error mt-4">{error}</p> : null}
      </SectionCard>

      {drawerOpen && selectedId ? (
        <>
          <button
            type="button"
            aria-label="Close announcement drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              setDrawerOpen(false);
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Announcement detail</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {activeDetail?.announcement.title ?? 'Loading announcement'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Read full details and open attachments from this announcement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {!initialAnnouncementId && selectedId ? (
                <Link href={`/ess/announcements/${selectedId}`} className="btn-secondary">
                  Open Direct Link
                </Link>
              ) : null}
              {activeDetail && activeDetail.announcement.status === 'expired' ? (
                <span className="status-pill-neutral">Expired · Read-only</span>
              ) : activeDetail && !activeDetail.announcement.readAt ? (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    markRead(activeDetail.announcement.id);
                  }}
                  disabled={pending}
                >
                  Mark as read
                </button>
              ) : (
                <span className="status-pill-neutral">Read</span>
              )}
            </div>

            {detailLoading || !activeDetail ? (
              <div className="mt-6">
                {detailLoading ? (
                  <AnnouncementSpinner label="Loading announcement details..." />
                ) : (
                  <p className="text-sm text-[color:var(--text-muted)]">Select an announcement from the table.</p>
                )}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-[color:var(--border)] p-4">
                <div className="flex items-center gap-2">
                  <span className="status-pill-brand">
                    {typeLabels[activeDetail.announcement.announcementType]}
                  </span>
                  {activeDetail.announcement.status === 'expired' ? (
                    <span className="status-pill-neutral">Expired</span>
                  ) : null}
                  {!activeDetail.announcement.readAt ? (
                    <span className="status-pill-warning">Unread</span>
                  ) : null}
                </div>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {activeDetail.announcement.subject}
                </p>
                <p className="mt-2 text-xs text-[color:var(--text-soft)]">
                  Published: {formatDateTime(activeDetail.announcement.publishedAt)} | Expires:{' '}
                  {formatDateTime(activeDetail.announcement.expiresAt)}
                </p>
                {activeDetail.announcement.bannerImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeDetail.announcement.bannerImageUrl}
                    alt="Announcement banner"
                    className="mt-4 h-40 w-full rounded-xl object-cover"
                  />
                ) : null}
                <div
                  className="prose prose-sm mt-4 max-w-none text-[color:var(--text-muted)]"
                  dangerouslySetInnerHTML={{ __html: activeDetail.announcement.contentHtml }}
                />
                {activeDetail.announcement.attachments.length > 0 ? (
                  <div className="mt-5 space-y-2">
                    <p className="text-sm font-semibold text-slate-900">Attachments</p>
                      {activeDetail.announcement.attachments.map((attachment) => (
                        <a
                          key={attachment.id}
                          href={attachment.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                        className="block text-sm text-[color:var(--brand)]"
                      >
                        {attachment.fileName}
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>
            )}

            {error ? <p className="feedback-error mt-4">{error}</p> : null}
          </aside>
        </>
      ) : null}
    </div>
  );
}

