'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { InfoCard, PageHeader, SectionCard, SplitPanel } from '@/components/ui/workspace-primitives';
import {
  DEFAULT_TIMEZONE,
  getTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';

type DepartmentOption = {
  id: string;
  name: string;
  code: string | null;
  status: 'active' | 'archived';
};

type OfficeOption = {
  id: string;
  name: string;
  country: string;
  timezone: string;
  status: 'active';
};

type JobTitleOption = {
  id: string;
  title: string;
  description: string | null;
  status: 'active';
};

type ManagerOption = {
  id: string;
  displayName: string;
  email: string;
};

type WorkScheduleOption = {
  id: string;
  name: string;
  timezone: string;
  status: 'active' | 'archived';
};

type EmployeeDetailResponse = {
  id: string;
  displayName: string;
  email: string;
  designation: string | null;
  employeeStatus: 'active' | 'onboarding' | 'probation' | 'on_leave';
  employeeStatusLabel: string;
  accountState: 'activated' | 'need_invitation' | 'disabled';
  accountStateLabel: string;
  office: string | null;
  lineManagerName: string | null;
  manager: ManagerOption | null;
  phone: string | null;
  timezone: string | null;
  address: string | null;
  employeeCode: string | null;
  tenureLabel: string | null;
  joinDate: string | null;
  department: {
    id: string;
    name: string;
  } | null;
  membership: {
    id: string;
    role: 'tenant_admin' | 'employee';
    roleLabel: string | null;
    status: 'active' | 'disabled' | 'invited';
    user: {
      email: string;
    };
  } | null;
  general: {
    firstName: string | null;
    lastName: string | null;
    displayName: string;
    workEmail: string;
    phone: string | null;
    timezone: string | null;
    address: string | null;
  };
  job: {
    employeeCode: string | null;
    joinDate: string | null;
    tenureLabel: string | null;
    designation: string | null;
    office: string | null;
    lineManagerName: string | null;
    department: {
      id: string;
      name: string;
    } | null;
    employeeStatus: 'active' | 'onboarding' | 'probation' | 'on_leave';
    timeline: Array<{
      effectiveDate: string | null;
      jobTitle: string | null;
      lineManagerName: string | null;
      office: string | null;
      employmentType: string;
    }>;
  };
  settings: {
    loginAccessEnabled: boolean;
    accountState: 'activated' | 'need_invitation' | 'disabled';
    accountStateLabel: string;
    loginEmail: string | null;
    loginRole: 'tenant_admin' | 'employee' | null;
    loginRoleLabel: string | null;
    allowPasswordLogin: boolean;
    allowGoogleLogin: boolean;
    allowMicrosoftLogin: boolean;
    timezone: string | null;
  };
  resolvedWorkSchedule: {
    source: 'employee' | 'department' | 'office' | 'tenant';
    sourceLabel: string;
    assignmentId: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
    workSchedule: {
      id: string;
      name: string;
      timezone: string;
      saturdayPattern: string;
      totalWeeklyHoursLabel: string;
    };
  } | null;
};

type EmployeeEditorOptions = {
  departments: DepartmentOption[];
  offices: OfficeOption[];
  jobTitles: JobTitleOption[];
  managers: ManagerOption[];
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

const formatEmployeeAccessError = (message: string) => {
  if (message === 'Temporary password is required when password login is enabled') {
    return 'Enter a temporary password whenever Email and Password login is enabled.';
  }

  if (message === 'Select at least one login method when access is enabled') {
    return 'Choose at least one login method before saving access.';
  }

  return message;
};

type EmployeeDetailProps = {
  employeeId: string;
};

const tabs = ['general', 'job', 'payroll', 'documents', 'settings'] as const;
type EmployeeTab = (typeof tabs)[number];

export function EmployeeDetail({ employeeId }: EmployeeDetailProps) {
  const [employee, setEmployee] = useState<EmployeeDetailResponse | null>(null);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [offices, setOffices] = useState<OfficeOption[]>([]);
  const [jobTitles, setJobTitles] = useState<JobTitleOption[]>([]);
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [workSchedules, setWorkSchedules] = useState<WorkScheduleOption[]>([]);
  const [timezoneOptions] = useState<string[]>(() => getTimezoneOptions());
  const [activeTab, setActiveTab] = useState<EmployeeTab>('general');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [generalForm, setGeneralForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: ''
  });
  const [jobForm, setJobForm] = useState({
    employeeCode: '',
    joinDate: '',
    designation: '',
    departmentId: '',
    office: '',
    managerEmployeeId: '',
    lineManagerName: '',
    employeeStatus: 'active' as EmployeeDetailResponse['employeeStatus']
  });
  const [settingsForm, setSettingsForm] = useState({
    loginAccessEnabled: false,
    loginEmail: '',
    loginRole: 'employee' as 'tenant_admin' | 'employee',
    allowPasswordLogin: true,
    allowGoogleLogin: false,
    allowMicrosoftLogin: false,
    loginPassword: '',
    timezone: ''
  });
  const [scheduleForm, setScheduleForm] = useState({
    workScheduleId: '',
    effectiveFrom: new Date().toISOString().slice(0, 10)
  });

  const loadData = () => {
    startTransition(async () => {
      setError(null);
      try {
        const [employeeResponse, scheduleResponse] = await Promise.all([
          requestJson<{
            employee: EmployeeDetailResponse;
            options: EmployeeEditorOptions;
          }>(`/api/tenant/employees/${employeeId}`),
          requestJson<{ workSchedules: WorkScheduleOption[] }>('/api/tenant/work-schedules')
        ]);

        const nextEmployee = employeeResponse.employee;
        setEmployee(nextEmployee);
        setDepartments(employeeResponse.options.departments);
        setOffices(employeeResponse.options.offices);
        setJobTitles(employeeResponse.options.jobTitles);
        setManagers(
          employeeResponse.options.managers.filter((manager) => manager.id !== nextEmployee.id)
        );
        setWorkSchedules(scheduleResponse.workSchedules.filter((schedule) => schedule.status === 'active'));
        setGeneralForm({
          firstName: nextEmployee.general.firstName ?? '',
          lastName: nextEmployee.general.lastName ?? '',
          email: nextEmployee.general.workEmail,
          phone: nextEmployee.general.phone ?? '',
          address: nextEmployee.general.address ?? ''
        });
        setJobForm({
          employeeCode: nextEmployee.job.employeeCode ?? '',
          joinDate: nextEmployee.job.joinDate ? nextEmployee.job.joinDate.slice(0, 10) : '',
          designation: nextEmployee.job.designation ?? '',
          departmentId: nextEmployee.job.department?.id ?? '',
          office: nextEmployee.job.office ?? '',
          managerEmployeeId: nextEmployee.manager?.id ?? '',
          lineManagerName: nextEmployee.job.lineManagerName ?? '',
          employeeStatus: nextEmployee.job.employeeStatus
        });
        setSettingsForm({
          loginAccessEnabled: nextEmployee.settings.loginAccessEnabled,
          loginEmail: nextEmployee.settings.loginEmail ?? nextEmployee.email,
          loginRole: nextEmployee.settings.loginRole ?? 'employee',
          allowPasswordLogin: nextEmployee.settings.allowPasswordLogin,
          allowGoogleLogin: nextEmployee.settings.allowGoogleLogin,
          allowMicrosoftLogin: nextEmployee.settings.allowMicrosoftLogin,
          loginPassword: '',
          timezone: normalizeTimezone(nextEmployee.settings.timezone) ?? ''
        });
        setScheduleForm((current) => ({
          workScheduleId:
            nextEmployee.resolvedWorkSchedule?.workSchedule.id ?? current.workScheduleId,
          effectiveFrom: new Date().toISOString().slice(0, 10)
        }));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? formatEmployeeAccessError(loadError.message)
            : 'Unable to load employee detail'
        );
      }
    });
  };

  useEffect(() => {
    startTransition(async () => {
      setError(null);
      try {
        const [employeeResponse, scheduleResponse] = await Promise.all([
          requestJson<{
            employee: EmployeeDetailResponse;
            options: EmployeeEditorOptions;
          }>(`/api/tenant/employees/${employeeId}`),
          requestJson<{ workSchedules: WorkScheduleOption[] }>('/api/tenant/work-schedules')
        ]);

        const nextEmployee = employeeResponse.employee;
        setEmployee(nextEmployee);
        setDepartments(employeeResponse.options.departments);
        setOffices(employeeResponse.options.offices);
        setJobTitles(employeeResponse.options.jobTitles);
        setManagers(
          employeeResponse.options.managers.filter((manager) => manager.id !== nextEmployee.id)
        );
        setWorkSchedules(
          scheduleResponse.workSchedules.filter((schedule) => schedule.status === 'active')
        );
        setGeneralForm({
          firstName: nextEmployee.general.firstName ?? '',
          lastName: nextEmployee.general.lastName ?? '',
          email: nextEmployee.general.workEmail,
          phone: nextEmployee.general.phone ?? '',
          address: nextEmployee.general.address ?? ''
        });
        setJobForm({
          employeeCode: nextEmployee.job.employeeCode ?? '',
          joinDate: nextEmployee.job.joinDate ? nextEmployee.job.joinDate.slice(0, 10) : '',
          designation: nextEmployee.job.designation ?? '',
          departmentId: nextEmployee.job.department?.id ?? '',
          office: nextEmployee.job.office ?? '',
          managerEmployeeId: nextEmployee.manager?.id ?? '',
          lineManagerName: nextEmployee.job.lineManagerName ?? '',
          employeeStatus: nextEmployee.job.employeeStatus
        });
        setSettingsForm({
          loginAccessEnabled: nextEmployee.settings.loginAccessEnabled,
          loginEmail: nextEmployee.settings.loginEmail ?? nextEmployee.email,
          loginRole: nextEmployee.settings.loginRole ?? 'employee',
          allowPasswordLogin: nextEmployee.settings.allowPasswordLogin,
          allowGoogleLogin: nextEmployee.settings.allowGoogleLogin,
          allowMicrosoftLogin: nextEmployee.settings.allowMicrosoftLogin,
          loginPassword: '',
          timezone: normalizeTimezone(nextEmployee.settings.timezone) ?? ''
        });
        setScheduleForm((current) => ({
          workScheduleId:
            nextEmployee.resolvedWorkSchedule?.workSchedule.id ?? current.workScheduleId,
          effectiveFrom: new Date().toISOString().slice(0, 10)
        }));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? formatEmployeeAccessError(loadError.message)
            : 'Unable to load employee detail'
        );
      }
    });
  }, [employeeId]);

  const saveSection = (
    body:
      | {
          firstName: string;
          lastName: string;
          email: string;
          phone: string | null;
          address: string | null;
        }
      | {
          employeeCode: string | null;
          joinDate: string | null;
          designation: string | null;
          departmentId: string | null;
          office: string | null;
          managerEmployeeId: string | null;
          lineManagerName: string | null;
          employeeStatus: EmployeeDetailResponse['employeeStatus'];
        }
      | {
          loginAccessEnabled: boolean;
          loginEmail: string | null;
          loginRole: 'tenant_admin' | 'employee';
          allowPasswordLogin?: boolean;
          allowGoogleLogin?: boolean;
          allowMicrosoftLogin?: boolean;
          loginPassword?: string;
          timezone: string | null;
        },
    successMessage: string
  ) => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/employees/${employeeId}`, {
          method: 'PATCH',
          body: JSON.stringify(body)
        });
        setStatusMessage(successMessage);
        loadData();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? formatEmployeeAccessError(saveError.message)
            : 'Unable to save employee section'
        );
      }
    });
  };

  const saveEmployeeScheduleOverride = (endExisting = false) => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        if (
          endExisting &&
          employee?.resolvedWorkSchedule?.source === 'employee' &&
          employee.resolvedWorkSchedule.assignmentId
        ) {
          await requestJson(
            `/api/tenant/work-schedule-assignments/${employee.resolvedWorkSchedule.assignmentId}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                action: 'end',
                effectiveTo: scheduleForm.effectiveFrom
              })
            }
          );
          setStatusMessage('Employee schedule override ended.');
        } else {
          await requestJson('/api/tenant/work-schedule-assignments', {
            method: 'POST',
            body: JSON.stringify({
              workScheduleId: scheduleForm.workScheduleId,
              assigneeType: 'employee',
              assigneeId: employeeId,
              effectiveFrom: scheduleForm.effectiveFrom
            })
          });
          setStatusMessage('Employee schedule override created.');
        }

        loadData();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? formatEmployeeAccessError(saveError.message)
            : 'Unable to save employee schedule override'
        );
      }
    });
  };

  const summaryItems = useMemo(
    () =>
      employee
        ? [
            ['Email', employee.email],
            ['Phone', employee.phone ?? 'Not set'],
            ['Timezone', employee.timezone ?? 'Not set'],
            ['Department', employee.department?.name ?? 'Not linked'],
            ['Office', employee.office ?? 'Not set'],
            ['Line Manager', employee.lineManagerName ?? 'Not set']
          ]
        : [],
    [employee]
  );

  if (!employee) {
    return (
      <div className="space-y-6">
        <PageHeader
          label="Employee detail"
          title="Loading employee"
          subtitle="The employee detail workspace is preparing the General, Job, and Settings surfaces."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Employee detail"
        title={employee.displayName}
        subtitle="The employee detail workspace keeps HR fields, job context, and linked access controls together without collapsing them into one long form."
        actions={
          <Link href="/app/employees" className="btn-secondary no-underline">
            Back to Employees
          </Link>
        }
      />

      <SplitPanel
        main={
          <SectionCard
            label="Employee workspace"
            title="Record details"
            description="Use tabs to move between employee master data, job context, and linked access settings."
          >
            <div className="border-b border-[color:var(--border)]">
              <div className="flex flex-wrap gap-6">
                {tabs.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`tab-button ${activeTab === tab ? 'tab-button-active' : ''}`}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 space-y-6">
              {activeTab === 'general' ? (
                <div className="space-y-6">
                  <SectionCard
                    title="Personal and contact info"
                    description="Capture the employee identity fields that make this the primary HR record."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        First name
                        <input
                          value={generalForm.firstName}
                          onChange={(event) =>
                            setGeneralForm((current) => ({
                              ...current,
                              firstName: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Last name
                        <input
                          value={generalForm.lastName}
                          onChange={(event) =>
                            setGeneralForm((current) => ({
                              ...current,
                              lastName: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Work email
                        <input
                          value={generalForm.email}
                          onChange={(event) =>
                            setGeneralForm((current) => ({
                              ...current,
                              email: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Phone
                        <input
                          value={generalForm.phone}
                          onChange={(event) =>
                            setGeneralForm((current) => ({
                              ...current,
                              phone: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Address
                      <textarea
                        value={generalForm.address}
                        onChange={(event) =>
                          setGeneralForm((current) => ({
                            ...current,
                            address: event.target.value
                          }))
                        }
                        className="control-textarea"
                      />
                    </label>
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() =>
                          saveSection(
                            {
                              firstName: generalForm.firstName,
                              lastName: generalForm.lastName,
                              email: generalForm.email,
                              phone: generalForm.phone || null,
                              address: generalForm.address || null
                            },
                            'General details updated.'
                          )
                        }
                        className="btn-primary"
                      >
                        Save General
                      </button>
                    </div>
                  </SectionCard>
                </div>
              ) : null}

              {activeTab === 'job' ? (
                <div className="space-y-6">
                  <SectionCard
                    title="Current job information"
                    description="Track the current employee assignment while leaving room for future timeline expansion."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Employee code
                        <input
                          value={jobForm.employeeCode}
                          onChange={(event) =>
                            setJobForm((current) => ({
                              ...current,
                              employeeCode: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Join date
                        <input
                          type="date"
                          value={jobForm.joinDate}
                          onChange={(event) =>
                            setJobForm((current) => ({
                              ...current,
                              joinDate: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Job title
                        <select
                          value={jobForm.designation}
                          onChange={(event) =>
                            setJobForm((current) => ({
                              ...current,
                              designation: event.target.value
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">No job title linked</option>
                          {jobTitles.map((jobTitle) => (
                            <option key={jobTitle.id} value={jobTitle.title}>
                              {jobTitle.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Department
                        <select
                          value={jobForm.departmentId}
                          onChange={(event) =>
                            setJobForm((current) => ({
                              ...current,
                              departmentId: event.target.value
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">No department linked</option>
                          {departments.map((department) => (
                            <option key={department.id} value={department.id}>
                              {department.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Office
                        <select
                          value={jobForm.office}
                          onChange={(event) =>
                            setJobForm((current) => ({
                              ...current,
                              office: event.target.value
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">No office linked</option>
                          {offices.map((office) => (
                            <option key={office.id} value={office.name}>
                              {office.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Line manager
                        <select
                          value={jobForm.managerEmployeeId}
                          onChange={(event) =>
                            setJobForm((current) => ({
                              ...current,
                              managerEmployeeId: event.target.value,
                              lineManagerName:
                                managers.find((manager) => manager.id === event.target.value)
                                  ?.displayName ?? ''
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">No manager linked</option>
                          {managers.map((manager) => (
                            <option key={manager.id} value={manager.id}>
                              {manager.displayName}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Employee status
                      <select
                        value={jobForm.employeeStatus}
                        onChange={(event) =>
                          setJobForm((current) => ({
                            ...current,
                            employeeStatus: event.target.value as EmployeeDetailResponse['employeeStatus']
                          }))
                        }
                        className="control-input"
                      >
                        <option value="active">Active</option>
                        <option value="onboarding">Onboarding</option>
                        <option value="probation">Probation</option>
                        <option value="on_leave">On Leave</option>
                      </select>
                    </label>
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() =>
                          saveSection(
                            {
                              employeeCode: jobForm.employeeCode || null,
                              joinDate: jobForm.joinDate || null,
                              designation: jobForm.designation || null,
                              departmentId: jobForm.departmentId || null,
                              office: jobForm.office || null,
                              managerEmployeeId: jobForm.managerEmployeeId || null,
                              lineManagerName: jobForm.lineManagerName || null,
                              employeeStatus: jobForm.employeeStatus
                            },
                            'Job details updated.'
                          )
                        }
                        className="btn-primary"
                      >
                        Save Job
                      </button>
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Current job timeline"
                    description="This is the first timeline block. Full historical job and contract modeling can grow here later."
                  >
                    <div className="table-shell divide-y divide-[color:var(--border)]">
                      {employee.job.timeline.map((timelineEntry, index) => (
                        <div
                          key={`${timelineEntry.effectiveDate ?? 'none'}-${index}`}
                          className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900">
                              {timelineEntry.jobTitle ?? 'Current job'}
                            </p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              Effective:{' '}
                              {timelineEntry.effectiveDate
                                ? timelineEntry.effectiveDate.slice(0, 10)
                                : 'Not set'}
                            </p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              Office: {timelineEntry.office ?? 'Not set'} | Manager:{' '}
                              {timelineEntry.lineManagerName ?? 'Not set'}
                            </p>
                          </div>
                          <div className="flex shrink-0 md:justify-end">
                            <span className="status-pill-neutral whitespace-nowrap">
                              {timelineEntry.employmentType}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Resolved work schedule"
                    description="Attendance will use the schedule and timezone resolved for the target date instead of the employee's current static state."
                  >
                    {employee.resolvedWorkSchedule ? (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="surface-muted p-4">
                          <p className="text-sm font-semibold text-slate-900">
                            {employee.resolvedWorkSchedule.workSchedule.name}
                          </p>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            Source: {employee.resolvedWorkSchedule.sourceLabel}
                          </p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            Timezone: {employee.resolvedWorkSchedule.workSchedule.timezone}
                          </p>
                        </div>
                        <div className="surface-muted p-4">
                          <p className="text-sm text-[color:var(--text-muted)]">
                            Weekly total: {employee.resolvedWorkSchedule.workSchedule.totalWeeklyHoursLabel}
                          </p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            Effective from: {employee.resolvedWorkSchedule.effectiveFrom.slice(0, 10)}
                          </p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            Saturday pattern: {employee.resolvedWorkSchedule.workSchedule.saturdayPattern}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <InfoCard label="No resolved schedule">
                        No active work schedule currently resolves for this employee. Attendance should stay blocked until a tenant default or narrower assignment exists.
                      </InfoCard>
                    )}
                  </SectionCard>
                </div>
              ) : null}

              {activeTab === 'settings' ? (
                <div className="space-y-6">
                  <SectionCard
                    title="Account and access settings"
                    description="Keep login access visibly linked to the employee record without merging access state into HR status."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Employee timezone
                        <select
                          value={settingsForm.timezone}
                          onChange={(event) =>
                            setSettingsForm((current) => ({
                              ...current,
                              timezone: event.target.value
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">Use fallback timezone</option>
                          {timezoneOptions.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="surface-muted p-4">
                        <p className="text-sm font-semibold text-slate-900">Account state</p>
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">{employee.accountStateLabel}</p>
                      </div>
                    </div>

                    <div className="mt-4 surface-muted p-5">
                      <label className="flex items-center gap-3 text-sm font-semibold text-slate-900">
                        <input
                          type="checkbox"
                          checked={settingsForm.loginAccessEnabled}
                          onChange={(event) =>
                            setSettingsForm((current) => ({
                              ...current,
                              loginAccessEnabled: event.target.checked
                            }))
                          }
                          className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                        />
                        Login access enabled
                      </label>
                      <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
                        Disable access here without deleting the employee record or losing future attendance and leave history. Email and Password creates the login immediately. Google and Microsoft approve those providers for this employee email, and the employee claims access the first time they sign in with the matching account.
                      </p>
                    </div>

                    {settingsForm.loginAccessEnabled ? (
                      <div className="mt-4 grid gap-4">
                        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                          Login email
                          <input
                            value={settingsForm.loginEmail}
                            onChange={(event) =>
                              setSettingsForm((current) => ({
                                ...current,
                                loginEmail: event.target.value
                              }))
                            }
                            className="control-input"
                          />
                        </label>
                        <div className="grid gap-3 md:grid-cols-3">
                          <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                            <input
                              type="checkbox"
                              checked={settingsForm.allowPasswordLogin}
                              onChange={(event) =>
                                setSettingsForm((current) => ({
                                  ...current,
                                  allowPasswordLogin: event.target.checked
                                }))
                              }
                              className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                            />
                            Email and Password
                          </label>
                          <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                            <input
                              type="checkbox"
                              checked={settingsForm.allowGoogleLogin}
                              onChange={(event) =>
                                setSettingsForm((current) => ({
                                  ...current,
                                  allowGoogleLogin: event.target.checked
                                }))
                              }
                              className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                            />
                            Google
                          </label>
                          <label className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                            <input
                              type="checkbox"
                              checked={settingsForm.allowMicrosoftLogin}
                              onChange={(event) =>
                                setSettingsForm((current) => ({
                                  ...current,
                                  allowMicrosoftLogin: event.target.checked
                                }))
                              }
                              className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                            />
                            Microsoft
                          </label>
                        </div>
                        <div className="grid gap-4 md:grid-cols-2">
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            App role
                            <select
                              value={settingsForm.loginRole}
                              onChange={(event) =>
                                setSettingsForm((current) => ({
                                  ...current,
                                  loginRole: event.target.value as 'tenant_admin' | 'employee'
                                }))
                              }
                              className="control-input"
                            >
                              <option value="employee">Employee</option>
                              <option value="tenant_admin">Tenant admin</option>
                            </select>
                          </label>
                          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                            Reset password
                            <input
                              type="password"
                              value={settingsForm.loginPassword}
                              onChange={(event) =>
                                setSettingsForm((current) => ({
                                  ...current,
                                  loginPassword: event.target.value
                                }))
                              }
                              className="control-input"
                              placeholder={
                                settingsForm.allowPasswordLogin
                                  ? 'Leave blank to keep current password'
                                  : 'Password not required unless Email and Password is enabled'
                              }
                              disabled={!settingsForm.allowPasswordLogin}
                            />
                          </label>
                        </div>
                        <p className="text-sm leading-7 text-[color:var(--text-muted)]">
                          Email and Password creates login immediately. Google and Microsoft approve those providers for this employee email, and the employee will claim access on first sign-in with the matching account.
                        </p>
                      </div>
                    ) : null}

                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() =>
                          saveSection(
                            {
                              loginAccessEnabled: settingsForm.loginAccessEnabled,
                              loginEmail: settingsForm.loginAccessEnabled
                                ? settingsForm.loginEmail || employee.email
                                : null,
                              loginRole: settingsForm.loginRole,
                              allowPasswordLogin: settingsForm.loginAccessEnabled
                                ? settingsForm.allowPasswordLogin
                                : false,
                              allowGoogleLogin: settingsForm.loginAccessEnabled
                                ? settingsForm.allowGoogleLogin
                                : false,
                              allowMicrosoftLogin: settingsForm.loginAccessEnabled
                                ? settingsForm.allowMicrosoftLogin
                                : false,
                              loginPassword: settingsForm.loginPassword || undefined,
                              timezone: settingsForm.timezone || null
                            },
                            'Settings updated.'
                          )
                        }
                        className="btn-primary"
                      >
                        Save Settings
                      </button>
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Employee schedule override"
                    description="Use this only when the employee needs a schedule different from department, office, or tenant fallback."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Override schedule
                        <select
                          value={scheduleForm.workScheduleId}
                          onChange={(event) =>
                            setScheduleForm((current) => ({
                              ...current,
                              workScheduleId: event.target.value
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">Select a work schedule</option>
                          {workSchedules.map((schedule) => (
                            <option key={schedule.id} value={schedule.id}>
                              {schedule.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Effective from
                        <input
                          type="date"
                          value={scheduleForm.effectiveFrom}
                          onChange={(event) =>
                            setScheduleForm((current) => ({
                              ...current,
                              effectiveFrom: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => saveEmployeeScheduleOverride(false)}
                        disabled={!scheduleForm.workScheduleId}
                        className="btn-primary"
                      >
                        Save Override
                      </button>
                      {employee.resolvedWorkSchedule?.source === 'employee' &&
                      employee.resolvedWorkSchedule.assignmentId ? (
                        <button
                          type="button"
                          onClick={() => saveEmployeeScheduleOverride(true)}
                          className="btn-secondary"
                        >
                          End Current Override
                        </button>
                      ) : null}
                    </div>
                  </SectionCard>
                </div>
              ) : null}

              {activeTab === 'payroll' ? (
                <InfoCard label="Payroll tab">
                  Payroll will be implemented in the dedicated payroll module. The tab is visible now so the employee workspace structure stays stable as that module lands.
                </InfoCard>
              ) : null}

              {activeTab === 'documents' ? (
                <InfoCard label="Documents tab">
                  Employee documents will connect here when the document-management module reaches employee-scoped uploads and categorised file sections.
                </InfoCard>
              ) : null}
            </div>
          </SectionCard>
        }
        aside={
          <div className="space-y-6">
            <SectionCard
              label="Employee summary"
              title={employee.displayName}
              description={employee.designation ?? 'Designation not yet set'}
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={
                      employee.employeeStatus === 'active'
                        ? 'status-pill-success'
                        : employee.employeeStatus === 'on_leave'
                          ? 'status-pill-danger'
                          : employee.employeeStatus === 'probation'
                            ? 'status-pill-warning'
                            : 'status-pill-brand'
                    }
                  >
                    {employee.employeeStatusLabel}
                  </span>
                  <span className="status-pill-neutral">{employee.accountStateLabel}</span>
                </div>
                {summaryItems.map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-3 border-t border-[color:var(--border)] pt-3">
                    <p className="text-sm font-medium text-slate-500">{label}</p>
                    <p className="text-right text-sm text-slate-800">{value}</p>
                  </div>
                ))}
              </div>
            </SectionCard>

            <InfoCard label="Job snapshot">
              <ul className="space-y-3 pl-4">
                <li>Join date: {employee.joinDate ? employee.joinDate.slice(0, 10) : 'Not set'}</li>
                <li>Employee code: {employee.employeeCode ?? 'Not set'}</li>
                <li>Tenure: {employee.tenureLabel ?? 'Not available yet'}</li>
              </ul>
            </InfoCard>
          </div>
        }
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
    </div>
  );
}
