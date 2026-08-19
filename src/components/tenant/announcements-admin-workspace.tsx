'use client';

import { AnnouncementStatus, AnnouncementType } from '@prisma/client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnnouncementRichTextEditor } from '@/components/tenant/announcement-rich-text-editor';
import { DateInputAssist } from '@/components/shared/date-input-assist';
import { SectionCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { TableLoading } from '@/components/ui/table-loading';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { formatDisplayDateTime } from '@/shared/config/date-display';

type Audience = {
  id?: string;
  audienceType:
    | 'all_employees'
    | 'department'
    | 'designation'
    | 'team'
    | 'location'
    | 'selected_employee';
  departmentId?: string | null;
  jobTitleId?: string | null;
  managerEmployeeId?: string | null;
  officeId?: string | null;
  employeeId?: string | null;
};

type Attachment = {
  id: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  createdAt: string;
};

type AnnouncementSummary = {
  id: string;
  title: string;
  subject: string;
  announcementType: AnnouncementType;
  status: AnnouncementStatus;
  isActive: boolean;
  publishAt: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  attachmentsCount: number;
  audiences: Audience[];
};

type AnnouncementDetail = AnnouncementSummary & {
  contentHtml: string;
  contentText: string;
  customTypeLabel: string | null;
  bannerImageUrl: string | null;
  attachments: Attachment[];
};

type ActivityItem = {
  id: string;
  eventType: string;
  eventLabel: string;
  actor: {
    displayName: string;
    email: string;
  };
  createdAt: string;
};

type ListResponse = {
  announcements: AnnouncementSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

type DetailResponse = {
  announcement: AnnouncementDetail;
  activities: ActivityItem[];
};

type AdminWorkspaceProps = {
  initialData: ListResponse;
};

type AnnouncementListFilters = {
  search: string;
  status: string;
  announcementType: string;
};

const parseAnnouncementListState = (
  searchParams: { get: (name: string) => string | null },
  fallbackPage: number,
  fallbackPageSize: number
) => ({
  filters: {
    search: searchParams.get('search') ?? '',
    status: searchParams.get('status') ?? '',
    announcementType: searchParams.get('announcementType') ?? ''
  },
  page: Math.max(1, Number(searchParams.get('page') ?? fallbackPage) || fallbackPage),
  pageSize: Math.min(
    50,
    Math.max(1, Number(searchParams.get('pageSize') ?? fallbackPageSize) || fallbackPageSize)
  )
});

type DepartmentOption = {
  id: string;
  name: string;
  code: string | null;
  status: 'active' | 'archived';
};

type JobTitleOption = {
  id: string;
  title: string;
  description: string | null;
  status: 'active' | 'archived';
};

type OfficeOption = {
  id: string;
  name: string;
  country: string;
  timezone: string;
  status: 'active' | 'archived';
};

type EmployeeOption = {
  id: string;
  displayName: string;
  email: string;
  departmentId?: string | null;
  designation?: string | null;
  officeId?: string | null;
  office?: string | null;
  manager?: {
    id: string;
    displayName: string;
    email: string;
  } | null;
};

type AudienceMode = 'all' | 'targeted';
type DrawerConfirmAction =
  | {
      kind: 'submit';
      mode: 'create' | 'update';
    }
  | {
      kind: 'close';
    }
  | {
      kind: 'reset';
    };

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  const isFormDataBody = init?.body instanceof FormData;

  if (!isFormDataBody) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const errorMessage =
      typeof data === 'object' && data !== null
        ? typeof (data as Record<string, unknown>).error === 'object' &&
          (data as Record<string, unknown>).error !== null &&
          typeof ((data as Record<string, unknown>).error as Record<string, unknown>).message ===
            'string'
          ? (((data as Record<string, unknown>).error as Record<string, unknown>).message as string)
          : typeof (data as Record<string, unknown>).message === 'string'
            ? ((data as Record<string, unknown>).message as string)
            : 'Request failed'
        : 'Request failed';
    throw new Error(errorMessage);
  }
  return data as T;
};

const toLocalDateTimeInput = (value: string | null) => {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  const tzOffsetMinutes = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - tzOffsetMinutes * 60_000);
  return localDate.toISOString().slice(0, 16);
};

const toIsoFromLocalInput = (value: string) => {
  if (!value.trim()) {
    return null;
  }
  return new Date(value).toISOString();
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

const statusLabels: Record<AnnouncementStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  published: 'Published',
  expired: 'Expired',
  archived: 'Archived'
};

const defaultForm = {
  title: '',
  subject: '',
  contentHtml: '',
  announcementType: 'general' as AnnouncementType,
  customTypeLabel: '',
  status: 'draft' as AnnouncementStatus,
  publishAt: '',
  expiresAt: '',
  isActive: true,
  audienceMode: 'all' as AudienceMode,
  selectedDepartmentIds: [] as string[],
  selectedJobTitleIds: [] as string[],
  selectedManagerEmployeeIds: [] as string[],
  selectedOfficeIds: [] as string[],
  selectedEmployeeIds: [] as string[]
};

const buildAudiences = (form: typeof defaultForm, employeeIds: string[]): Audience[] => {
  if (form.audienceMode === 'all') {
    return [{ audienceType: 'all_employees' }];
  }

  return employeeIds.map((employeeId) => ({
    audienceType: 'selected_employee',
    employeeId
  }));
};

const stripHtml = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

type FormValidationErrors = Partial<
  Record<
    | 'title'
    | 'subject'
    | 'contentHtml'
    | 'announcementType'
    | 'status'
    | 'customTypeLabel'
    | 'publishAt'
    | 'expiresAt'
    | 'audience'
    | 'general',
    string
  >
>;

const validateAnnouncementForm = (form: typeof defaultForm): FormValidationErrors => {
  const errors: FormValidationErrors = {};
  if (!form.title.trim()) {
    errors.title = 'Title is required.';
  }
  if (!form.subject.trim()) {
    errors.subject = 'Subject is required.';
  }
  if (!stripHtml(form.contentHtml)) {
    errors.contentHtml = 'Description/content is required.';
  }
  if (form.announcementType === 'custom' && !form.customTypeLabel.trim()) {
    errors.customTypeLabel = 'Custom type label is required when type is custom.';
  }
  if (!form.publishAt.trim()) {
    errors.publishAt = 'Publish date/time is required.';
  }
  if (!form.expiresAt.trim()) {
    errors.expiresAt = 'Expiry date/time is required.';
  }

  const publishAtIso = toIsoFromLocalInput(form.publishAt);
  const expiresAtIso = toIsoFromLocalInput(form.expiresAt);
  if (publishAtIso && expiresAtIso && new Date(expiresAtIso) <= new Date(publishAtIso)) {
    errors.expiresAt = 'Expiry date/time must be later than publish date/time.';
  }

  return errors;
};

const eyeIcon = (
  <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true">
    <path
      d="M1.7 10c1.8-3 4.8-4.8 8.3-4.8S16.5 7 18.3 10c-1.8 3-4.8 4.8-8.3 4.8S3.5 13 1.7 10Z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const spinnerIcon = (
  <svg viewBox="0 0 20 20" className="h-4 w-4 animate-spin" aria-hidden="true">
    <circle
      cx="10"
      cy="10"
      r="7"
      fill="none"
      stroke="currentColor"
      strokeOpacity="0.25"
      strokeWidth="2"
    />
    <path
      d="M10 3a7 7 0 0 1 7 7"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

type EditAction = 'publish' | 'schedule' | 'archive' | 'activate' | 'deactivate' | 'delete';

const getFocusedEditAction = (
  status: AnnouncementStatus,
  isActive: boolean
): Exclude<EditAction, 'delete'> => {
  if (!isActive) {
    return 'activate';
  }

  if (status === AnnouncementStatus.draft) {
    return 'publish';
  }

  if (status === AnnouncementStatus.scheduled) {
    return 'schedule';
  }

  if (status === AnnouncementStatus.published) {
    return 'deactivate';
  }

  if (status === AnnouncementStatus.expired) {
    return 'archive';
  }

  return 'activate';
};

export function AnnouncementsAdminWorkspace({ initialData }: AdminWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialListState = parseAnnouncementListState(
    searchParams,
    initialData.pagination.page,
    initialData.pagination.pageSize
  );
  const { settings: dateDisplaySettings, dateTimeHint } = useTenantDateTimeFormat();
  const formatDateTime = (value: string | null) =>
    formatDisplayDateTime(value, '--', dateDisplaySettings);
  const AnnouncementDateCell = ({ value }: { value: string | null }) => (
    <div className="min-w-0">
      <p className="text-sm text-slate-700">{formatDateTime(value)}</p>
      <p className="mt-1 text-xs text-[color:var(--text-muted)]">Format: {dateTimeHint}</p>
    </div>
  );
  const PAGE_SIZE_OPTIONS = [10, 25, 30, 50] as const;
  const [filters, setFilters] = useState<AnnouncementListFilters>(initialListState.filters);
  const [page, setPage] = useState(initialListState.page);
  const [pageSize, setPageSize] = useState(initialListState.pageSize);
  const [pageSizeMode, setPageSizeMode] = useState<'preset' | 'custom'>(
    PAGE_SIZE_OPTIONS.includes(initialListState.pageSize as (typeof PAGE_SIZE_OPTIONS)[number])
      ? 'preset'
      : 'custom'
  );
  const [customPageSize, setCustomPageSize] = useState(String(initialListState.pageSize));
  const [data, setData] = useState<ListResponse>(initialData);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialData.announcements[0]?.id ?? null
  );
  const [detail, setDetail] = useState<DetailResponse | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'update'>('create');
  const [detailPending, setDetailPending] = useState(false);
  const [viewPendingAnnouncementId, setViewPendingAnnouncementId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [attachments, setAttachments] = useState<FileList | null>(null);
  const [bannerImage, setBannerImage] = useState<File | null>(null);
  const [replaceAttachments, setReplaceAttachments] = useState(false);
  const [departmentOptions, setDepartmentOptions] = useState<DepartmentOption[]>([]);
  const [jobTitleOptions, setJobTitleOptions] = useState<JobTitleOption[]>([]);
  const [officeOptions, setOfficeOptions] = useState<OfficeOption[]>([]);
  const [managerOptions, setManagerOptions] = useState<EmployeeOption[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<EmployeeOption[]>([]);
  const [departmentPickerValue, setDepartmentPickerValue] = useState('');
  const [jobTitlePickerValue, setJobTitlePickerValue] = useState('');
  const [officePickerValue, setOfficePickerValue] = useState('');
  const [managerPickerValue, setManagerPickerValue] = useState('');
  const [managerSearchQuery, setManagerSearchQuery] = useState('');
  const [employeePickerValue, setEmployeePickerValue] = useState('');
  const [recipientListExpanded, setRecipientListExpanded] = useState(false);
  const [excludedEmployeeIds, setExcludedEmployeeIds] = useState<string[]>([]);
  const [drawerConfirmAction, setDrawerConfirmAction] = useState<DrawerConfirmAction | null>(null);
  const [actionConfirm, setActionConfirm] = useState<EditAction | null>(null);
  const [formErrors, setFormErrors] = useState<FormValidationErrors>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [operationLoading, setOperationLoading] = useState(false);
  const [pending, startTransition] = useTransition();
  const lastAppliedUrlQuery = useRef<string | null>(null);
  const listRequestId = useRef(0);
  const detailRequestId = useRef(0);
  const detailCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const detailReturnFocusRef = useRef<HTMLElement | null>(null);
  const formCloseButtonRef = useRef<HTMLButtonElement | null>(null);
  const formReturnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<{
          employees: EmployeeOption[];
          options: {
            departments: DepartmentOption[];
            offices: OfficeOption[];
            jobTitles: JobTitleOption[];
            managers: EmployeeOption[];
          };
        }>('/api/tenant/employees');
        setDepartmentOptions(
          response.options.departments.filter((department) => department.status === 'active')
        );
        setOfficeOptions(response.options.offices.filter((office) => office.status === 'active'));
        setJobTitleOptions(
          response.options.jobTitles.filter((jobTitle) => jobTitle.status === 'active')
        );
        setManagerOptions(response.options.managers);
        setEmployeeOptions(response.employees);
      } catch {
        setDepartmentOptions([]);
        setOfficeOptions([]);
        setJobTitleOptions([]);
        setManagerOptions([]);
        setEmployeeOptions([]);
      }
    });
  }, []);
  const focusedEditAction = detail?.announcement
    ? getFocusedEditAction(detail.announcement.status, detail.announcement.isActive)
    : null;

  const reloadList = (
    targetId?: string | null,
    filterOverrides?: AnnouncementListFilters,
    pageOverride?: number,
    pageSizeOverride?: number
  ) => {
    const requestId = ++listRequestId.current;
    setListLoading(true);
    startTransition(async () => {
      try {
        setError(null);
        const activeFilters = filterOverrides ?? filters;
        const query = new URLSearchParams();
        if (activeFilters.search.trim()) {
          query.set('search', activeFilters.search.trim());
        }
        if (activeFilters.status) {
          query.set('status', activeFilters.status);
        }
        if (activeFilters.announcementType) {
          query.set('announcementType', activeFilters.announcementType);
        }
        query.set('page', String(pageOverride ?? page));
        query.set('pageSize', String(pageSizeOverride ?? pageSize));

        const response = await requestJson<ListResponse>(
          `/api/tenant/announcements?${query.toString()}`
        );
        if (requestId !== listRequestId.current) return;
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
        if (requestId === listRequestId.current) setListLoading(false);
      }
    });
  };

  const updateListUrl = (
    nextFilters: AnnouncementListFilters,
    nextPage: number,
    nextPageSize: number
  ) => {
    const nextParams = new URLSearchParams();
    if (nextFilters.search.trim()) nextParams.set('search', nextFilters.search.trim());
    if (nextFilters.status) nextParams.set('status', nextFilters.status);
    if (nextFilters.announcementType) {
      nextParams.set('announcementType', nextFilters.announcementType);
    }
    nextParams.set('page', String(nextPage));
    nextParams.set('pageSize', String(nextPageSize));

    const nextQuery = nextParams.toString();
    lastAppliedUrlQuery.current = nextQuery;
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, { scroll: false });
  };

  const navigateList = (
    nextFilters: AnnouncementListFilters,
    nextPage: number,
    nextPageSize: number
  ) => {
    setFilters(nextFilters);
    setPage(nextPage);
    setPageSize(nextPageSize);
    setCustomPageSize(String(nextPageSize));
    updateListUrl(nextFilters, nextPage, nextPageSize);
    reloadList(undefined, nextFilters, nextPage, nextPageSize);
  };

  useEffect(() => {
    const queryString = searchParams.toString();
    if (lastAppliedUrlQuery.current === queryString) {
      return;
    }
    lastAppliedUrlQuery.current = queryString;
    const nextState = parseAnnouncementListState(
      searchParams,
      initialData.pagination.page,
      initialData.pagination.pageSize
    );
    setFilters(nextState.filters);
    setPage(nextState.page);
    setPageSize(nextState.pageSize);
    setCustomPageSize(String(nextState.pageSize));
    setPageSizeMode(
      PAGE_SIZE_OPTIONS.includes(nextState.pageSize as (typeof PAGE_SIZE_OPTIONS)[number])
        ? 'preset'
        : 'custom'
    );
    if (queryString) {
      reloadList(undefined, nextState.filters, nextState.page, nextState.pageSize);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()]);

  const applyPageSize = (nextSize: number) => {
    const sanitized = Math.min(50, Math.max(1, Number.isFinite(nextSize) ? nextSize : 10));
    navigateList(filters, 1, sanitized);
  };

  const loadDetail = (announcementId: string) => {
    const requestId = ++detailRequestId.current;
    setDetailPending(true);
    startTransition(async () => {
      try {
        setError(null);
        const response = await requestJson<DetailResponse>(
          `/api/tenant/announcements/${announcementId}`
        );
        if (requestId !== detailRequestId.current) return;
        setDetail(response);
      } catch (detailError) {
        if (requestId !== detailRequestId.current) return;
        setDetail(null);
        setError(
          detailError instanceof Error ? detailError.message : 'Unable to load announcement detail'
        );
      } finally {
        if (requestId === detailRequestId.current) {
          setDetailPending(false);
          setViewPendingAnnouncementId(null);
        }
      }
    });
  };

  const openDetail = (announcementId: string) => {
    detailReturnFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setSelectedId(announcementId);
    setDetail(null);
    setFormDrawerOpen(false);
    setDetailOpen(true);
    setViewPendingAnnouncementId(announcementId);
    loadDetail(announcementId);
  };

  const closeDetail = () => {
    setDetailOpen(false);
    detailReturnFocusRef.current?.focus();
    detailReturnFocusRef.current = null;
  };

  useEffect(() => {
    if (!detailOpen) {
      return;
    }

    detailCloseButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Esc' || event.code === 'Escape') {
        closeDetail();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
    // closeDetail intentionally uses refs only and does not need to trigger this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailOpen]);

  const closeFormDrawer = () => {
    setFormDrawerOpen(false);
    setError(null);
    setDrawerConfirmAction(null);
    formReturnFocusRef.current?.focus();
    formReturnFocusRef.current = null;
  };

  const requestCloseFormDrawer = () => {
    setDrawerConfirmAction({ kind: 'close' });
  };

  const requestResetForm = () => {
    setDrawerConfirmAction({ kind: 'reset' });
  };

  useEffect(() => {
    if (!formDrawerOpen) {
      return;
    }

    formCloseButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Esc' || event.code === 'Escape') {
        requestCloseFormDrawer();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
    // requestCloseFormDrawer only updates local state and is intentionally excluded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formDrawerOpen]);

  const requestSubmitForm = (mode: 'create' | 'update') => {
    setDrawerConfirmAction({ kind: 'submit', mode });
  };

  const confirmDrawerAction = () => {
    if (!drawerConfirmAction) {
      return;
    }

    const action = drawerConfirmAction;
    setDrawerConfirmAction(null);

    if (action.kind === 'close') {
      closeFormDrawer();
      return;
    }

    if (action.kind === 'reset') {
      resetForm();
      return;
    }

    createOrUpdate(action.mode);
  };

  const openCreateDrawer = () => {
    formReturnFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    resetForm();
    setFormMode('create');
    setFormDrawerOpen(true);
    setDetailOpen(false);
    setFormErrors({});
    setError(null);
    setStatusMessage(null);
  };

  const resetForm = () => {
    setForm(defaultForm);
    setFormErrors({});
    setAttachments(null);
    setBannerImage(null);
    setReplaceAttachments(false);
    setExcludedEmployeeIds([]);
    setDepartmentPickerValue('');
    setJobTitlePickerValue('');
    setOfficePickerValue('');
    setManagerPickerValue('');
    setManagerSearchQuery('');
    setEmployeePickerValue('');
    setRecipientListExpanded(false);
  };

  const createOrUpdate = (mode: 'create' | 'update') => {
    setOperationLoading(true);
    startTransition(async () => {
      setError(null);
      setStatusMessage(null);
      setFormErrors({});
      try {
        const validationErrors = validateAnnouncementForm(form);
        const audiences = buildAudiences(form, resolvedAudienceEmployeeRows.map((employee) => employee.id));
        if (audiences.length === 0) {
          validationErrors.audience = 'At least one audience target is required.';
        }
        if (Object.keys(validationErrors).length > 0) {
          setFormErrors(validationErrors);
          setError('Please fix the highlighted fields.');
          return;
        }

        const formData = new FormData();
        formData.set('title', form.title);
        formData.set('subject', form.subject);
        formData.set('contentHtml', form.contentHtml);
        formData.set('announcementType', form.announcementType);
        formData.set('status', form.status);
        formData.set('isActive', String(form.isActive));
        formData.set('audiences', JSON.stringify(audiences));
        if (form.customTypeLabel.trim()) {
          formData.set('customTypeLabel', form.customTypeLabel.trim());
        }
        const publishAtIso = toIsoFromLocalInput(form.publishAt);
        const expiresAtIso = toIsoFromLocalInput(form.expiresAt);
        if (publishAtIso) {
          formData.set('publishAt', publishAtIso);
        }
        if (expiresAtIso) {
          formData.set('expiresAt', expiresAtIso);
        }
        if (attachments) {
          Array.from(attachments).forEach((file) => {
            formData.append('attachments[]', file);
          });
        }
        if (bannerImage) {
          formData.set('bannerImage', bannerImage);
        }
        if (mode === 'update') {
          formData.set('replaceAttachments', String(replaceAttachments));
        }

        if (mode === 'create') {
          const response = await requestJson<{ announcement: AnnouncementSummary }>(
            '/api/tenant/announcements',
            {
              method: 'POST',
              body: formData
            }
          );
          setStatusMessage('Announcement created.');
          setFormErrors({});
          resetForm();
          setFormMode('create');
          setFormDrawerOpen(false);
          reloadList(response.announcement.id);
          return;
        }

        if (!selectedId) {
          throw new Error('Select an announcement before updating.');
        }
        const response = await requestJson<{ announcement: AnnouncementSummary }>(
          `/api/tenant/announcements/${selectedId}`,
          {
            method: 'PATCH',
            body: formData
          }
        );
        setStatusMessage('Announcement updated.');
        setFormErrors({});
        setFormDrawerOpen(false);
        reloadList(response.announcement.id);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to save announcement');
      } finally {
        setOperationLoading(false);
      }
    });
  };

  const runAction = (
    action: 'publish' | 'schedule' | 'archive' | 'activate' | 'deactivate' | 'delete'
  ) => {
    if (!selectedId) {
      setError('Select an announcement first.');
      return;
    }
    setOperationLoading(true);
    startTransition(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        if (action === 'publish') {
          await requestJson(`/api/tenant/announcements/${selectedId}/publish`, {
            method: 'POST'
          });
          setStatusMessage('Announcement published.');
          reloadList(selectedId);
          return;
        }
        if (action === 'schedule') {
          const publishAtIso = toIsoFromLocalInput(form.publishAt);
          if (!publishAtIso) {
            throw new Error('Set publish date/time before scheduling.');
          }
          await requestJson(`/api/tenant/announcements/${selectedId}/schedule`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              publishAt: publishAtIso,
              expiresAt: toIsoFromLocalInput(form.expiresAt)
            })
          });
          setStatusMessage('Announcement scheduled.');
          reloadList(selectedId);
          return;
        }
        if (action === 'archive') {
          await requestJson(`/api/tenant/announcements/${selectedId}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status: 'archived' })
          });
          setStatusMessage('Announcement archived.');
          reloadList(selectedId);
          return;
        }
        if (action === 'activate' || action === 'deactivate') {
          await requestJson(`/api/tenant/announcements/${selectedId}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              status: 'draft',
              isActive: action === 'activate'
            })
          });
          setStatusMessage(
            action === 'activate' ? 'Announcement activated.' : 'Announcement deactivated.'
          );
          reloadList(selectedId);
          return;
        }
        await requestJson(`/api/tenant/announcements/${selectedId}`, {
          method: 'DELETE'
        });
        setStatusMessage('Announcement deleted.');
        setDetailOpen(false);
        setDetail(null);
        reloadList(null);
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Unable to apply action');
      } finally {
        setOperationLoading(false);
      }
    });
  };

  const requestActionConfirmation = (action: EditAction) => {
    if (!selectedId) {
      setError('Select an announcement first.');
      return;
    }
    setActionConfirm(action);
  };

  const confirmAction = () => {
    if (!actionConfirm) {
      return;
    }
    const action = actionConfirm;
    setActionConfirm(null);
    runAction(action);
  };

  const loadIntoForm = () => {
    if (!detail?.announcement) {
      return;
    }
    const item = detail.announcement;
    formReturnFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const audienceByType = {
      department: [] as string[],
      designation: [] as string[],
      team: [] as string[],
      location: [] as string[],
      selected_employee: [] as string[]
    };
    let audienceMode: AudienceMode = 'targeted';

    item.audiences.forEach((audience) => {
      if (audience.audienceType === 'all_employees') {
        audienceMode = 'all';
      } else if (audience.audienceType === 'department' && audience.departmentId) {
        audienceByType.department.push(audience.departmentId);
      } else if (audience.audienceType === 'designation' && audience.jobTitleId) {
        audienceByType.designation.push(audience.jobTitleId);
      } else if (audience.audienceType === 'team' && audience.managerEmployeeId) {
        audienceByType.team.push(audience.managerEmployeeId);
      } else if (audience.audienceType === 'location' && audience.officeId) {
        audienceByType.location.push(audience.officeId);
      } else if (audience.audienceType === 'selected_employee' && audience.employeeId) {
        audienceByType.selected_employee.push(audience.employeeId);
      }
    });

    setForm({
      title: item.title,
      subject: item.subject,
      contentHtml: item.contentHtml,
      announcementType: item.announcementType,
      customTypeLabel: item.customTypeLabel ?? '',
      status: item.status,
      publishAt: toLocalDateTimeInput(item.publishAt),
      expiresAt: toLocalDateTimeInput(item.expiresAt),
      isActive: item.isActive,
      audienceMode,
      selectedDepartmentIds: audienceByType.department,
      selectedJobTitleIds: audienceByType.designation,
      selectedManagerEmployeeIds: audienceByType.team,
      selectedOfficeIds: audienceByType.location,
      selectedEmployeeIds: audienceByType.selected_employee
    });
    setReplaceAttachments(false);
    setAttachments(null);
    setBannerImage(null);
    setDepartmentPickerValue('');
    setJobTitlePickerValue('');
    setOfficePickerValue('');
    setManagerPickerValue('');
    setManagerSearchQuery('');
    setEmployeePickerValue('');
    setExcludedEmployeeIds([]);
    setRecipientListExpanded(false);
    setFormErrors({});
    setFormMode('update');
    setFormDrawerOpen(true);
    setDetailOpen(false);
    setStatusMessage('Loaded announcement data into form.');
  };

  const selectedDepartmentOptions = departmentOptions.filter((department) =>
    form.selectedDepartmentIds.includes(department.id)
  );
  const hasDepartmentScope = form.selectedDepartmentIds.length > 0;
  const departmentFilteredEmployees = useMemo(() => {
    if (!hasDepartmentScope) {
      return employeeOptions;
    }
    const selectedDepartmentIdSet = new Set(form.selectedDepartmentIds);
    return employeeOptions.filter(
      (employee) => employee.departmentId && selectedDepartmentIdSet.has(employee.departmentId)
    );
  }, [employeeOptions, form.selectedDepartmentIds, hasDepartmentScope]);
  const availableManagerOptions = useMemo(() => {
    if (!hasDepartmentScope) {
      return managerOptions;
    }
    const employeeIdSet = new Set(departmentFilteredEmployees.map((employee) => employee.id));
    return managerOptions.filter((manager) => employeeIdSet.has(manager.id));
  }, [managerOptions, departmentFilteredEmployees, hasDepartmentScope]);
  const availableEmployeeOptions = departmentFilteredEmployees;
  const availableJobTitleOptions = useMemo(() => {
    if (!hasDepartmentScope) {
      return jobTitleOptions;
    }
    const designationSet = new Set(
      departmentFilteredEmployees
        .map((employee) => employee.designation?.trim())
        .filter((designation): designation is string => Boolean(designation))
    );
    return jobTitleOptions.filter((jobTitle) => designationSet.has(jobTitle.title));
  }, [jobTitleOptions, departmentFilteredEmployees, hasDepartmentScope]);
  const availableOfficeOptions = useMemo(() => {
    if (!hasDepartmentScope) {
      return officeOptions;
    }
    const officeSet = new Set(
      departmentFilteredEmployees
        .map((employee) => employee.office?.trim())
        .filter((office): office is string => Boolean(office))
    );
    return officeOptions.filter((office) => officeSet.has(office.name));
  }, [officeOptions, departmentFilteredEmployees, hasDepartmentScope]);

  useEffect(() => {
    setForm((current) => {
      const allowedJobTitleIds = new Set(availableJobTitleOptions.map((jobTitle) => jobTitle.id));
      const allowedManagerIds = new Set(availableManagerOptions.map((manager) => manager.id));
      const allowedOfficeIds = new Set(availableOfficeOptions.map((office) => office.id));
      const allowedEmployeeIds = new Set(availableEmployeeOptions.map((employee) => employee.id));

      const selectedJobTitleIds = current.selectedJobTitleIds.filter((id) =>
        allowedJobTitleIds.has(id)
      );
      const selectedManagerEmployeeIds = current.selectedManagerEmployeeIds.filter((id) =>
        allowedManagerIds.has(id)
      );
      const selectedOfficeIds = current.selectedOfficeIds.filter((id) => allowedOfficeIds.has(id));
      const selectedEmployeeIds = current.selectedEmployeeIds.filter((id) =>
        allowedEmployeeIds.has(id)
      );

      const unchanged =
        selectedJobTitleIds.length === current.selectedJobTitleIds.length &&
        selectedManagerEmployeeIds.length === current.selectedManagerEmployeeIds.length &&
        selectedOfficeIds.length === current.selectedOfficeIds.length &&
        selectedEmployeeIds.length === current.selectedEmployeeIds.length;

      if (unchanged) {
        return current;
      }

      return {
        ...current,
        selectedJobTitleIds,
        selectedManagerEmployeeIds,
        selectedOfficeIds,
        selectedEmployeeIds
      };
    });

    setJobTitlePickerValue((current) =>
      current && !availableJobTitleOptions.some((jobTitle) => jobTitle.id === current) ? '' : current
    );
    setManagerPickerValue((current) =>
      current && !availableManagerOptions.some((manager) => manager.id === current) ? '' : current
    );
    setOfficePickerValue((current) =>
      current && !availableOfficeOptions.some((office) => office.id === current) ? '' : current
    );
    setEmployeePickerValue((current) =>
      current && !availableEmployeeOptions.some((employee) => employee.id === current) ? '' : current
    );
  }, [
    availableEmployeeOptions,
    availableJobTitleOptions,
    availableManagerOptions,
    availableOfficeOptions
  ]);

  const selectedJobTitleOptions = availableJobTitleOptions.filter((jobTitle) =>
    form.selectedJobTitleIds.includes(jobTitle.id)
  );
  const selectedOfficeOptions = availableOfficeOptions.filter((office) =>
    form.selectedOfficeIds.includes(office.id)
  );
  const selectedManagerOptions = availableManagerOptions.filter((manager) =>
    form.selectedManagerEmployeeIds.includes(manager.id)
  );
  const selectedEmployeeOptionRows = availableEmployeeOptions.filter((employee) =>
    form.selectedEmployeeIds.includes(employee.id)
  );
  const filteredManagerOptions = useMemo(() => {
    const search = managerSearchQuery.trim().toLowerCase();
    if (!search) {
      return availableManagerOptions;
    }
    return availableManagerOptions.filter((manager) => {
      const displayName = manager.displayName.toLowerCase();
      const email = manager.email.toLowerCase();
      return displayName.includes(search) || email.includes(search);
    });
  }, [availableManagerOptions, managerSearchQuery]);
  const resolvedAudienceEmployeeRows = useMemo(() => {
    if (form.audienceMode === 'all') {
      return employeeOptions;
    }

    const preview = new Map<string, EmployeeOption>();
    const selectedDepartmentIdSet = new Set(form.selectedDepartmentIds);
    const selectedJobTitleLabelSet = new Set(
      form.selectedJobTitleIds
        .map(
          (jobTitleId) =>
            availableJobTitleOptions.find((jobTitle) => jobTitle.id === jobTitleId)?.title
        )
        .filter((value): value is string => Boolean(value))
    );
    const selectedManagerIdSet = new Set(form.selectedManagerEmployeeIds);
    const selectedOfficeIdSet = new Set(form.selectedOfficeIds);
    const selectedEmployeeIdSet = new Set(form.selectedEmployeeIds);

    employeeOptions.forEach((employee) => {
      const matchesDepartment =
        selectedDepartmentIdSet.size > 0 &&
        Boolean(employee.departmentId) &&
        selectedDepartmentIdSet.has(employee.departmentId ?? '');
      const matchesJobTitle =
        selectedJobTitleLabelSet.size > 0 &&
        Boolean(employee.designation?.trim()) &&
        selectedJobTitleLabelSet.has(employee.designation?.trim() ?? '');
      const matchesManager =
        selectedManagerIdSet.size > 0 &&
        Boolean(employee.manager?.id) &&
        selectedManagerIdSet.has(employee.manager?.id ?? '');
      const matchesOffice =
        selectedOfficeIdSet.size > 0 &&
        (Boolean(employee.officeId) && selectedOfficeIdSet.has(employee.officeId ?? '')) ||
        (Boolean(employee.office?.trim()) &&
          availableOfficeOptions.some(
            (office) => selectedOfficeIdSet.has(office.id) && office.name === employee.office?.trim()
          ));
      const matchesSelectedEmployee = selectedEmployeeIdSet.has(employee.id);

      if (
        matchesDepartment ||
        matchesJobTitle ||
        matchesManager ||
        matchesOffice ||
        matchesSelectedEmployee
      ) {
        preview.set(employee.id, employee);
      }
    });

    return Array.from(preview.values()).filter(
      (employee) => !excludedEmployeeIds.includes(employee.id)
    );
  }, [
    availableJobTitleOptions,
    availableOfficeOptions,
    employeeOptions,
    excludedEmployeeIds,
    form.audienceMode,
    form.selectedDepartmentIds,
    form.selectedEmployeeIds,
    form.selectedJobTitleIds,
    form.selectedManagerEmployeeIds,
    form.selectedOfficeIds
  ]);
  const previewEmployeeRows = resolvedAudienceEmployeeRows.slice(0, 6);
  const hasMorePreviewEmployees = resolvedAudienceEmployeeRows.length > 6;
  const selectedAudienceCounts = {
    departments: form.selectedDepartmentIds.length,
    jobTitles: form.selectedJobTitleIds.length,
    managers: form.selectedManagerEmployeeIds.length,
    offices: form.selectedOfficeIds.length,
    employees: form.selectedEmployeeIds.length
  };
  const estimatedAudienceLabel =
    form.audienceMode === 'all'
      ? `${String(employeeOptions.length)} employee${employeeOptions.length === 1 ? '' : 's'}`
      : `${String(resolvedAudienceEmployeeRows.length)} employee${
          resolvedAudienceEmployeeRows.length === 1 ? '' : 's'
        }`;
  const removeResolvedRecipient = (employeeId: string) => {
    if (form.audienceMode === 'all') {
      return;
    }

    setExcludedEmployeeIds((current) =>
      current.includes(employeeId) ? current : [...current, employeeId]
    );
    setForm((current) => ({
      ...current,
      selectedEmployeeIds: current.selectedEmployeeIds.filter((id) => id !== employeeId)
    }));
    setRecipientListExpanded(true);
  };
  const fieldClass = (baseClassName: string, hasError: boolean) =>
    hasError ? `${baseClassName} !border-red-500 !ring-1 !ring-red-200` : baseClassName;
  const pressableButtonClass = 'active:scale-[0.98] active:brightness-95 transition-transform';

  return (
    <div className="space-y-6">
      <SectionCard
        title="Announcement List"
        description="Search and filter announcements. Click View to open details in a side drawer."
        actions={
            <button
              type="button"
              className={`btn-primary ${pressableButtonClass}`}
              onClick={() => {
                openCreateDrawer();
              }}
              disabled={pending || listLoading || operationLoading}
            >
            Add Announcement
          </button>
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <label htmlFor="announcement-search" className="sr-only">
            Search announcements
          </label>
          <input
            id="announcement-search"
            value={filters.search}
            onChange={(event) => {
              setFilters((current) => ({ ...current, search: event.target.value }));
            }}
            placeholder="Search title, subject, content"
            className="control-input"
          />
          <label htmlFor="announcement-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="announcement-status-filter"
            value={filters.status}
            onChange={(event) => {
              setFilters((current) => ({ ...current, status: event.target.value }));
            }}
            className="control-input"
          >
            <option value="">All statuses</option>
            {Object.values(AnnouncementStatus).map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
          <label htmlFor="announcement-type-filter" className="sr-only">
            Filter by announcement type
          </label>
          <select
            id="announcement-type-filter"
            value={filters.announcementType}
            onChange={(event) => {
              setFilters((current) => ({ ...current, announcementType: event.target.value }));
            }}
            className="control-input"
          >
            <option value="">All types</option>
            {Object.values(AnnouncementType).map((type) => (
              <option key={type} value={type}>
                {typeLabels[type]}
              </option>
            ))}
          </select>
          <label htmlFor="announcement-page-size" className="sr-only">
            Rows per page
          </label>
          <select
            id="announcement-page-size"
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
            className="control-input"
            title="Rows per page"
            disabled={listLoading}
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
              id="announcement-custom-page-size"
              type="number"
              min={1}
              max={50}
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
              className="control-input"
              placeholder="1-50"
              title="Custom rows per page"
              aria-label="Custom rows per page"
              disabled={listLoading}
            />
          ) : null}
        </div>

        <div className="mt-3 flex gap-3">
          <button
            type="button"
            onClick={() => {
              navigateList(filters, 1, pageSize);
            }}
            className={`btn-secondary ${pressableButtonClass}`}
            disabled={listLoading}
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => {
              const clearedFilters = {
                search: '',
                status: '',
                announcementType: ''
              };
              navigateList(clearedFilters, 1, pageSize);
            }}
            className={`btn-secondary ${pressableButtonClass}`}
            disabled={listLoading}
          >
            Reset Filters
          </button>
        </div>

        <div className="table-shell mt-6">
          <div className="table-grid-header sticky top-0 z-20 bg-white lg:grid-cols-[0.35fr_1.4fr_0.8fr_0.7fr_0.9fr_0.9fr_0.7fr_0.55fr]">
            <span>#</span>
            <span>Announcement</span>
            <span>Type</span>
            <span>Status</span>
            <span>Publish date</span>
            <span>Expiry date</span>
            <span>Active</span>
            <span>View</span>
          </div>
          <div className="relative max-h-[68vh] overflow-y-auto" aria-busy={listLoading}>
            {data.announcements.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No announcements found.
              </div>
            ) : (
              data.announcements.map((item, itemIndex) => (
                <div
                  key={item.id}
                  className={[
                    'table-grid-row items-start lg:grid-cols-[0.35fr_1.4fr_0.8fr_0.7fr_0.9fr_0.9fr_0.7fr_0.55fr]',
                    selectedId === item.id ? 'bg-[color:var(--brand-soft)]' : ''
                  ].join(' ')}
                >
                  <div className="text-sm text-[color:var(--text-muted)]">
                    {(data.pagination.page - 1) * data.pagination.pageSize + itemIndex + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-1 line-clamp-1 text-sm text-[color:var(--text-muted)]">{item.subject}</p>
                  </div>
                  <span className="status-pill-brand">{typeLabels[item.announcementType]}</span>
                  <span className="status-pill-neutral">{statusLabels[item.status]}</span>
                  <AnnouncementDateCell value={item.publishAt} />
                  <AnnouncementDateCell value={item.expiresAt} />
                  <span className={item.isActive ? 'status-pill-success' : 'status-pill-warning'}>
                    {item.isActive ? 'Yes' : 'No'}
                  </span>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        openDetail(item.id);
                      }}
                      disabled={listLoading || viewPendingAnnouncementId === item.id}
                      className={[
                        'btn-secondary !rounded-full !px-3 !py-2',
                        pressableButtonClass,
                        selectedId === item.id && detailOpen ? '!border-[color:var(--brand)] !text-[color:var(--brand)]' : ''
                      ].join(' ')}
                      aria-pressed={selectedId === item.id && detailOpen}
                      aria-label={`Open announcement detail for ${item.title}`}
                    >
                      {viewPendingAnnouncementId === item.id ? spinnerIcon : eyeIcon}
                    </button>
                  </div>
                </div>
              ))
            )}
            <TableLoading pending={listLoading} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Page {String(data.pagination.page)} of {String(data.pagination.totalPages)} ·{' '}
            {String(data.pagination.total)} announcements
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                navigateList(filters, Math.max(1, data.pagination.page - 1), pageSize);
              }}
              disabled={listLoading || data.pagination.page <= 1}
              aria-label="Go to previous announcements page"
              className={`btn-secondary ${pressableButtonClass}`}
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => {
                navigateList(
                  filters,
                  Math.min(data.pagination.totalPages, data.pagination.page + 1),
                  pageSize
                );
              }}
              disabled={listLoading || data.pagination.page >= data.pagination.totalPages}
              aria-label="Go to next announcements page"
              className={`btn-secondary ${pressableButtonClass}`}
            >
              Next
            </button>
          </div>
        </div>
      </SectionCard>

      {formDrawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close announcement form drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              requestCloseFormDrawer();
            }}
          />
          <aside
            className="app-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={formMode === 'create' ? 'Add announcement' : 'Edit announcement'}
            aria-busy={operationLoading}
            tabIndex={-1}
          >
            <TableLoading pending={operationLoading} />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Announcement form</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {formMode === 'create' ? 'Add announcement' : 'Edit announcement'}
                </h2>
              </div>
              <button
                ref={formCloseButtonRef}
                type="button"
                className={`btn-secondary ${pressableButtonClass}`}
                onClick={() => {
                  requestCloseFormDrawer();
                }}
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={`btn-primary ${pressableButtonClass}`}
                onClick={() => {
                  requestSubmitForm('create');
                }}
                disabled={pending || operationLoading}
              >
                Create
              </button>
              <button
                type="button"
                className={`btn-secondary ${pressableButtonClass}`}
                onClick={() => {
                  requestSubmitForm('update');
                }}
                disabled={!selectedId || pending || operationLoading}
              >
                Update Selected
              </button>
              <button
                type="button"
                className={`btn-secondary ${pressableButtonClass}`}
                onClick={() => {
                  requestResetForm();
                }}
                disabled={pending || operationLoading}
              >
                Reset Form
              </button>
            </div>

            {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
            {error ? <p className="feedback-error mt-4">{error}</p> : null}

            <div className="mt-6 grid gap-3">
          <input
            className={fieldClass('control-input', Boolean(formErrors.title))}
            placeholder="Title"
            value={form.title}
            required
            onChange={(event) => {
              setForm((current) => ({ ...current, title: event.target.value }));
            }}
          />
          {formErrors.title ? <p className="text-xs text-red-600">{formErrors.title}</p> : null}
          <input
            className={fieldClass('control-input', Boolean(formErrors.subject))}
            placeholder="Subject"
            value={form.subject}
            required
            onChange={(event) => {
              setForm((current) => ({ ...current, subject: event.target.value }));
            }}
          />
          {formErrors.subject ? <p className="text-xs text-red-600">{formErrors.subject}</p> : null}
          <AnnouncementRichTextEditor
            label="Body"
            value={form.contentHtml}
            placeholder="Write the announcement body here."
            helperText="Use bold, italic, and size controls to format the body."
            errorText={formErrors.contentHtml ?? null}
            onChange={(nextValue) => {
              setForm((current) => ({ ...current, contentHtml: nextValue }));
            }}
          />
          <div className="grid gap-3 md:grid-cols-3">
            <select
              className={fieldClass('control-input', Boolean(formErrors.announcementType))}
              value={form.announcementType}
              onChange={(event) => {
                setForm((current) => ({
                  ...current,
                  announcementType: event.target.value as AnnouncementType
                }));
              }}
            >
              {Object.values(AnnouncementType).map((type) => (
                <option key={type} value={type}>
                  {typeLabels[type]}
                </option>
              ))}
            </select>
            <select
              className={fieldClass('control-input', Boolean(formErrors.status))}
              value={form.status}
              onChange={(event) => {
                setForm((current) => ({
                  ...current,
                  status: event.target.value as AnnouncementStatus
                }));
              }}
            >
              {Object.values(AnnouncementStatus).map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--border)] px-3">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => {
                  setForm((current) => ({ ...current, isActive: event.target.checked }));
                }}
              />
              <span className="text-sm text-slate-700">Active</span>
            </label>
          </div>
          {formErrors.announcementType ? (
            <p className="text-xs text-red-600">{formErrors.announcementType}</p>
          ) : null}
          {formErrors.status ? <p className="text-xs text-red-600">{formErrors.status}</p> : null}

          {form.announcementType === 'custom' ? (
            <div className="space-y-1">
              <input
                className={fieldClass('control-input', Boolean(formErrors.customTypeLabel))}
                placeholder="Custom type label"
                value={form.customTypeLabel}
                onChange={(event) => {
                  setForm((current) => ({ ...current, customTypeLabel: event.target.value }));
                }}
              />
              {formErrors.customTypeLabel ? (
                <p className="text-xs text-red-600">{formErrors.customTypeLabel}</p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm text-[color:var(--text-muted)]">
              Publish date
              <input
                type="datetime-local"
                className={fieldClass('control-input mt-1', Boolean(formErrors.publishAt))}
                value={form.publishAt}
                onChange={(event) => {
                  setForm((current) => ({ ...current, publishAt: event.target.value }));
                }}
                placeholder={dateTimeHint}
              />
              <DateInputAssist
                mode="datetime"
                value={form.publishAt}
                settings={dateDisplaySettings}
              />
              {formErrors.publishAt ? <p className="text-xs text-red-600 mt-1">{formErrors.publishAt}</p> : null}
            </label>
            <label className="text-sm text-[color:var(--text-muted)]">
              Expiry date
              <input
                type="datetime-local"
                className={fieldClass('control-input mt-1', Boolean(formErrors.expiresAt))}
                value={form.expiresAt}
                onChange={(event) => {
                  setForm((current) => ({ ...current, expiresAt: event.target.value }));
                }}
                placeholder={dateTimeHint}
              />
              <DateInputAssist
                mode="datetime"
                value={form.expiresAt}
                settings={dateDisplaySettings}
              />
              {formErrors.expiresAt ? <p className="text-xs text-red-600 mt-1">{formErrors.expiresAt}</p> : null}
            </label>
          </div>

            <div className={fieldClass('rounded-2xl border border-[color:var(--border)] p-4', Boolean(formErrors.audience))}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Audience Targets</p>
                  <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                    Pick one audience mode first. The recipient preview below shows who will actually receive it.
                  </p>
                </div>
                {formErrors.audience ? <p className="text-xs text-red-600">{formErrors.audience}</p> : null}
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition ${form.audienceMode === 'all' ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)]' : 'border-[color:var(--border)] bg-white'}`}>
                  <input
                    type="radio"
                    name="audience-mode"
                    checked={form.audienceMode === 'all'}
                    onChange={() => {
                      setForm((current) => ({ ...current, audienceMode: 'all' }));
                    }}
                  />
                  <span className="text-slate-800">All employees</span>
                </label>
                <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-sm transition ${form.audienceMode === 'targeted' ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)]' : 'border-[color:var(--border)] bg-white'}`}>
                  <input
                    type="radio"
                    name="audience-mode"
                    checked={form.audienceMode === 'targeted'}
                    onChange={() => {
                      setForm((current) => ({ ...current, audienceMode: 'targeted' }));
                    }}
                  />
                  <span className="text-slate-800">Specific groups or employees</span>
                </label>
              </div>
              <p className="mt-3 text-xs text-[color:var(--text-soft)]">
                {form.audienceMode === 'all'
                  ? 'This announcement will be sent to every active employee. Targeted selections are paused while this mode is active.'
                  : 'Use the selectors below to build the recipient list. The preview will show the matched employees at the end.'}
              </p>

              <fieldset
                disabled={form.audienceMode === 'all'}
                className={
                  form.audienceMode === 'all'
                    ? 'mt-4 cursor-not-allowed opacity-60'
                    : 'mt-4'
                }
              >
                <div className="grid gap-3">
                  <div className="space-y-2">
                    <label className="text-sm text-[color:var(--text-muted)]">
                      Departments
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="control-input"
                        value={departmentPickerValue}
                        onChange={(event) => {
                          const nextId = event.target.value;
                          setDepartmentPickerValue(nextId);
                          if (!nextId) {
                            return;
                          }
                          setForm((current) => {
                            if (current.audienceMode === 'all') {
                              return { ...current, audienceMode: 'targeted', selectedDepartmentIds: [...current.selectedDepartmentIds, nextId] };
                            }
                            if (current.selectedDepartmentIds.includes(nextId)) {
                              return current;
                            }
                            return {
                              ...current,
                              audienceMode: 'targeted',
                              selectedDepartmentIds: [...current.selectedDepartmentIds, nextId]
                            };
                          });
                          setDepartmentPickerValue('');
                        }}
                      >
                        <option value="">Select department</option>
                        {departmentOptions.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                            {department.code ? ` (${department.code})` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-2"
                        onClick={() => {
                          setForm((current) => ({
                            ...current,
                            selectedDepartmentIds: []
                          }));
                        }}
                      >
                        Clear
                      </button>
                    </div>
                    {selectedDepartmentOptions.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedDepartmentOptions.map((department) => (
                          <button
                            key={department.id}
                            type="button"
                            className="status-pill-brand"
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                selectedDepartmentIds: current.selectedDepartmentIds.filter(
                                  (id) => id !== department.id
                                )
                              }));
                            }}
                            aria-label={`Remove ${department.name}`}
                          >
                            {department.name} x
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[color:var(--text-soft)]">
                        No departments selected.
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-[color:var(--text-muted)]">Designation (Job Titles)</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="control-input"
                        value={jobTitlePickerValue}
                        onChange={(event) => {
                          const nextId = event.target.value;
                          setJobTitlePickerValue(nextId);
                          if (!nextId) {
                            return;
                          }
                          setForm((current) => {
                            if (current.selectedJobTitleIds.includes(nextId)) {
                              return current;
                            }
                            return {
                              ...current,
                              audienceMode: 'targeted',
                              selectedJobTitleIds: [...current.selectedJobTitleIds, nextId]
                            };
                          });
                          setJobTitlePickerValue('');
                        }}
                      >
                        <option value="">Select job title</option>
                        {availableJobTitleOptions.map((jobTitle) => (
                          <option key={jobTitle.id} value={jobTitle.id}>
                            {jobTitle.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-2"
                        onClick={() => {
                          setForm((current) => ({
                            ...current,
                            selectedJobTitleIds: []
                          }));
                        }}
                      >
                        Clear
                      </button>
                    </div>
                    {selectedJobTitleOptions.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedJobTitleOptions.map((jobTitle) => (
                          <button
                            key={jobTitle.id}
                            type="button"
                            className="status-pill-brand"
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                selectedJobTitleIds: current.selectedJobTitleIds.filter(
                                  (id) => id !== jobTitle.id
                                )
                              }));
                            }}
                            aria-label={`Remove ${jobTitle.title}`}
                          >
                            {jobTitle.title} x
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[color:var(--text-soft)]">No job titles selected.</p>
                    )}
                  </div>

                <div className="space-y-2">
                  <label className="text-sm text-[color:var(--text-muted)]">Team Managers</label>
                  <input
                    className="control-input"
                    value={managerSearchQuery}
                    placeholder="Search managers"
                    onChange={(event) => {
                      setManagerSearchQuery(event.target.value);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="control-input"
                      value={managerPickerValue}
                      onChange={(event) => {
                          const nextId = event.target.value;
                          setManagerPickerValue(nextId);
                          if (!nextId) {
                            return;
                          }
                          setForm((current) => {
                            if (current.selectedManagerEmployeeIds.includes(nextId)) {
                              return current;
                            }
                            return {
                              ...current,
                              audienceMode: 'targeted',
                              selectedManagerEmployeeIds: [
                                ...current.selectedManagerEmployeeIds,
                                nextId
                              ]
                            };
                          });
                          setManagerPickerValue('');
                        }}
                      >
                        <option value="">Select manager</option>
                        {filteredManagerOptions.map((manager) => (
                          <option key={manager.id} value={manager.id}>
                            {manager.displayName} ({manager.email})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-2"
                        onClick={() => {
                          setManagerSearchQuery('');
                          setForm((current) => ({
                            ...current,
                            selectedManagerEmployeeIds: []
                          }));
                        }}
                      >
                        Clear
                      </button>
                    </div>
                    {selectedManagerOptions.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedManagerOptions.map((manager) => (
                          <button
                            key={manager.id}
                            type="button"
                            className="status-pill-brand"
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                selectedManagerEmployeeIds: current.selectedManagerEmployeeIds.filter(
                                  (id) => id !== manager.id
                                )
                              }));
                            }}
                            aria-label={`Remove ${manager.displayName}`}
                          >
                            {manager.displayName} x
                          </button>
                        ))}
                      </div>
                    ) : filteredManagerOptions.length === 0 && managerSearchQuery.trim() ? (
                      <p className="text-xs text-[color:var(--text-soft)]">
                        No managers match the current search.
                      </p>
                    ) : (
                      <p className="text-xs text-[color:var(--text-soft)]">No managers selected.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-[color:var(--text-muted)]">Locations (Offices)</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="control-input"
                        value={officePickerValue}
                        onChange={(event) => {
                          const nextId = event.target.value;
                          setOfficePickerValue(nextId);
                          if (!nextId) {
                            return;
                          }
                          setForm((current) => {
                            if (current.selectedOfficeIds.includes(nextId)) {
                              return current;
                            }
                            return {
                              ...current,
                              audienceMode: 'targeted',
                              selectedOfficeIds: [...current.selectedOfficeIds, nextId]
                            };
                          });
                          setOfficePickerValue('');
                        }}
                      >
                        <option value="">Select office</option>
                        {availableOfficeOptions.map((office) => (
                          <option key={office.id} value={office.id}>
                            {office.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-2"
                        onClick={() => {
                          setForm((current) => ({
                            ...current,
                            selectedOfficeIds: []
                          }));
                        }}
                      >
                        Clear
                      </button>
                    </div>
                    {selectedOfficeOptions.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedOfficeOptions.map((office) => (
                          <button
                            key={office.id}
                            type="button"
                            className="status-pill-brand"
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                selectedOfficeIds: current.selectedOfficeIds.filter(
                                  (id) => id !== office.id
                                )
                              }));
                            }}
                            aria-label={`Remove ${office.name}`}
                          >
                            {office.name} x
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[color:var(--text-soft)]">No offices selected.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm text-[color:var(--text-muted)]">Selected Employees</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="control-input"
                        value={employeePickerValue}
                        onChange={(event) => {
                          const nextId = event.target.value;
                          setEmployeePickerValue(nextId);
                          if (!nextId) {
                            return;
                          }
                          setForm((current) => {
                            if (current.selectedEmployeeIds.includes(nextId)) {
                              return current;
                            }
                            return {
                              ...current,
                              audienceMode: 'targeted',
                              selectedEmployeeIds: [...current.selectedEmployeeIds, nextId]
                            };
                          });
                          setExcludedEmployeeIds((current) => current.filter((id) => id !== nextId));
                          setEmployeePickerValue('');
                        }}
                      >
                        <option value="">Select employee</option>
                        {availableEmployeeOptions.map((employee) => (
                          <option key={employee.id} value={employee.id}>
                            {employee.displayName} ({employee.email})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-secondary !px-3 !py-2"
                        onClick={() => {
                          setForm((current) => ({
                            ...current,
                            selectedEmployeeIds: []
                          }));
                        }}
                      >
                        Clear
                      </button>
                    </div>
                    {selectedEmployeeOptionRows.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {selectedEmployeeOptionRows.map((employee) => (
                          <button
                            key={employee.id}
                            type="button"
                            className="status-pill-brand"
                            onClick={() => {
                              setForm((current) => ({
                                ...current,
                                selectedEmployeeIds: current.selectedEmployeeIds.filter(
                                  (id) => id !== employee.id
                                )
                              }));
                            }}
                            aria-label={`Remove ${employee.displayName}`}
                          >
                            {employee.displayName} x
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[color:var(--text-soft)]">No employees selected.</p>
                    )}
                  </div>
                </div>
              </fieldset>

              <div className="mt-4 rounded-2xl border border-[color:var(--border)] bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Affected employees</p>
                    <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                      {form.audienceMode === 'all'
                        ? 'All active employees are included.'
                        : 'This preview uses the current employee directory and selected audience chips.'}
                    </p>
                  </div>
                  <span className="status-pill-brand">Estimated {estimatedAudienceLabel}</span>
                </div>
                {form.audienceMode === 'all' ? (
                  <div className="mt-3 space-y-2 text-sm text-slate-700">
                    <p>Mode: All employees</p>
                    <p className="text-[color:var(--text-muted)]">
                      Specific selections are not applied while this mode is active.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3 text-sm text-slate-700">
                    <div className="grid gap-2 md:grid-cols-2">
                      <p>Departments selected: {String(selectedAudienceCounts.departments)}</p>
                      <p>Job titles selected: {String(selectedAudienceCounts.jobTitles)}</p>
                      <p>Managers selected: {String(selectedAudienceCounts.managers)}</p>
                      <p>Offices selected: {String(selectedAudienceCounts.offices)}</p>
                    </div>
                    <p>Selected employees: {String(selectedAudienceCounts.employees)}</p>
                    {resolvedAudienceEmployeeRows.length > 0 ? (
                      <div className="space-y-3 pt-1">
                        <div className="flex flex-wrap gap-2">
                          {previewEmployeeRows.map((employee) => (
                            <span key={employee.id} className="status-pill-neutral">
                              {employee.displayName}
                            </span>
                          ))}
                          {hasMorePreviewEmployees || recipientListExpanded ? (
                            <button
                              type="button"
                              className="status-pill-brand"
                              onClick={() => {
                                setRecipientListExpanded((current) => !current);
                              }}
                            >
                              {recipientListExpanded ? 'Hide list' : 'See all employees'}
                            </button>
                          ) : null}
                        </div>

                        {recipientListExpanded ? (
                          <div className="rounded-2xl border border-[color:var(--border)] bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold text-slate-900">Full recipient list</p>
                                <p className="text-xs text-[color:var(--text-soft)]">
                                  Remove someone here and they will be excluded from the final announcement audience.
                                </p>
                              </div>
                              <span className="status-pill-brand">
                                {String(resolvedAudienceEmployeeRows.length)} total
                              </span>
                            </div>
                            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                              {resolvedAudienceEmployeeRows.map((employee) => (
                                <div
                                  key={employee.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3 py-2"
                                >
                                  <div>
                                    <p className="text-sm font-medium text-slate-900">
                                      {employee.displayName}
                                    </p>
                                    <p className="text-xs text-[color:var(--text-soft)]">
                                      {employee.email}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    className="btn-secondary !px-3 !py-2"
                                    onClick={() => {
                                      removeResolvedRecipient(employee.id);
                                    }}
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-xs text-[color:var(--text-soft)]">
                        No employees are matched by the current selections yet.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm text-[color:var(--text-muted)]">
              Attachments
              <input
                type="file"
                className="control-input mt-1"
                multiple
                onChange={(event) => {
                  setAttachments(event.target.files);
                }}
              />
            </label>
            <label className="text-sm text-[color:var(--text-muted)]">
              Banner image (optional)
              <input
                type="file"
                className="control-input mt-1"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  setBannerImage(event.target.files?.[0] ?? null);
                }}
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={replaceAttachments}
              onChange={(event) => {
                setReplaceAttachments(event.target.checked);
              }}
            />
            Replace existing attachments on update
          </label>
          </aside>
        </>
      ) : null}

      <ConfirmModal
        open={drawerConfirmAction !== null}
        title={
          drawerConfirmAction?.kind === 'close'
            ? 'Discard announcement changes?'
            : drawerConfirmAction?.kind === 'reset'
              ? 'Reset announcement form?'
            : formMode === 'create'
              ? 'Create this announcement?'
              : 'Update this announcement?'
        }
        message={
          drawerConfirmAction?.kind === 'close' ? (
            <>
              This will close the announcement drawer and any unsaved changes will be lost.
            </>
          ) : drawerConfirmAction?.kind === 'reset' ? (
            <>
              This will clear the current announcement form and any unsaved changes will be lost.
            </>
          ) : (
            <>
              {form.audienceMode === 'all' ? (
                <>
                  This announcement is set to <strong className="text-slate-900">All employees</strong>.
                  Please confirm that you want to send it to the full active employee list.
                </>
              ) : (
                <>
                  Please confirm that you want to save this announcement for the currently matched
                  audience.
                </>
              )}
            </>
          )
        }
        confirmLabel={
          drawerConfirmAction?.kind === 'close'
            ? 'Discard changes'
            : drawerConfirmAction?.kind === 'reset'
              ? 'Reset form'
            : formMode === 'create'
              ? 'Create announcement'
              : 'Update announcement'
        }
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={confirmDrawerAction}
        onCancel={() => {
          setDrawerConfirmAction(null);
        }}
      />

      <ConfirmModal
        open={actionConfirm !== null}
        title={
          actionConfirm === 'delete'
            ? 'Delete announcement?'
            : actionConfirm === 'archive'
              ? 'Archive announcement?'
              : actionConfirm === 'activate'
                ? 'Activate announcement?'
                : actionConfirm === 'deactivate'
                  ? 'Deactivate announcement?'
                  : actionConfirm === 'schedule'
                    ? 'Schedule announcement?'
                    : 'Publish announcement?'
        }
        message={
          actionConfirm === 'delete'
            ? 'The announcement will be removed from the active list.'
            : actionConfirm === 'archive'
              ? 'The announcement will be archived and no longer appear in the active list.'
              : actionConfirm === 'activate'
                ? 'The announcement will be activated for its configured audience.'
                : actionConfirm === 'deactivate'
                  ? 'The announcement will be deactivated.'
                  : actionConfirm === 'schedule'
                    ? 'Confirm the publish and expiry dates before scheduling this announcement.'
                    : 'Confirm that this announcement is ready to publish.'
        }
        confirmLabel={
          actionConfirm === 'delete'
            ? 'Delete announcement'
            : actionConfirm === 'archive'
              ? 'Archive announcement'
              : actionConfirm === 'activate'
                ? 'Activate announcement'
                : actionConfirm === 'deactivate'
                  ? 'Deactivate announcement'
                  : actionConfirm === 'schedule'
                    ? 'Schedule announcement'
                    : 'Publish announcement'
        }
        confirmButtonClassName={
          actionConfirm === 'delete' || actionConfirm === 'archive'
            ? 'btn-danger'
            : 'btn-primary'
        }
        pending={pending || operationLoading}
        onConfirm={confirmAction}
        onCancel={() => {
          setActionConfirm(null);
        }}
      />

      {!formDrawerOpen && statusMessage ? (
        <p className="feedback-success" role="status" aria-live="polite">
          {statusMessage}
        </p>
      ) : null}
      {!formDrawerOpen && error ? (
        <p className="feedback-error" role="alert" aria-live="assertive">
          {error}
        </p>
      ) : null}

      {detailOpen ? (
        <>
          <button
            type="button"
            aria-label="Close announcement detail drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              closeDetail();
            }}
          />
          <aside
            className="app-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Announcement detail"
            aria-busy={detailPending || operationLoading}
            tabIndex={-1}
          >
            <TableLoading pending={operationLoading} />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Announcement detail</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {detail?.announcement.title ?? 'Loading announcement'}
                </h2>
                {detail ? (
                  <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                    {statusLabels[detail.announcement.status]} | {typeLabels[detail.announcement.announcementType]}
                  </p>
                ) : null}
              </div>
              <button
                ref={detailCloseButtonRef}
                type="button"
                onClick={() => {
                  closeDetail();
                }}
                className={`btn-secondary ${pressableButtonClass}`}
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={`btn-secondary ${pressableButtonClass}`}
                onClick={() => {
                  loadIntoForm();
                }}
                disabled={!detail || pending || operationLoading || detailPending}
              >
                Edit in Form
              </button>
              <button
                type="button"
                className={`${focusedEditAction === 'publish' ? 'btn-primary' : 'btn-secondary'} ${pressableButtonClass}`}
                onClick={() => {
                  requestActionConfirmation('publish');
                }}
                disabled={!selectedId || pending || operationLoading || detailPending}
              >
                Publish
              </button>
              <button
                type="button"
                className={`${focusedEditAction === 'schedule' ? 'btn-primary' : 'btn-secondary'} ${pressableButtonClass}`}
                onClick={() => {
                  requestActionConfirmation('schedule');
                }}
                disabled={!selectedId || pending || operationLoading || detailPending}
              >
                Schedule
              </button>
              <button
                type="button"
                className={`${focusedEditAction === 'archive' ? 'btn-primary' : 'btn-secondary'} ${pressableButtonClass}`}
                onClick={() => {
                  requestActionConfirmation('archive');
                }}
                disabled={!selectedId || pending || operationLoading || detailPending}
              >
                Archive
              </button>
              <button
                type="button"
                className={`${focusedEditAction === 'activate' ? 'btn-primary' : 'btn-secondary'} ${pressableButtonClass}`}
                onClick={() => {
                  requestActionConfirmation('activate');
                }}
                disabled={!selectedId || pending || operationLoading || detailPending}
              >
                Activate
              </button>
              <button
                type="button"
                className={`${focusedEditAction === 'deactivate' ? 'btn-primary' : 'btn-secondary'} ${pressableButtonClass}`}
                onClick={() => {
                  requestActionConfirmation('deactivate');
                }}
                disabled={!selectedId || pending || operationLoading || detailPending}
              >
                Deactivate
              </button>
              <button
                type="button"
                className={`btn-secondary ${pressableButtonClass}`}
                onClick={() => {
                  requestActionConfirmation('delete');
                }}
                disabled={!selectedId || pending || operationLoading || detailPending}
              >
                Delete
              </button>
            </div>

            {detailPending ? (
              <div className="relative mt-6 min-h-24" aria-busy="true">
                <TableLoading pending />
              </div>
            ) : !detail ? (
              <div className="mt-6 text-sm text-[color:var(--text-muted)]">No detail found for this announcement.</div>
            ) : (
              <div className="mt-6 space-y-6">
                <div className="surface-card p-5">
                  <p className="text-sm text-[color:var(--text-muted)]">
                    Publish: {formatDateTime(detail.announcement.publishAt)} | Expiry: {formatDateTime(detail.announcement.expiresAt)}
                  </p>
                  {detail.announcement.bannerImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={detail.announcement.bannerImageUrl}
                      alt="Announcement banner"
                      className="mt-3 h-36 w-full rounded-xl object-cover"
                    />
                  ) : null}
                  <div
                    className="prose prose-sm mt-4 max-w-none text-[color:var(--text-muted)]"
                    dangerouslySetInnerHTML={{ __html: detail.announcement.contentHtml }}
                  />
                  {detail.announcement.attachments.length > 0 ? (
                    <div className="mt-4 space-y-2">
                      <p className="text-sm font-semibold text-slate-900">Attachments</p>
                      {detail.announcement.attachments.map((attachment) => (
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

                <div className="surface-card p-5">
                  <p className="text-sm font-semibold text-slate-900">Activity History</p>
                  <div
                    className={[
                      'mt-3 space-y-2',
                      detail.activities.length >= 3 ? 'max-h-72 overflow-y-auto pr-2' : ''
                    ].join(' ')}
                  >
                    {detail.activities.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No activity yet.</p>
                    ) : (
                      detail.activities.map((activity) => (
                        <div key={activity.id} className="rounded-xl bg-slate-50 px-3 py-2">
                          <p className="text-sm font-medium text-slate-900">{activity.eventLabel}</p>
                          <p className="text-xs text-[color:var(--text-soft)]">
                            {activity.actor.displayName} ({activity.actor.email}) | {formatDateTime(activity.createdAt)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </>
      ) : null}
    </div>
  );
}


