'use client';

import { useState, useTransition } from 'react';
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
  { value: 'payslips', label: 'Payslips' }
] as const;

type EssProfileTab = (typeof tabs)[number]['value'];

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

  const { profile, schedule, documents, payslips } = profileData;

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

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
    </div>
  );
}
