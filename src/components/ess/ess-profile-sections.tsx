'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import {
  InfoCard,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import type { EssProfileData } from '@/modules/ess-portal';
import { formatDisplayDate } from '@/shared/config/date-display';
import { EmployeePhotoUploader } from '@/components/shared/employee-photo-uploader';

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
  acknowledgementSummary: {
    receipt: EssAcknowledgementSummary;
    return: EssAcknowledgementSummary;
    replacement: EssAcknowledgementSummary;
    issueLogged: EssAcknowledgementSummary;
    issueResolved: EssAcknowledgementSummary;
    current: EssAcknowledgementSummary;
    latestRelevantMaintenanceEvent: EssMaintenanceEventSummary | null;
  };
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
    latestMaintenanceEvent?: EssMaintenanceEventSummary | null;
    images: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
    }>;
  } | null;
};

type EssMaintenanceEventSummary = {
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
};

type EssAcknowledgementSummary = {
  context: 'receipt' | 'return' | 'replacement' | 'issue_logged' | 'issue_resolved';
  label: string;
  statusLabel: string;
  required: boolean;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  acknowledgementEventId: string | null;
  evidenceImages: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
  }>;
  maintenanceEventId: string | null;
  maintenanceEvent: EssMaintenanceEventSummary | null;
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

type SelectedAcknowledgementEvidencePreview = {
  id: string;
  file: File;
  previewUrl: string;
};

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

const getAllocationAcknowledgementItems = (allocation: EssAssetAllocation) => [
  allocation.acknowledgementSummary.receipt,
  allocation.acknowledgementSummary.return,
  allocation.acknowledgementSummary.replacement,
  allocation.acknowledgementSummary.issueLogged,
  allocation.acknowledgementSummary.issueResolved
];

const getAcknowledgementEvidenceButtonLabel = (context: AcknowledgementContext) => {
  switch (context) {
    case 'return':
      return 'View return evidence';
    case 'replacement':
      return 'View replacement evidence';
    case 'issue_logged':
      return 'View issue logged evidence';
    case 'issue_resolved':
      return 'View issue resolved evidence';
    case 'maintenance_handover':
      return 'View issue logged evidence';
    case 'repair_return':
      return 'View issue resolved evidence';
    default:
      return 'View receipt evidence';
  }
};

const renderAllocationAcknowledgements = ({
  allocation,
  assetName,
  onOpenImages,
  onOpenAcknowledgement,
  dateDisplaySettings,
  showRecordedAcknowledgements = true,
  allowActions = true
}: {
  allocation: EssAssetAllocation;
  assetName: string;
  onOpenImages: (viewer: NonNullable<AssetImageViewerState>) => void;
  onOpenAcknowledgement: (allocation: EssAssetAllocation, context: AcknowledgementContext) => void;
  dateDisplaySettings: Parameters<typeof formatDisplayDate>[2];
  showRecordedAcknowledgements?: boolean;
  allowActions?: boolean;
}) => {
  const acknowledgementItems = getAllocationAcknowledgementItems(allocation);
  const pendingAcknowledgements = acknowledgementItems.filter(
    (item) => item.required && !item.acknowledged
  );
  const recordedAcknowledgements = acknowledgementItems.filter(
    (item) => item.required && item.acknowledged
  );

  return (
    <div className="space-y-3">
      {pendingAcknowledgements.length ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            Pending acknowledgements
          </p>
          <div className="space-y-2">
            {pendingAcknowledgements.map((item) => (
              <div
                key={`${allocation.id}-${item.context}-pending-${item.maintenanceEventId ?? 'base'}`}
                className="rounded-2xl border border-[color:var(--border)] bg-white px-3 py-3"
              >
                <p className="text-sm font-medium text-slate-800">{item.statusLabel}</p>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  {item.maintenanceEvent
                    ? `${getMaintenanceEventLabel(item.maintenanceEvent.eventType)} on ${formatDisplayDate(item.maintenanceEvent.eventDate, '--', dateDisplaySettings)}`
                    : 'Employee confirmation required'}
                </p>
                {allowActions ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAcknowledgement(allocation, item.context);
                    }}
                    className="btn-primary mt-3 !rounded-full !px-4 !py-2"
                  >
                    {getAcknowledgementActionLabel(item.context)}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-700">No pending acknowledgements.</p>
      )}

      {showRecordedAcknowledgements && recordedAcknowledgements.length ? (
        <div className="space-y-2 border-t border-[color:var(--border)] pt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            Recorded acknowledgements
          </p>
          <div className="space-y-2">
            {recordedAcknowledgements.map((item) => (
              <div
                key={`${allocation.id}-${item.context}-recorded-${item.acknowledgementEventId ?? item.maintenanceEventId ?? 'base'}`}
                className="rounded-2xl border border-[color:var(--border)] bg-white px-3 py-3"
              >
                <p className="text-sm font-medium text-slate-800">{item.statusLabel}</p>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                  {item.acknowledgedAt
                    ? `Recorded on ${formatDisplayDate(item.acknowledgedAt, '--', dateDisplaySettings)}`
                    : 'Recorded'}
                </p>
                {item.evidenceImages.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenImages({
                        title: `${assetName} acknowledgement evidence`,
                        images: item.evidenceImages
                      });
                    }}
                    className="btn-secondary mt-3 !rounded-full !px-4 !py-2"
                  >
                    {getAcknowledgementEvidenceButtonLabel(item.context)} ({item.evidenceImages.length})
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export function ProfileOverviewTab({
  profile,
  currentAddress,
  commuteAddress,
  commuteSameAsCurrent,
  pending,
  onPhotoUpload,
  onPhotoRemove
}: {
  profile: EssProfileData['profile'];
  currentAddress: EssProfileData['profile']['currentAddress'];
  commuteAddress: EssProfileData['profile']['commuteAddress'];
  commuteSameAsCurrent: boolean;
  pending: boolean;
  onPhotoUpload: (file: File) => void;
  onPhotoRemove: () => void;
}) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  return (
    <SplitPanel
      main={
        <SectionCard
          title="Personal details"
          description="View your employee profile and address details."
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
            <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <span>Phone</span>
              <div className="surface-muted px-4 py-3 text-slate-800">
                {valueOrFallback(profile.phone)}
              </div>
            </div>
            <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <span>Date of birth</span>
              <div className="surface-muted px-4 py-3 text-slate-800">
                {profile.dateOfBirth
                  ? formatDisplayDate(profile.dateOfBirth, 'Not set', dateDisplaySettings)
                  : 'Not set'}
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

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
              <p className="section-label">Current address</p>
              <div className="mt-3 grid gap-3">
                {renderRows([
                  { label: 'Street / house / apartment', value: currentAddress.streetName },
                  { label: 'Landmark', value: currentAddress.landmark },
                  { label: 'City', value: currentAddress.city },
                  { label: 'District', value: currentAddress.district },
                  { label: 'State / province / region', value: currentAddress.state },
                  { label: 'Postal code', value: currentAddress.postalCode },
                  { label: 'Country', value: currentAddress.country }
                ])}
              </div>
            </div>
            <div className="rounded-[var(--radius-lg)] border border-[color:var(--border)] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="section-label">Commute address</p>
                {commuteSameAsCurrent ? (
                  <span className="status-pill-neutral">Same as current</span>
                ) : null}
              </div>
              <div className="mt-3 grid gap-3">
                {renderRows([
                  { label: 'Street / house / apartment', value: commuteAddress.streetName },
                  { label: 'Landmark', value: commuteAddress.landmark },
                  { label: 'City', value: commuteAddress.city },
                  { label: 'District', value: commuteAddress.district },
                  { label: 'State / province / region', value: commuteAddress.state },
                  { label: 'Postal code', value: commuteAddress.postalCode },
                  { label: 'Country', value: commuteAddress.country }
                ])}
              </div>
            </div>
          </div>
        </SectionCard>
      }
      aside={
        <div className="space-y-6">
          <SectionCard title={profile.displayName} description={valueOrFallback(profile.designation)}>
            <div className="space-y-4">
              <EmployeePhotoUploader
                displayName={profile.displayName}
                profilePhotoUrl={profile.profilePhotoUrl}
                pending={pending}
                onFileSelected={onPhotoUpload}
                onRemove={onPhotoRemove}
              />
              <div className="flex flex-wrap items-center gap-3">
                <span className="status-pill-success">{profile.employeeStatus}</span>
                <span className="status-pill-neutral">{profile.employmentStatus}</span>
              </div>
              {renderRows([
                { label: 'Work email', value: profile.email },
                { label: 'Phone', value: profile.phone },
                { label: 'Department', value: profile.departmentName },
                { label: 'Office', value: profile.office },
                { label: 'Line manager', value: profile.lineManagerName },
                {
                  label: 'Join date',
                  value: formatDisplayDate(profile.joinDate, 'Not set', dateDisplaySettings)
                },
                { label: 'Tenure', value: profile.tenureLabel }
              ])}
            </div>
          </SectionCard>

          <InfoCard label="Editable in profile">
            You can update your profile photo here. Contact HR for changes to phone, address,
            name, email, job details, or work schedule.
          </InfoCard>
        </div>
      }
    />
  );
}

export function EmploymentTab({ profile }: { profile: EssProfileData['profile'] }) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  return (
    <SectionCard
      title="Employment details"
      description="Your current employee and job information."
    >
      <div className="grid gap-4 md:grid-cols-2">
        {renderRows([
          { label: 'Employee code', value: profile.employeeCode },
          { label: 'Join date', value: formatDisplayDate(profile.joinDate, 'Not set', dateDisplaySettings) },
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
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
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
            {
              label: 'Effective from',
              value: formatDisplayDate(schedule.effectiveFrom, 'Not set', dateDisplaySettings)
            },
            {
              label: 'Effective to',
              value: formatDisplayDate(schedule.effectiveTo, 'Not set', dateDisplaySettings)
            },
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

export function DocumentsTab({ documents, onAcknowledged }: { documents: EssProfileData['documents']; onAcknowledged: () => Promise<void> }) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [selectedDocument, setSelectedDocument] = useState<EssProfileData['documents'][number] | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitAcknowledgement = async () => {
    if (!selectedDocument || !confirmed) return;
    setSubmitting(true); setError(null);
    try {
      const response = await fetch(`/api/ess/profile/documents/${selectedDocument.id}/acknowledge`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: selectedDocument.version, confirmed: true })
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'object' && payload.error !== null && 'message' in payload.error ? String(payload.error.message) : 'Unable to acknowledge document');
      await onAcknowledged(); setSelectedDocument(null); setConfirmed(false);
    } catch (submissionError) { setError(submissionError instanceof Error ? submissionError.message : 'Unable to acknowledge document'); }
    finally { setSubmitting(false); }
  };
  return (
    <SectionCard title="Documents" description="Employee-visible documents shared by HR.">
      {documents.length ? (
        <div className="table-shell">
          <div className="table-grid-header lg:grid-cols-[1.1fr_1.1fr_0.8fr_0.8fr_0.65fr]">
            <span>Document</span>
            <span>Category</span>
            <span>Added</span>
            <span>Acknowledgement</span>
            <span>Action</span>
          </div>
          {documents.map((document) => (
            <div
              key={document.id}
              className="table-grid-row lg:grid-cols-[1.1fr_1.1fr_0.8fr_0.8fr_0.65fr]"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{document.title}</p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {document.fileName ?? 'Document file'}
                </p>
              </div>
              <p className="text-sm text-slate-700">{document.category.name}</p>
              <p className="text-sm text-slate-700">
                {formatDisplayDate(document.createdAt, '--', dateDisplaySettings)}
              </p>
              <div className="text-sm text-slate-700">
                {!document.acknowledgementRequired ? 'Not required' : document.acknowledgementStatus === 'acknowledged' ? `Acknowledged ${formatDisplayDate(document.acknowledgedAt, '--', dateDisplaySettings)}` : <button type="button" className="btn-secondary" onClick={() => { setSelectedDocument(document); setConfirmed(false); setError(null); }}>Acknowledge</button>}
              </div>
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
      {selectedDocument ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" role="presentation">
          <button type="button" aria-label="Close acknowledgement" className="absolute inset-0" onClick={() => setSelectedDocument(null)} />
          <section role="dialog" aria-modal="true" aria-label="Acknowledge document" className="relative z-10 h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-slate-900">Acknowledge document</h2>
            <p className="mt-4 font-medium">{selectedDocument.title} · Version {selectedDocument.version}</p>
            <p className="mt-1 text-sm text-slate-600">{selectedDocument.category.name}</p>
            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-800">Files covered by this acknowledgement</p>
              <ul className="mt-2 space-y-2">
                {selectedDocument.attachments.map((attachment) => (
                  <li key={attachment.id}>
                    <a className="text-sm text-[color:var(--brand)] underline" href={attachment.fileUrl} target="_blank" rel="noreferrer">
                      View {attachment.fileName ?? 'document attachment'}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-5 text-sm text-slate-700">I confirm that I have reviewed this document and acknowledge the current version.</p>
            <label className="mt-4 flex items-start gap-3 text-sm text-slate-700"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />I confirm my acknowledgement.</label>
            {error ? <p role="alert" className="mt-3 text-sm text-red-700">{error}</p> : null}
            <div className="mt-6 flex gap-3"><button type="button" className="btn-primary" disabled={!confirmed || submitting} onClick={submitAcknowledgement}>{submitting ? 'Submitting…' : 'Confirm acknowledgement'}</button><button type="button" className="btn-secondary" onClick={() => setSelectedDocument(null)}>Cancel</button></div>
          </section>
        </div>
      ) : null}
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
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [acknowledgeTarget, setAcknowledgeTarget] = useState<EssAssetAllocation | null>(null);
  const [acknowledgeContext, setAcknowledgeContext] =
    useState<AcknowledgementContext>('receipt');
  const [acknowledgeNotes, setAcknowledgeNotes] = useState('');
  const [acknowledgeEvidenceFiles, setAcknowledgeEvidenceFiles] = useState<File[]>([]);
  const [acknowledging, setAcknowledging] = useState(false);
  const [acknowledgeError, setAcknowledgeError] = useState<string | null>(null);
  const [acknowledgeEvidencePreviews, setAcknowledgeEvidencePreviews] = useState<
    SelectedAcknowledgementEvidencePreview[]
  >([]);

  useEffect(() => {
    const previews = acknowledgeEvidenceFiles.map((file, index) => ({
      id: `${file.name}-${String(file.size)}-${String(index)}`,
      file,
      previewUrl: URL.createObjectURL(file)
    }));

    setAcknowledgeEvidencePreviews(previews);

    return () => {
      previews.forEach((preview) => {
        URL.revokeObjectURL(preview.previewUrl);
      });
    };
  }, [acknowledgeEvidenceFiles]);

  const resetAcknowledgementDrawer = () => {
    setAcknowledgeTarget(null);
    setAcknowledgeContext('receipt');
    setAcknowledgeNotes('');
    setAcknowledgeEvidenceFiles([]);
    setAcknowledgeError(null);
  };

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

  const removeAcknowledgementEvidenceFile = (previewId: string) => {
    setAcknowledgeEvidenceFiles((current) =>
      current.filter((file, index) => `${file.name}-${String(file.size)}-${String(index)}` !== previewId)
    );
  };

  const submitAcknowledgement = () => {
    if (!acknowledgeTarget) {
      return;
    }

    setAcknowledgeError(null);
    if (!acknowledgeNotes.trim()) {
      setAcknowledgeError('Notes are required');
      return;
    }

    if (acknowledgeEvidenceFiles.length === 0) {
      setAcknowledgeError('At least one evidence image is required');
      return;
    }

    setAcknowledging(true);
    void (async () => {
      try {
        const formData = new FormData();
        formData.set('allocationId', acknowledgeTarget.id);
        formData.set('acknowledgementContext', acknowledgeContext);
        formData.set('notes', acknowledgeNotes.trim());
        acknowledgeEvidenceFiles.forEach((file) => {
          formData.append('evidence', file);
        });

        await requestForm<{ allocation: EssAssetAllocation }>(
          '/api/ess/profile/assets/acknowledge',
          formData
        );

        resetAcknowledgementDrawer();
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
                const latestMaintenanceEvent =
                  allocation.acknowledgementSummary.latestRelevantMaintenanceEvent ?? asset?.latestMaintenanceEvent ?? null;
                const maintenanceEventImages = latestMaintenanceEvent?.images ?? [];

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
                      {formatDisplayDate(allocation.allocationDate, '--', dateDisplaySettings)}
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
                            {formatDisplayDate(latestMaintenanceEvent.eventDate, '--', dateDisplaySettings)}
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
                      {renderAllocationAcknowledgements({
                        allocation,
                        assetName: asset?.assetName ?? 'Asset',
                        onOpenImages,
                        onOpenAcknowledgement: openAcknowledgementDrawer,
                        dateDisplaySettings,
                        showRecordedAcknowledgements: false
                      })}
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
              <div className="table-grid-header lg:grid-cols-[1.1fr_0.8fr_0.8fr_0.8fr_0.8fr_1fr]">
                <span>Asset</span>
                <span>Allocated</span>
                <span>Returned</span>
                <span>Status</span>
                <span>Images</span>
                <span>Notes</span>
              </div>
              {filteredAssetHistory.map((allocation) => {
                const asset = allocation.asset;
                const latestMaintenanceEvent =
                  allocation.acknowledgementSummary.latestRelevantMaintenanceEvent ?? asset?.latestMaintenanceEvent ?? null;

                return (
                  <div
                    key={allocation.id}
                    className="table-grid-row lg:grid-cols-[1.1fr_0.8fr_0.8fr_0.8fr_0.8fr_1fr]"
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
                      {formatDisplayDate(allocation.allocationDate, '--', dateDisplaySettings)}
                    </p>
                    <p className="text-sm text-slate-700">
                      {allocation.actualReturnDate
                        ? formatDisplayDate(allocation.actualReturnDate, '--', dateDisplaySettings)
                        : '-'}
                    </p>
                    <span
                      className={
                        latestMaintenanceEvent?.eventType === 'issue_logged' ||
                        latestMaintenanceEvent?.eventType === 'issue_resolved'
                          ? 'status-pill-warning'
                          : allocation.status === 'active'
                            ? 'status-pill-brand'
                            : 'status-pill-neutral'
                      }
                    >
                      {getAllocationLifecycleLabel(allocation)}
                    </span>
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
                resetAcknowledgementDrawer();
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
                          : 'Confirm the condition of the asset you received and attach supporting evidence.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!acknowledging) {
                    resetAcknowledgementDrawer();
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
                  {formatDisplayDate(acknowledgeTarget.allocationDate, '--', dateDisplaySettings)}
                </p>
              </div>

              <label className="grid gap-2 text-sm text-red-600">
                Notes *
                <textarea
                  value={acknowledgeNotes}
                  onChange={(event) => {
                    setAcknowledgeNotes(event.target.value);
                  }}
                  rows={4}
                  className="min-h-28 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-[color:var(--accent)]"
                  placeholder="Describe the condition, visible issues, missing items, or accessories"
                  required
                />
              </label>

              <label className="grid gap-2 text-sm text-red-600">
                Attach evidence *
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => {
                    const selectedFiles = Array.from(event.target.files ?? []);
                    setAcknowledgeEvidenceFiles((current) => [
                      ...current,
                      ...selectedFiles
                    ]);
                    event.target.value = '';
                  }}
                  className="block w-full rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-slate-700 file:mr-4 file:rounded-full file:border-0 file:bg-[color:var(--surface-muted)] file:px-4 file:py-2 file:text-sm file:font-medium file:text-slate-700"
                  required
                />
              </label>

              {acknowledgeEvidencePreviews.length ? (
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                    Selected evidence
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {acknowledgeEvidencePreviews.map((preview) => (
                      <div
                        key={preview.id}
                        className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white"
                      >
                        <div className="relative aspect-[4/3] w-full bg-slate-100">
                          <Image
                            src={preview.previewUrl}
                            alt={preview.file.name}
                            fill
                            className="object-cover"
                            unoptimized
                          />
                        </div>
                        <div className="flex items-center justify-between gap-3 p-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-800">
                              {preview.file.name}
                            </p>
                            <p className="text-xs text-[color:var(--text-muted)]">
                              {Math.max(1, Math.round(preview.file.size / 1024))} KB
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              removeAcknowledgementEvidenceFile(preview.id);
                            }}
                            className="btn-secondary !rounded-full !px-3 !py-2"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[color:var(--text-muted)]">
                  Add at least one image before submitting the acknowledgement.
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
                      resetAcknowledgementDrawer();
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
    <SectionCard title="Payslips" description="Published payslips available for review.">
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
              <Link
                href={`/ess/profile/payslips/${payslip.id}`}
                className="btn-secondary no-underline"
              >
                View details
              </Link>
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
