'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Image from 'next/image';
import {
  InfoCard,
  PageHeader,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import type { EssProfileData } from '@/modules/ess-portal';

type EssProfileManagerProps = {
  initialData: EssProfileData;
};

const tabs = [
  { value: 'profile', label: 'Profile' },
  { value: 'employment', label: 'Employment' },
  { value: 'work-schedule', label: 'Work schedule' },
  { value: 'documents', label: 'Documents' },
  { value: 'assets', label: 'Assets' },
  { value: 'payslips', label: 'Payslips' }
] as const;

type EssProfileTab = (typeof tabs)[number]['value'];

type EssAssetAllocation = {
  id: string;
  assetId: string;
  allocationDate: string;
  expectedReturnDate: string | null;
  actualReturnDate: string | null;
  status: 'active' | 'returned' | 'replaced' | 'cancelled';
  notes: string | null;
  asset: {
    id: string;
    assetName: string;
    assetCategory: string;
    assetCode: string;
    serialNumber: string | null;
    status: 'available' | 'allocated' | 'under_maintenance' | 'retired' | 'archived';
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  } | null;
};

type EssAssetFilterState = {
  search: string;
  status: 'all' | 'active' | 'returned' | 'replaced' | 'cancelled';
};

const DEFAULT_ASSET_FILTERS: EssAssetFilterState = {
  search: '',
  status: 'all'
};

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

const valueOrFallback = (value: string | null | undefined, fallback = 'Not set') =>
  value && value.trim() ? value : fallback;

const renderRows = (
  items: Array<{
    label: string;
    value: string | number | null | undefined;
  }>
) =>
  items.map((item) => (
    <div
      key={item.label}
      className="flex items-start justify-between gap-4 border-t border-[color:var(--border)] pt-3"
    >
      <p className="text-sm font-medium text-slate-500">{item.label}</p>
      <p className="text-right text-sm text-slate-800">
        {typeof item.value === 'number' ? item.value : valueOrFallback(item.value)}
      </p>
    </div>
  ));

export function EssProfileManager({ initialData }: EssProfileManagerProps) {
  const [profileData, setProfileData] = useState(initialData);
  const [activeTab, setActiveTab] = useState<EssProfileTab>('profile');
  const [phone, setPhone] = useState(initialData.profile.phone ?? '');
  const [address, setAddress] = useState(initialData.profile.address ?? '');
  const [assets, setAssets] = useState<EssAssetAllocation[]>([]);
  const [assetHistory, setAssetHistory] = useState<EssAssetAllocation[]>([]);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [assetFilters, setAssetFilters] = useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [assetDraftFilters, setAssetDraftFilters] = useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [historyFilters, setHistoryFilters] = useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [historyDraftFilters, setHistoryDraftFilters] = useState<EssAssetFilterState>(DEFAULT_ASSET_FILTERS);
  const [imageViewer, setImageViewer] = useState<{
    title: string;
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const saveProfile = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const response = await requestJson<EssProfileData>('/api/ess/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            phone,
            address
          })
        });

        setProfileData(response);
        setPhone(response.profile.phone ?? '');
        setAddress(response.profile.address ?? '');
        setStatusMessage('Profile details updated.');
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to update profile');
      }
    });
  };

  useEffect(() => {
    if (activeTab !== 'assets' || assetsLoaded) {
      return;
    }

    startTransition(async () => {
      try {
        const [activeResponse, historyResponse] = await Promise.all([
          requestJson<{ allocations: EssAssetAllocation[] }>('/api/ess/profile/assets'),
          requestJson<{ allocations: EssAssetAllocation[] }>('/api/ess/profile/assets/history')
        ]);

        setAssets(activeResponse.allocations);
        setAssetHistory(historyResponse.allocations);
        setAssetsLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load assets');
      }
    });
  }, [activeTab, assetsLoaded]);

  const filteredAssets = useMemo(() => {
    const term = assetFilters.search.trim().toLowerCase();
    return assets.filter((allocation) => {
      if (assetFilters.status !== 'all' && allocation.status !== assetFilters.status) {
        return false;
      }

      if (!term) {
        return true;
      }

      const name = allocation.asset?.assetName.toLowerCase() ?? '';
      const code = allocation.asset?.assetCode.toLowerCase() ?? '';
      const category = allocation.asset?.assetCategory.toLowerCase() ?? '';
      return name.includes(term) || code.includes(term) || category.includes(term);
    });
  }, [assetFilters.search, assetFilters.status, assets]);

  const filteredAssetHistory = useMemo(() => {
    const term = historyFilters.search.trim().toLowerCase();
    return assetHistory.filter((allocation) => {
      if (historyFilters.status !== 'all' && allocation.status !== historyFilters.status) {
        return false;
      }

      if (!term) {
        return true;
      }

      const name = allocation.asset?.assetName.toLowerCase() ?? '';
      const code = allocation.asset?.assetCode.toLowerCase() ?? '';
      const category = allocation.asset?.assetCategory.toLowerCase() ?? '';
      const notes = allocation.notes?.toLowerCase() ?? '';
      return (
        name.includes(term) ||
        code.includes(term) ||
        category.includes(term) ||
        notes.includes(term)
      );
    });
  }, [assetHistory, historyFilters.search, historyFilters.status]);

  const { profile, schedule, documents, payslips } = profileData;

  const applyAssetFilters = () => {
    setAssetFilters({
      search: assetDraftFilters.search,
      status: assetDraftFilters.status
    });
  };

  const resetAssetFilters = () => {
    setAssetDraftFilters(DEFAULT_ASSET_FILTERS);
    setAssetFilters(DEFAULT_ASSET_FILTERS);
  };

  const applyHistoryFilters = () => {
    setHistoryFilters({
      search: historyDraftFilters.search,
      status: historyDraftFilters.status
    });
  };

  const resetHistoryFilters = () => {
    setHistoryDraftFilters(DEFAULT_ASSET_FILTERS);
    setHistoryFilters(DEFAULT_ASSET_FILTERS);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My profile"
        subtitle="Review your employee information, work schedule, documents, and payslips in one place."
      />

      <div className="surface-card p-2">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={
                activeTab === tab.value
                  ? 'btn-primary !rounded-full !px-5 !py-2'
                  : 'btn-secondary !rounded-full !px-5 !py-2'
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'profile' ? (
        <SplitPanel
          main={
            <SectionCard
              title="Personal details"
              description="Keep your contact information up to date."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>First name</span>
                  <div className="surface-muted px-4 py-3 text-slate-800">
                    {valueOrFallback(profile.firstName)}
                  </div>
                </div>
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Last name</span>
                  <div className="surface-muted px-4 py-3 text-slate-800">
                    {valueOrFallback(profile.lastName)}
                  </div>
                </div>
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Display name</span>
                  <div className="surface-muted px-4 py-3 text-slate-800">
                    {profile.displayName}
                  </div>
                </div>
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Work email</span>
                  <div className="surface-muted break-words px-4 py-3 text-slate-800">
                    {profile.email}
                  </div>
                </div>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Phone
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className="control-input"
                    placeholder="Phone number"
                  />
                </label>
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Date of birth</span>
                  <div className="surface-muted px-4 py-3 text-slate-800">
                    {profile.dateOfBirth ? profile.dateOfBirth.slice(0, 10) : 'Not set'}
                  </div>
                </div>
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Gender</span>
                  <div className="surface-muted px-4 py-3 text-slate-800">
                    {valueOrFallback(profile.gender)}
                  </div>
                </div>
                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <span>Timezone</span>
                  <div className="surface-muted px-4 py-3 text-slate-800">
                    {valueOrFallback(profile.timezone)}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Address
                  <textarea
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    className="control-input min-h-28"
                    placeholder="Address"
                  />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveProfile}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Save profile'}
                </button>
              </div>
            </SectionCard>
          }
          aside={
            <div className="space-y-6">
              <SectionCard
                title={profile.displayName}
                description={valueOrFallback(profile.designation)}
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="status-pill-success">{profile.employeeStatus}</span>
                    <span className="status-pill-neutral">{profile.employmentStatus}</span>
                  </div>
                  {renderRows([
                    { label: 'Work email', value: profile.email },
                    { label: 'Department', value: profile.departmentName },
                    { label: 'Office', value: profile.office },
                    { label: 'Line manager', value: profile.lineManagerName },
                    { label: 'Join date', value: profile.joinDate?.slice(0, 10) },
                    { label: 'Tenure', value: profile.tenureLabel }
                  ])}
                </div>
              </SectionCard>

              <InfoCard label="Editable in profile">
                You can update your phone number and address here. Contact HR for changes to
                name, email, job details, or work schedule.
              </InfoCard>
            </div>
          }
        />
      ) : null}

      {activeTab === 'employment' ? (
        <SectionCard
          title="Employment details"
          description="Your current employee and job information."
        >
          <div className="grid gap-4 md:grid-cols-2">
            {renderRows([
              { label: 'Employee code', value: profile.employeeCode },
              { label: 'Join date', value: profile.joinDate?.slice(0, 10) },
              { label: 'Tenure', value: profile.tenureLabel },
              { label: 'Designation', value: profile.designation },
              { label: 'Department', value: profile.departmentName },
              { label: 'Office', value: profile.office },
              { label: 'Line manager', value: profile.lineManagerName },
              { label: 'Employment status', value: profile.employmentStatus },
              { label: 'Employee status', value: profile.employeeStatus },
              { label: 'Work mode', value: profile.workMode },
              {
                label: 'Standard working days',
                value:
                  profile.standardWorkingDays === null ? 'Not set' : profile.standardWorkingDays
              }
            ])}
          </div>
        </SectionCard>
      ) : null}

      {activeTab === 'work-schedule' ? (
        <SectionCard
          title="Work schedule"
          description="Your resolved work schedule for attendance and working hours."
        >
          {schedule ? (
            <div className="grid gap-4 md:grid-cols-2">
              {renderRows([
                { label: 'Schedule', value: schedule.workSchedule.name },
                { label: 'Source', value: schedule.sourceLabel },
                { label: 'Timezone', value: schedule.workSchedule.timezone },
                { label: 'Effective from', value: schedule.effectiveFrom.slice(0, 10) },
                { label: 'Effective to', value: schedule.effectiveTo?.slice(0, 10) },
                {
                  label: 'Weekly hours',
                  value: schedule.workSchedule.totalWeeklyHoursLabel
                },
                {
                  label: 'Saturday pattern',
                  value: schedule.workSchedule.saturdayPattern
                }
              ])}
            </div>
          ) : (
            <InfoCard label="No schedule">
              Your work schedule has not been resolved yet.
            </InfoCard>
          )}
        </SectionCard>
      ) : null}

      {activeTab === 'documents' ? (
        <SectionCard title="Documents" description="Employee-visible documents shared by HR.">
          {documents.length ? (
            <div className="table-shell">
              <div className="table-grid-header lg:grid-cols-[1.1fr_1.1fr_0.8fr_0.65fr]">
                <span>Document</span>
                <span>Category</span>
                <span>Added</span>
                <span>Action</span>
              </div>
              {documents.map((document) => (
                <div
                  key={document.id}
                  className="table-grid-row lg:grid-cols-[1.1fr_1.1fr_0.8fr_0.65fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{document.title}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {document.fileName ?? 'Document file'}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700">{document.category.name}</p>
                  <p className="text-sm text-slate-700">{document.createdAt.slice(0, 10)}</p>
                  <a
                    href={document.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary no-underline"
                  >
                    View
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <InfoCard label="No documents">
              HR has not shared any documents with you yet.
            </InfoCard>
          )}
        </SectionCard>
      ) : null}

      {activeTab === 'assets' ? (
        <div className="space-y-6">
          <SectionCard
            title="Assigned assets"
            description="Assets currently assigned to you by HR."
          >
            <div className="space-y-5">
              <div className="filter-bar">
                <input
                  value={assetDraftFilters.search}
                  onChange={(event) =>
                    setAssetDraftFilters((current) => ({ ...current, search: event.target.value }))
                  }
                  className="control-input"
                  placeholder="Search assets"
                />
                <select
                  value={assetDraftFilters.status}
                  onChange={(event) =>
                    setAssetDraftFilters((current) => ({
                      ...current,
                      status: event.target.value as EssAssetFilterState['status']
                    }))
                  }
                  className="control-input"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="returned">Returned</option>
                  <option value="replaced">Replaced</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={applyAssetFilters} className="btn-primary">
                  Apply filters
                </button>
                <button type="button" onClick={resetAssetFilters} className="btn-secondary">
                  Reset
                </button>
              </div>

            {filteredAssets.length ? (
              <div className="table-shell">
                <div className="table-grid-header lg:grid-cols-[1.25fr_0.8fr_0.8fr_0.7fr_0.7fr]">
                  <span>Asset</span>
                  <span>Category</span>
                  <span>Allocated</span>
                  <span>Status</span>
                  <span>Images</span>
                </div>
                {filteredAssets.map((allocation) => (
                  <div
                    key={allocation.id}
                    className="table-grid-row lg:grid-cols-[1.25fr_0.8fr_0.8fr_0.7fr_0.7fr]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {allocation.asset?.assetName ?? 'Asset'}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {allocation.asset?.assetCode ?? 'No code'}
                      </p>
                    </div>
                    <p className="text-sm text-slate-700">
                      {allocation.asset?.assetCategory ?? 'N/A'}
                    </p>
                    <p className="text-sm text-slate-700">
                      {allocation.allocationDate.slice(0, 10)}
                    </p>
                    <span className="status-pill-brand">{allocation.status}</span>
                    <div>
                      {allocation.asset?.images?.length ? (
                        <button
                          type="button"
                          onClick={() =>
                            setImageViewer({
                              title: allocation.asset?.assetName ?? 'Asset images',
                              images: allocation.asset?.images ?? []
                            })
                          }
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          View ({allocation.asset.images.length})
                        </button>
                      ) : (
                        <span className="text-sm text-[color:var(--text-muted)]">No images</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <InfoCard label="No assets">
                No assets match your current filters.
              </InfoCard>
            )}
            </div>
          </SectionCard>

          <SectionCard
            title="Asset history"
            description="Allocation and return timeline for your assigned assets."
          >
            <div className="space-y-5">
              <div className="filter-bar">
                <input
                  value={historyDraftFilters.search}
                  onChange={(event) =>
                    setHistoryDraftFilters((current) => ({
                      ...current,
                      search: event.target.value
                    }))
                  }
                  className="control-input"
                  placeholder="Search history"
                />
                <select
                  value={historyDraftFilters.status}
                  onChange={(event) =>
                    setHistoryDraftFilters((current) => ({
                      ...current,
                      status: event.target.value as EssAssetFilterState['status']
                    }))
                  }
                  className="control-input"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="returned">Returned</option>
                  <option value="replaced">Replaced</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={applyHistoryFilters} className="btn-primary">
                  Apply filters
                </button>
                <button type="button" onClick={resetHistoryFilters} className="btn-secondary">
                  Reset
                </button>
              </div>

            {filteredAssetHistory.length ? (
              <div className="table-shell">
                <div className="table-grid-header lg:grid-cols-[1.1fr_0.8fr_0.8fr_0.8fr_0.8fr_1fr]">
                  <span>Asset</span>
                  <span>Allocated</span>
                  <span>Returned</span>
                  <span>Status</span>
                  <span>Images</span>
                  <span>Notes</span>
                </div>
                {filteredAssetHistory.map((allocation) => (
                  <div
                    key={allocation.id}
                    className="table-grid-row lg:grid-cols-[1.1fr_0.8fr_0.8fr_0.8fr_0.8fr_1fr]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {allocation.asset?.assetName ?? 'Asset'}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {allocation.asset?.assetCode ?? 'No code'}
                      </p>
                    </div>
                    <p className="text-sm text-slate-700">
                      {allocation.allocationDate.slice(0, 10)}
                    </p>
                    <p className="text-sm text-slate-700">
                      {allocation.actualReturnDate
                        ? allocation.actualReturnDate.slice(0, 10)
                        : '-'}
                    </p>
                    <span className="status-pill-neutral">{allocation.status}</span>
                    <div>
                      {allocation.asset?.images?.length ? (
                        <button
                          type="button"
                          onClick={() =>
                            setImageViewer({
                              title: allocation.asset?.assetName ?? 'Asset images',
                              images: allocation.asset?.images ?? []
                            })
                          }
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          View ({allocation.asset.images.length})
                        </button>
                      ) : (
                        <span className="text-sm text-[color:var(--text-muted)]">No images</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700">{allocation.notes ?? '-'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <InfoCard label="No history">
                No asset history matches your current filters.
              </InfoCard>
            )}
            </div>
          </SectionCard>
        </div>
      ) : null}

      {activeTab === 'payslips' ? (
        <SectionCard title="Payslips" description="Published payslips available for download.">
          {payslips.length ? (
            <div className="table-shell">
              <div className="table-grid-header lg:grid-cols-[1.2fr_0.8fr_0.8fr_0.65fr]">
                <span>Payslip</span>
                <span>Period</span>
                <span>Added</span>
                <span>Action</span>
              </div>
              {payslips.map((payslip) => (
                <div
                  key={payslip.id}
                  className="table-grid-row lg:grid-cols-[1.2fr_0.8fr_0.8fr_0.65fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{payslip.title}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {payslip.fileName ?? 'Payslip file'}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700">
                    {String(payslip.payMonth).padStart(2, '0')}/{payslip.payYear}
                  </p>
                  <p className="text-sm text-slate-700">{payslip.createdAt.slice(0, 10)}</p>
                  <a
                    href={payslip.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary no-underline"
                  >
                    View
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <InfoCard label="No payslips">
              No payslips are published for your account yet.
            </InfoCard>
          )}
        </SectionCard>
      ) : null}

      {imageViewer ? (
        <>
          <button
            type="button"
            aria-label="Close image viewer"
            className="app-drawer-backdrop"
            onClick={() => setImageViewer(null)}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Asset images</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {imageViewer.title}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Uploaded images shared for this asset.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImageViewer(null)}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8">
              {imageViewer.images.length ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {imageViewer.images.map((image) => (
                    <a
                      key={image.id}
                      href={image.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-2xl border border-[color:var(--border)] bg-white p-3 no-underline"
                    >
                      <Image
                        src={image.fileUrl}
                        alt={image.fileName}
                        width={640}
                        height={320}
                        unoptimized
                        className="h-40 w-full rounded-xl object-cover"
                      />
                      <p className="mt-3 truncate text-sm font-medium text-slate-900">
                        {image.fileName}
                      </p>
                    </a>
                  ))}
                </div>
              ) : (
                <InfoCard label="No images">No images available for this asset.</InfoCard>
              )}
            </div>
          </aside>
        </>
      ) : null}

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
    </div>
  );
}
