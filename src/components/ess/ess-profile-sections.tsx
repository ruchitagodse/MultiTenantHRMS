'use client';
import { useState } from 'react';
import Image from 'next/image';
import {
  InfoCard,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import type { EssProfileData } from '@/modules/ess-portal';
import { formatDisplayDate } from '@/shared/config/date-display';

export type EssAssetAllocation = {
  id: string;
  assetId: string;
  allocationDate: string;
  expectedReturnDate: string | null;
  actualReturnDate: string | null;
  status: 'active' | 'returned' | 'replaced' | 'cancelled';
  notes: string | null;
  employeeAcknowledgedAt: string | null;
  employeeAcknowledgedEventId: string | null;
  employeeAcknowledged: boolean;
  events?: Array<{
    id: string;
    eventType: string;
    eventAt: string;
    payloadJson?: Record<string, unknown> | null;
    images?: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  }>;
  asset: {
    id: string;
    assetName: string;
    assetCategory: string;
    assetCode: string;
    serialNumber: string | null;
    status: 'available' | 'allocated' | 'under_maintenance' | 'retired' | 'archived';
    latestMaintenanceEventType?: 'repair' | 'inspection' | 'issue_logged' | 'audit' | 'issue_resolved' | 'sent_to_repair' | 'received_from_repair' | null;
    latestMaintenanceEventAt?: string | null;
    latestMaintenanceEventId?: string | null;
    latestMaintenanceEvent?: {
      id: string;
      eventType: 'repair' | 'inspection' | 'issue_logged' | 'audit' | 'issue_resolved' | 'sent_to_repair' | 'received_from_repair';
      eventDate: string;
      notes: string | null;
      vendorId: string | null;
      vendorDetails: string | null;
      costAmount: number | null;
      vendor: {
        id: string;
        vendorName: string;
        vendorCode: string | null;
      } | null;
      images: Array<{
        id: string;
        fileName: string;
        fileUrl: string;
      }>;
    } | null;
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  } | null;
};

export type EssAssetFilterState = {
  search: string;
  status: 'all' | 'active' | 'returned' | 'replaced' | 'cancelled';
};

type AcknowledgementContext =
  | 'receipt'
  | 'return'
  | 'replacement'
  | 'issue_logged'
  | 'issue_resolved'
  | 'maintenance_handover'
  | 'repair_return';

type AssetImageViewerState = {
  title: string;
  images: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
  }>;
} | null;

const valueOrFallback = (value: string | null | undefined, fallback = 'Not set') =>
  value && value.trim() ? value : fallback;

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    body: formData,
    credentials: 'include'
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

const getAcknowledgementEvent = (allocation: EssAssetAllocation) =>
  allocation.events?.find((event) => event.id === allocation.employeeAcknowledgedEventId) ??
  allocation.events?.find(
    (event) =>
      event.eventType === 'acknowledged' &&
      getAcknowledgementEventContext(event) === 'receipt'
  ) ??
  null;

const getAcknowledgementEventContext = (event?: NonNullable<EssAssetAllocation['events']>[number]) => {
  const payloadJson = event?.payloadJson;
  if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
    return 'receipt' as const;
  }

  const context = (payloadJson as { acknowledgementContext?: unknown }).acknowledgementContext;
  if (
    context === 'receipt' ||
    context === 'return' ||
    context === 'replacement' ||
    context === 'issue_logged' ||
    context === 'issue_resolved' ||
    context === 'maintenance_handover' ||
    context === 'repair_return'
  ) {
    if (context === 'maintenance_handover') {
      return 'issue_logged';
    }

    if (context === 'repair_return') {
      return 'issue_resolved';
    }

    return context;
  }

  return 'receipt' as const;
};

const getAcknowledgementEventForContext = (
  allocation: EssAssetAllocation,
  context: AcknowledgementContext,
  maintenanceEventId?: string | null
) => {
  const events = allocation.events ?? [];

  if (context === 'issue_logged' || context === 'issue_resolved') {
    if (!maintenanceEventId) {
      return null;
    }

    return (
      events.find((event) => {
        if (event.eventType !== 'acknowledged' || getAcknowledgementEventContext(event) !== context) {
          return false;
        }

        const payloadJson = event.payloadJson;
        if (!payloadJson || typeof payloadJson !== 'object' || Array.isArray(payloadJson)) {
          return false;
        }

        return (payloadJson as { maintenanceEventId?: unknown }).maintenanceEventId === maintenanceEventId;
      }) ?? null
    );
  }

  return (
    events.find(
      (event) =>
        event.eventType === 'acknowledged' && getAcknowledgementEventContext(event) === context
    ) ?? null
  );
};

const getPrimaryAcknowledgementContext = (allocation: EssAssetAllocation): AcknowledgementContext => {
  const latestMaintenanceEventType = allocation.asset?.latestMaintenanceEventType ?? null;

  if (allocation.status === 'returned') {
    return 'return' as const;
  }

  if (allocation.status === 'replaced') {
    return 'replacement' as const;
  }

  if (latestMaintenanceEventType === 'issue_logged') {
    return 'issue_logged' as const;
  }

  if (latestMaintenanceEventType === 'issue_resolved') {
    return 'issue_resolved' as const;
  }

  return 'receipt' as const;
};

const getLatestMaintenanceReference = (allocation: EssAssetAllocation) => ({
  id: allocation.asset?.latestMaintenanceEventId ?? allocation.asset?.latestMaintenanceEvent?.id ?? null,
  eventType:
    allocation.asset?.latestMaintenanceEventType ??
    allocation.asset?.latestMaintenanceEvent?.eventType ??
    null
});

const getAcknowledgementActionLabel = (context: AcknowledgementContext) => {
  switch (context) {
    case 'return':
      return 'Acknowledge return';
    case 'replacement':
      return 'Acknowledge replacement';
    case 'issue_logged':
      return 'Acknowledge issue logged';
    case 'issue_resolved':
      return 'Acknowledge issue resolved';
    case 'maintenance_handover':
      return 'Acknowledge issue logged';
    case 'repair_return':
      return 'Acknowledge issue resolved';
    default:
      return 'Acknowledge receipt';
  }
};

const getAcknowledgementDrawerTitle = (context: AcknowledgementContext) => {
  switch (context) {
    case 'return':
      return 'Confirm return';
    case 'replacement':
      return 'Confirm replacement handover';
    case 'issue_logged':
      return 'Confirm issue logged';
    case 'issue_resolved':
      return 'Confirm issue resolved';
    case 'maintenance_handover':
      return 'Confirm issue logged';
    case 'repair_return':
      return 'Confirm issue resolved';
    default:
      return 'Acknowledge receipt';
  }
};

const getAllocationLifecycleLabel = (allocation: EssAssetAllocation) => {
  if (allocation.asset?.status === 'under_maintenance') {
    return 'Under maintenance';
  }

  switch (allocation.status) {
    case 'active':
      return 'Allocated';
    case 'returned':
      return 'Returned';
    case 'replaced':
      return 'Replaced';
    case 'cancelled':
      return 'Cancelled';
    default:
      return allocation.status;
  }
};

const getMaintenanceEventLabel = (
  eventType: NonNullable<NonNullable<EssAssetAllocation['asset']>['latestMaintenanceEvent']>['eventType']
) => {
  switch (eventType) {
    case 'issue_logged':
      return 'Issue logged';
    case 'audit':
      return 'Audit';
    case 'sent_to_repair':
      return 'Sent to repair';
    case 'received_from_repair':
      return 'Received from repair';
    case 'issue_resolved':
      return 'Issue resolved';
    default:
      return 'Repair';
  }
};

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

export function ProfileOverviewTab({
  profile,
  phone,
  address,
  pending,
  onPhoneChange,
  onAddressChange,
  onSave
}: {
  profile: EssProfileData['profile'];
  phone: string;
  address: string;
  pending: boolean;
  onPhoneChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onSave: () => void;
}) {
  return (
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
              <div className="surface-muted px-4 py-3 text-slate-800">{profile.displayName}</div>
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
                onChange={(event) => {
                  onPhoneChange(event.target.value);
                }}
                className="control-input"
                placeholder="Phone number"
              />
            </label>
            <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <span>Date of birth</span>
              <div className="surface-muted px-4 py-3 text-slate-800">
                {profile.dateOfBirth ? formatDisplayDate(profile.dateOfBirth, 'Not set') : 'Not set'}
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
                onChange={(event) => {
                  onAddressChange(event.target.value);
                }}
                className="control-input min-h-28"
                placeholder="Address"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={onSave} disabled={pending} className="btn-primary">
              {pending ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </SectionCard>
      }
      aside={
        <div className="space-y-6">
          <SectionCard title={profile.displayName} description={valueOrFallback(profile.designation)}>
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
                { label: 'Join date', value: formatDisplayDate(profile.joinDate, 'Not set') },
                { label: 'Tenure', value: profile.tenureLabel }
              ])}
            </div>
          </SectionCard>

          <InfoCard label="Editable in profile">
            You can update your phone number and address here. Contact HR for changes to name,
            email, job details, or work schedule.
          </InfoCard>
        </div>
      }
    />
  );
}

export function EmploymentTab({ profile }: { profile: EssProfileData['profile'] }) {
  return (
    <SectionCard
      title="Employment details"
      description="Your current employee and job information."
    >
      <div className="grid gap-4 md:grid-cols-2">
        {renderRows([
          { label: 'Employee code', value: profile.employeeCode },
          { label: 'Join date', value: formatDisplayDate(profile.joinDate, 'Not set') },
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
            value: profile.standardWorkingDays === null ? 'Not set' : profile.standardWorkingDays
          }
        ])}
      </div>
    </SectionCard>
  );
}

export function WorkScheduleTab({ schedule }: { schedule: EssProfileData['schedule'] }) {
  return (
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
            { label: 'Effective from', value: formatDisplayDate(schedule.effectiveFrom, 'Not set') },
            { label: 'Effective to', value: formatDisplayDate(schedule.effectiveTo, 'Not set') },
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
  );
}

export function DocumentsTab({ documents }: { documents: EssProfileData['documents'] }) {
  return (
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
              <p className="text-sm text-slate-700">{formatDisplayDate(document.createdAt)}</p>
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
        <InfoCard label="No documents">HR has not shared any documents with you yet.</InfoCard>
      )}
    </SectionCard>
  );
}

function AssetFilters({
  search,
  status,
  placeholder,
  onSearchChange,
  onStatusChange,
  onApply,
  onReset
}: {
  search: string;
  status: EssAssetFilterState['status'];
  placeholder: string;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: EssAssetFilterState['status']) => void;
  onApply: () => void;
  onReset: () => void;
}) {
  return (
    <>
      <div className="filter-bar">
        <input
          value={search}
          onChange={(event) => {
            onSearchChange(event.target.value);
          }}
          className="control-input"
          placeholder={placeholder}
        />
        <select
          value={status}
          onChange={(event) => {
            onStatusChange(event.target.value as EssAssetFilterState['status']);
          }}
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
        <button type="button" onClick={onApply} className="btn-primary">
          Apply filters
        </button>
        <button type="button" onClick={onReset} className="btn-secondary">
          Reset
        </button>
      </div>
    </>
  );
}

export function AssetsTab({
  filteredAssets,
  filteredAssetHistory,
  assetDraftFilters,
  historyDraftFilters,
  onAssetSearchChange,
  onAssetStatusChange,
  onAssetApply,
  onAssetReset,
  onHistorySearchChange,
  onHistoryStatusChange,
  onHistoryApply,
  onHistoryReset,
  onAcknowledgementSubmitted,
  onOpenImages
}: {
  filteredAssets: EssAssetAllocation[];
  filteredAssetHistory: EssAssetAllocation[];
  assetDraftFilters: EssAssetFilterState;
  historyDraftFilters: EssAssetFilterState;
  onAssetSearchChange: (value: string) => void;
  onAssetStatusChange: (value: EssAssetFilterState['status']) => void;
  onAssetApply: () => void;
  onAssetReset: () => void;
  onHistorySearchChange: (value: string) => void;
  onHistoryStatusChange: (value: EssAssetFilterState['status']) => void;
  onHistoryApply: () => void;
  onHistoryReset: () => void;
  onAcknowledgementSubmitted: () => void;
  onOpenImages: (viewer: NonNullable<AssetImageViewerState>) => void;
}) {
  const [acknowledgeTarget, setAcknowledgeTarget] = useState<EssAssetAllocation | null>(null);
  const [acknowledgeContext, setAcknowledgeContext] =
    useState<AcknowledgementContext>('receipt');
  const [acknowledgeNotes, setAcknowledgeNotes] = useState('');
  const [acknowledgeEvidenceFiles, setAcknowledgeEvidenceFiles] = useState<File[]>([]);
  const [acknowledging, setAcknowledging] = useState(false);
  const [acknowledgeError, setAcknowledgeError] = useState<string | null>(null);

  const openAcknowledgementDrawer = (
    allocation: EssAssetAllocation,
    context: AcknowledgementContext
  ) => {
    setAcknowledgeTarget(allocation);
    setAcknowledgeContext(context);
    setAcknowledgeNotes('');
    setAcknowledgeEvidenceFiles([]);
    setAcknowledgeError(null);
  };

  const submitAcknowledgement = () => {
    if (!acknowledgeTarget) {
      return;
    }

    setAcknowledgeError(null);
    setAcknowledging(true);
    void (async () => {
      try {
        const formData = new FormData();
        formData.set('allocationId', acknowledgeTarget.id);
        formData.set('acknowledgementContext', acknowledgeContext);
        if (acknowledgeNotes.trim()) {
          formData.set('notes', acknowledgeNotes.trim());
        }
        acknowledgeEvidenceFiles.forEach((file) => {
          formData.append('evidence', file);
        });

        await requestForm<{ allocation: EssAssetAllocation }>(
          '/api/ess/profile/assets/acknowledge',
          formData
        );

        setAcknowledgeTarget(null);
        setAcknowledgeContext('receipt');
        setAcknowledgeNotes('');
        setAcknowledgeEvidenceFiles([]);
        onAcknowledgementSubmitted();
      } catch (ackError) {
        setAcknowledgeError(
          ackError instanceof Error ? ackError.message : 'Unable to submit acknowledgement'
        );
      } finally {
        setAcknowledging(false);
      }
    })();
  };

  return (
    <div className="space-y-6">
      <SectionCard title="Assigned assets" description="Assets currently assigned to you by HR.">
        <div className="space-y-5">
          <AssetFilters
            search={assetDraftFilters.search}
            status={assetDraftFilters.status}
            placeholder="Search assets"
            onSearchChange={onAssetSearchChange}
            onStatusChange={onAssetStatusChange}
            onApply={onAssetApply}
            onReset={onAssetReset}
          />

          {filteredAssets.length ? (
            <div className="table-shell">
              <div className="table-grid-header lg:grid-cols-[1.25fr_0.8fr_0.8fr_0.7fr_0.95fr_0.7fr]">
                <span>Asset</span>
                <span>Category</span>
                <span>Allocated</span>
                <span>Status</span>
                <span>Acknowledgement</span>
                <span>Images</span>
              </div>
              {filteredAssets.map((allocation) => {
                const asset = allocation.asset;
                const receiptContext = 'receipt' as const;
                const primaryContext = getPrimaryAcknowledgementContext(allocation);
                const latestMaintenanceEvent = asset?.latestMaintenanceEvent ?? null;
                const latestMaintenanceReference = getLatestMaintenanceReference(allocation);
                const latestMaintenanceEventId = latestMaintenanceReference.id;
                const maintenanceAcknowledgementRequired =
                  primaryContext === 'issue_logged' || primaryContext === 'issue_resolved';
                const showAcknowledgementPrompt =
                  maintenanceAcknowledgementRequired ||
                  (primaryContext === receiptContext && !latestMaintenanceEvent);
                const primaryAcknowledgementEvent =
                  getAcknowledgementEventForContext(
                    allocation,
                    primaryContext,
                    latestMaintenanceEventId
                  ) ??
                  (primaryContext === receiptContext ? getAcknowledgementEvent(allocation) : null);
                const needsPrimaryAcknowledgement = showAcknowledgementPrompt && !primaryAcknowledgementEvent;
                const evidenceImages = primaryAcknowledgementEvent?.images ?? [];
                const primaryAcknowledgementRecordedAt = primaryAcknowledgementEvent?.eventAt ?? null;
                const maintenanceEventImages = latestMaintenanceEvent?.images ?? [];
                const evidenceButtonLabel =
                  primaryContext === 'return'
                    ? 'View return evidence'
                    : primaryContext === 'replacement'
                      ? 'View replacement evidence'
                      : primaryContext === 'issue_logged'
                        ? 'View issue logged evidence'
                        : primaryContext === 'issue_resolved'
                          ? 'View issue resolved evidence'
                          : 'View receipt evidence';

                return (
                  <div
                    key={allocation.id}
                    className="table-grid-row lg:grid-cols-[1.25fr_0.8fr_0.8fr_0.7fr_0.95fr_0.7fr]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {asset?.assetName ?? 'Asset'}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {asset?.assetCode ?? 'No code'}
                      </p>
                    </div>
                    <p className="text-sm text-slate-700">
                      {asset?.assetCategory ?? 'N/A'}
                    </p>
                    <p className="text-sm text-slate-700">
                      {formatDisplayDate(allocation.allocationDate)}
                    </p>
                    <div className="space-y-2">
                      <span
                        className={
                          asset?.status === 'under_maintenance'
                            ? 'status-pill-warning'
                            : 'status-pill-brand'
                        }
                      >
                        {asset?.status === 'under_maintenance' ? 'Under maintenance' : 'Allocated'}
                      </span>
                      {latestMaintenanceEvent ? (
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-slate-700">
                            {getMaintenanceEventLabel(latestMaintenanceEvent.eventType)} on{' '}
                            {formatDisplayDate(latestMaintenanceEvent.eventDate)}
                          </p>
                          {latestMaintenanceEvent.notes ? (
                            <p className="text-xs text-[color:var(--text-muted)]">
                              {latestMaintenanceEvent.notes}
                            </p>
                          ) : null}
                          {maintenanceEventImages.length ? (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenImages({
                                  title: `${asset?.assetName ?? 'Asset'} maintenance evidence`,
                                  images: maintenanceEventImages
                                });
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                            >
                              View maintenance evidence ({maintenanceEventImages.length})
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm text-slate-700">
                        {primaryAcknowledgementEvent
                          ? 'Acknowledged'
                          : showAcknowledgementPrompt
                            ? 'Pending acknowledgement'
                            : 'Not required'}
                      </p>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {primaryAcknowledgementEvent
                          ? `Recorded on ${formatDisplayDate(primaryAcknowledgementRecordedAt)}`
                          : showAcknowledgementPrompt
                            ? 'Employee confirmation required'
                            : 'No employee confirmation needed for this maintenance event'}
                      </p>
                      {evidenceImages.length ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenImages({
                              title: `${asset?.assetName ?? 'Asset'} acknowledgement evidence`,
                              images: evidenceImages
                            });
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          {evidenceButtonLabel} ({evidenceImages.length})
                        </button>
                      ) : null}
                      {needsPrimaryAcknowledgement ? (
                        <button
                          type="button"
                          onClick={() => {
                            openAcknowledgementDrawer(allocation, primaryContext);
                          }}
                          className="btn-primary !rounded-full !px-4 !py-2"
                        >
                          {getAcknowledgementActionLabel(primaryContext)}
                        </button>
                      ) : null}
                    </div>
                    <div>
                      {asset && asset.images.length ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenImages({
                              title: asset.assetName,
                              images: asset.images
                            });
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          View ({asset.images.length})
                        </button>
                      ) : (
                        <span className="text-sm text-[color:var(--text-muted)]">No images</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <InfoCard label="No assets">No assets match your current filters.</InfoCard>
          )}
        </div>
      </SectionCard>

      <SectionCard
        title="Asset history"
        description="Allocation and return timeline for your assigned assets."
      >
        <div className="space-y-5">
          <AssetFilters
            search={historyDraftFilters.search}
            status={historyDraftFilters.status}
            placeholder="Search history"
            onSearchChange={onHistorySearchChange}
            onStatusChange={onHistoryStatusChange}
            onApply={onHistoryApply}
            onReset={onHistoryReset}
          />

          {filteredAssetHistory.length ? (
            <div className="table-shell">
              <div className="table-grid-header lg:grid-cols-[1.1fr_0.8fr_0.8fr_0.8fr_0.95fr_0.8fr_1fr]">
                <span>Asset</span>
                <span>Allocated</span>
                <span>Returned</span>
                <span>Status</span>
                <span>Acknowledgement</span>
                <span>Images</span>
                <span>Notes</span>
              </div>
              {filteredAssetHistory.map((allocation) => {
                const asset = allocation.asset;
                const primaryContext = getPrimaryAcknowledgementContext(allocation);
                const latestMaintenanceEvent = asset?.latestMaintenanceEvent ?? null;
                const latestMaintenanceReference = getLatestMaintenanceReference(allocation);
                const latestMaintenanceEventId = latestMaintenanceReference.id;
                const maintenanceAcknowledgementRequired =
                  primaryContext === 'issue_logged' || primaryContext === 'issue_resolved';
                const showAcknowledgementPrompt =
                  maintenanceAcknowledgementRequired ||
                  (primaryContext === 'receipt' && !latestMaintenanceEvent);
                const primaryAcknowledgementEvent =
                  getAcknowledgementEventForContext(
                    allocation,
                    primaryContext,
                    latestMaintenanceEventId
                  ) ??
                  (primaryContext === 'receipt' ? getAcknowledgementEvent(allocation) : null);
                const needsPrimaryAcknowledgement = showAcknowledgementPrompt && !primaryAcknowledgementEvent;
                const evidenceImages = primaryAcknowledgementEvent?.images ?? [];
                const primaryAcknowledgementRecordedAt = primaryAcknowledgementEvent?.eventAt ?? null;
                const evidenceButtonLabel =
                  primaryContext === 'return'
                    ? 'View return evidence'
                    : primaryContext === 'replacement'
                      ? 'View replacement evidence'
                      : primaryContext === 'issue_logged'
                        ? 'View issue logged evidence'
                        : primaryContext === 'issue_resolved'
                          ? 'View issue resolved evidence'
                          : 'View receipt evidence';

                return (
                  <div
                    key={allocation.id}
                    className="table-grid-row lg:grid-cols-[1.1fr_0.8fr_0.8fr_0.8fr_0.95fr_0.8fr_1fr]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {asset?.assetName ?? 'Asset'}
                      </p>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {asset?.assetCode ?? 'No code'}
                      </p>
                    </div>
                    <p className="text-sm text-slate-700">
                      {formatDisplayDate(allocation.allocationDate)}
                    </p>
                    <p className="text-sm text-slate-700">
                      {allocation.actualReturnDate
                        ? formatDisplayDate(allocation.actualReturnDate)
                        : '-'}
                    </p>
                    <span
                      className={
                        latestMaintenanceReference.eventType === 'issue_logged' ||
                        latestMaintenanceReference.eventType === 'issue_resolved'
                          ? 'status-pill-warning'
                          : allocation.status === 'active'
                            ? 'status-pill-brand'
                            : 'status-pill-neutral'
                      }
                    >
                      {getAllocationLifecycleLabel(allocation)}
                    </span>
                    <div className="space-y-2">
                      <p className="text-sm text-slate-700">
                        {primaryAcknowledgementEvent
                          ? 'Acknowledged'
                          : showAcknowledgementPrompt
                            ? 'Pending acknowledgement'
                            : 'Not required'}
                      </p>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {primaryAcknowledgementEvent
                          ? `Recorded on ${formatDisplayDate(primaryAcknowledgementRecordedAt)}`
                          : showAcknowledgementPrompt
                            ? 'Employee confirmation required'
                            : 'No employee confirmation needed for this maintenance event'}
                      </p>
                      {evidenceImages.length ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenImages({
                              title: `${asset?.assetName ?? 'Asset'} acknowledgement evidence`,
                              images: evidenceImages
                            });
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          {evidenceButtonLabel} ({evidenceImages.length})
                        </button>
                      ) : null}
                      {needsPrimaryAcknowledgement ? (
                        <button
                          type="button"
                          onClick={() => {
                            openAcknowledgementDrawer(allocation, primaryContext);
                          }}
                          className="btn-primary !rounded-full !px-4 !py-2"
                        >
                          {getAcknowledgementActionLabel(primaryContext)}
                        </button>
                      ) : null}
                    </div>
                    <div>
                      {asset && asset.images.length ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenImages({
                              title: asset.assetName,
                              images: asset.images
                            });
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          View ({asset.images.length})
                        </button>
                      ) : (
                        <span className="text-sm text-[color:var(--text-muted)]">No images</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700">{allocation.notes ?? '-'}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <InfoCard label="No history">No asset history matches your current filters.</InfoCard>
          )}
        </div>
      </SectionCard>

      {acknowledgeTarget ? (
        <>
          <button
            type="button"
            className="app-drawer-backdrop"
            aria-label="Close acknowledgement drawer"
            onClick={() => {
              if (!acknowledging) {
                setAcknowledgeTarget(null);
                setAcknowledgeContext('receipt');
                setAcknowledgeNotes('');
                setAcknowledgeEvidenceFiles([]);
                setAcknowledgeError(null);
              }
            }}
          />
          <aside
            className="app-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={getAcknowledgementDrawerTitle(acknowledgeContext)}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <p className="section-label">Asset acknowledgement</p>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                  {getAcknowledgementDrawerTitle(acknowledgeContext)}
                </h2>
                <p className="text-sm text-[color:var(--text-muted)]">
                  {acknowledgeContext === 'return'
                    ? 'Confirm the return handover and document the returned condition.'
                    : acknowledgeContext === 'replacement'
                      ? 'Confirm the replacement handover and document what you received.'
                      : acknowledgeContext === 'issue_logged'
                        ? 'Confirm the issue log and document the condition you observed.'
                        : acknowledgeContext === 'issue_resolved'
                          ? 'Confirm the issue resolution and document the recovered condition.'
                      : 'Confirm the condition of the asset you received. Evidence is optional, but you can attach multiple images if needed.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!acknowledging) {
                    setAcknowledgeTarget(null);
                    setAcknowledgeContext('receipt');
                    setAcknowledgeNotes('');
                    setAcknowledgeEvidenceFiles([]);
                    setAcknowledgeError(null);
                  }
                }}
                className="btn-secondary !px-4 !py-2"
                disabled={acknowledging}
              >
                Close
              </button>
            </div>

            <div className="mt-6 space-y-4 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
              <div className="grid gap-1">
                <p className="text-sm font-medium text-slate-900">
                  {acknowledgeTarget.asset?.assetName ?? 'Asset'}
                </p>
                <p className="text-sm text-[color:var(--text-muted)]">
                  {acknowledgeTarget.asset?.assetCode ?? 'No code'} |{' '}
                  {formatDisplayDate(acknowledgeTarget.allocationDate)}
                </p>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Notes
                <textarea
                  value={acknowledgeNotes}
                  onChange={(event) => {
                    setAcknowledgeNotes(event.target.value);
                  }}
                  rows={4}
                  className="min-h-28 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-[color:var(--accent)]"
                  placeholder="Optional notes about the received condition, missing items, or accessories"
                />
              </label>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Attach evidence
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => {
                    setAcknowledgeEvidenceFiles(Array.from(event.target.files ?? []));
                  }}
                  className="block w-full rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-slate-700 file:mr-4 file:rounded-full file:border-0 file:bg-[color:var(--surface-muted)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-700"
                />
              </label>

              {acknowledgeEvidenceFiles.length ? (
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                    Selected files
                  </p>
                  <ul className="space-y-1 text-sm text-slate-700">
                    {acknowledgeEvidenceFiles.map((file) => (
                      <li key={`${file.name}-${String(file.size)}`}>{file.name}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-[color:var(--text-muted)]">
                  No evidence attached. You can still submit the acknowledgement.
                </p>
              )}

              {acknowledgeError ? <p className="feedback-error">{acknowledgeError}</p> : null}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={submitAcknowledgement}
                  className="btn-primary !rounded-full !px-5 !py-2"
                  disabled={acknowledging}
                >
                  {acknowledging ? 'Submitting...' : 'Submit confirmation'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!acknowledging) {
                      setAcknowledgeTarget(null);
                      setAcknowledgeContext('receipt');
                      setAcknowledgeNotes('');
                      setAcknowledgeEvidenceFiles([]);
                      setAcknowledgeError(null);
                    }
                  }}
                  className="btn-secondary !rounded-full !px-5 !py-2"
                  disabled={acknowledging}
                >
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}

export function PayslipsTab({ payslips }: { payslips: EssProfileData['payslips'] }) {
  return (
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
              <p className="text-sm text-slate-700">{formatDisplayDate(payslip.createdAt)}</p>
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
  );
}

export function AssetImageViewer({
  imageViewer,
  onClose
}: {
  imageViewer: AssetImageViewerState;
  onClose: () => void;
}) {
  if (!imageViewer) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close image viewer"
        className="app-drawer-backdrop"
        onClick={onClose}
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
          <button type="button" onClick={onClose} className="btn-secondary !px-4 !py-2">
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
  );
}
