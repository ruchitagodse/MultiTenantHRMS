'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  InfoCard,
  PageHeader,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';
import {
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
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

type EmployeeDocumentCategory = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  visibleToEmployeeByDefault: boolean;
  sortOrder: number;
};

type EmployeeDocument = {
  id: string;
  title: string;
  fileName: string | null;
  fileUrl: string;
  mimeType: string | null;
  notes: string | null;
  visibleToEmployee: boolean;
  createdAt: string;
  category: EmployeeDocumentCategory;
};

type EmployeePayslip = {
  id: string;
  payMonth: number;
  payYear: number;
  title: string;
  fileName: string | null;
  fileUrl: string;
  visibleToEmployee: boolean;
  createdAt: string;
};

type EmployeeDetailResponse = {
  id: string;
  displayName: string;
  email: string;
  designation: string | null;
  dateOfBirth: string | null;
  gender: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null;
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
  employmentStatus: 'active' | 'inactive' | 'resigned' | 'terminated';
  employmentStatusLabel: string;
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
    dateOfBirth: string | null;
    gender: 'male' | 'female' | 'other' | 'prefer_not_to_say' | null;
    timezone: string | null;
    address: string | null;
  };
  employment: {
    employeeCode: string | null;
    joinDate: string | null;
    tenureLabel: string | null;
    joiningCompanyName: string | null;
    designation: string | null;
    office: string | null;
    workMode: 'wfo' | 'wfh' | 'hybrid' | null;
    standardWorkingDays: number | null;
    plannedConfirmationDate: string | null;
    actualConfirmationDate: string | null;
    oneYearCompletionDate: string | null;
    oneYearSalaryRevisionDate: string | null;
    lineManagerName: string | null;
    department: {
      id: string;
      name: string;
    } | null;
    employeeStatus: 'active' | 'onboarding' | 'probation' | 'on_leave';
    employmentStatus: 'active' | 'inactive' | 'resigned' | 'terminated';
    timeline: Array<{
      effectiveDate: string | null;
      jobTitle: string | null;
      lineManagerName: string | null;
      office: string | null;
      employmentType: string;
    }>;
  };
  compliance: {
    panNumber: string | null;
    aadhaarNumber: string | null;
    uanNumber: string | null;
    epsAccountNumber: string | null;
  };
  banking: {
    bankName: string | null;
    bankIfscCode: string | null;
    bankAccountNumber: string | null;
  };
  exit: {
    employmentStatus: 'active' | 'inactive' | 'resigned' | 'terminated';
    resignationDate: string | null;
    lastWorkingDay: string | null;
    fullAndFinalSettlementDate: string | null;
    experienceLetterSerialNumber: string | null;
    relievingLetterSerialNumber: string | null;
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

const tabs = [
  { value: 'general', label: 'General' },
  { value: 'employment', label: 'Employment' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'banking', label: 'Banking' },
  { value: 'documents', label: 'Documents' },
  { value: 'payslips', label: 'Payslips' },
  { value: 'exit', label: 'Exit' },
  { value: 'settings', label: 'Settings' }
] as const;

type EmployeeTab = (typeof tabs)[number]['value'];

export function EmployeeDetail({ employeeId }: EmployeeDetailProps) {
  const [employee, setEmployee] = useState<EmployeeDetailResponse | null>(null);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [offices, setOffices] = useState<OfficeOption[]>([]);
  const [jobTitles, setJobTitles] = useState<JobTitleOption[]>([]);
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [workSchedules, setWorkSchedules] = useState<WorkScheduleOption[]>([]);
  const [documentCategories, setDocumentCategories] = useState<EmployeeDocumentCategory[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  const [payslips, setPayslips] = useState<EmployeePayslip[]>([]);
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [activeTab, setActiveTab] = useState<EmployeeTab>('general');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [generalForm, setGeneralForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: '' as '' | 'male' | 'female' | 'other' | 'prefer_not_to_say',
    address: ''
  });

  const [employmentForm, setEmploymentForm] = useState({
    employeeCode: '',
    joinDate: '',
    joiningCompanyName: '',
    designation: '',
    departmentId: '',
    office: '',
    managerEmployeeId: '',
    lineManagerName: '',
    workMode: '' as '' | 'wfo' | 'wfh' | 'hybrid',
    standardWorkingDays: '',
    plannedConfirmationDate: '',
    actualConfirmationDate: '',
    oneYearCompletionDate: '',
    oneYearSalaryRevisionDate: '',
    employeeStatus: 'active' as EmployeeDetailResponse['employeeStatus']
  });

  const [complianceForm, setComplianceForm] = useState({
    panNumber: '',
    aadhaarNumber: '',
    uanNumber: '',
    epsAccountNumber: ''
  });

  const [bankingForm, setBankingForm] = useState({
    bankName: '',
    bankIfscCode: '',
    bankAccountNumber: ''
  });

  const [categoryForm, setCategoryForm] = useState({
    name: '',
    code: '',
    description: '',
    visibleToEmployeeByDefault: true
  });

  const [documentForm, setDocumentForm] = useState({
    categoryId: '',
    title: '',
    fileName: '',
    fileUrl: '',
    mimeType: '',
    notes: '',
    visibleToEmployee: true
  });

  const [payslipForm, setPayslipForm] = useState({
    payMonth: new Date().getMonth() + 1,
    payYear: new Date().getFullYear(),
    title: '',
    fileName: '',
    fileUrl: '',
    visibleToEmployee: true
  });

  const [exitForm, setExitForm] = useState({
    employmentStatus: 'active' as EmployeeDetailResponse['exit']['employmentStatus'],
    resignationDate: '',
    lastWorkingDay: '',
    fullAndFinalSettlementDate: '',
    experienceLetterSerialNumber: '',
    relievingLetterSerialNumber: ''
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

  const loadData = useCallback(() => {
    startTransition(async () => {
      setError(null);
      try {
        const [
          employeeResponse,
          scheduleResponse,
          categoryResponse,
          documentsResponse,
          payslipsResponse
        ] = await Promise.all([
          requestJson<{
            employee: EmployeeDetailResponse;
            options: EmployeeEditorOptions;
          }>(`/api/tenant/employees/${employeeId}`),
          requestJson<{ workSchedules: WorkScheduleOption[] }>('/api/tenant/work-schedules'),
          requestJson<{ categories: EmployeeDocumentCategory[] }>(
            '/api/tenant/employee-document-categories'
          ),
          requestJson<{ documents: EmployeeDocument[] }>(
            `/api/tenant/employees/${employeeId}/documents`
          ),
          requestJson<{ payslips: EmployeePayslip[] }>(
            `/api/tenant/employees/${employeeId}/payslips`
          )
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
        setDocumentCategories(categoryResponse.categories);
        setDocuments(documentsResponse.documents);
        setPayslips(payslipsResponse.payslips);

        setGeneralForm({
          firstName: nextEmployee.general.firstName ?? '',
          lastName: nextEmployee.general.lastName ?? '',
          email: nextEmployee.general.workEmail,
          phone: nextEmployee.general.phone ?? '',
          dateOfBirth: nextEmployee.general.dateOfBirth?.slice(0, 10) ?? '',
          gender: nextEmployee.general.gender ?? '',
          address: nextEmployee.general.address ?? ''
        });

        setEmploymentForm({
          employeeCode: nextEmployee.employment.employeeCode ?? '',
          joinDate: nextEmployee.employment.joinDate?.slice(0, 10) ?? '',
          joiningCompanyName: nextEmployee.employment.joiningCompanyName ?? '',
          designation: nextEmployee.employment.designation ?? '',
          departmentId: nextEmployee.employment.department?.id ?? '',
          office: nextEmployee.employment.office ?? '',
          managerEmployeeId: nextEmployee.manager?.id ?? '',
          lineManagerName: nextEmployee.employment.lineManagerName ?? '',
          workMode: nextEmployee.employment.workMode ?? '',
          standardWorkingDays:
            nextEmployee.employment.standardWorkingDays?.toString() ?? '',
          plannedConfirmationDate:
            nextEmployee.employment.plannedConfirmationDate?.slice(0, 10) ?? '',
          actualConfirmationDate:
            nextEmployee.employment.actualConfirmationDate?.slice(0, 10) ?? '',
          oneYearCompletionDate:
            nextEmployee.employment.oneYearCompletionDate?.slice(0, 10) ?? '',
          oneYearSalaryRevisionDate:
            nextEmployee.employment.oneYearSalaryRevisionDate?.slice(0, 10) ?? '',
          employeeStatus: nextEmployee.employment.employeeStatus
        });

        setComplianceForm({
          panNumber: nextEmployee.compliance.panNumber ?? '',
          aadhaarNumber: nextEmployee.compliance.aadhaarNumber ?? '',
          uanNumber: nextEmployee.compliance.uanNumber ?? '',
          epsAccountNumber: nextEmployee.compliance.epsAccountNumber ?? ''
        });

        setBankingForm({
          bankName: nextEmployee.banking.bankName ?? '',
          bankIfscCode: nextEmployee.banking.bankIfscCode ?? '',
          bankAccountNumber: nextEmployee.banking.bankAccountNumber ?? ''
        });
        setDocumentForm((current) => ({
          ...current,
          categoryId: categoryResponse.categories[0]?.id ?? ''
        }));

        setExitForm({
          employmentStatus: nextEmployee.exit.employmentStatus,
          resignationDate: nextEmployee.exit.resignationDate?.slice(0, 10) ?? '',
          lastWorkingDay: nextEmployee.exit.lastWorkingDay?.slice(0, 10) ?? '',
          fullAndFinalSettlementDate:
            nextEmployee.exit.fullAndFinalSettlementDate?.slice(0, 10) ?? '',
          experienceLetterSerialNumber:
            nextEmployee.exit.experienceLetterSerialNumber ?? '',
          relievingLetterSerialNumber: nextEmployee.exit.relievingLetterSerialNumber ?? ''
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

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const saveSection = (body: Record<string, unknown>, successMessage: string) => {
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

  const createCategory = () => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await requestJson('/api/tenant/employee-document-categories', {
          method: 'POST',
          body: JSON.stringify(categoryForm)
        });
        setCategoryForm({
          name: '',
          code: '',
          description: '',
          visibleToEmployeeByDefault: true
        });
        setStatusMessage('Document category created.');
        loadData();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to create category');
      }
    });
  };

  const createDocument = () => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/employees/${employeeId}/documents`, {
          method: 'POST',
          body: JSON.stringify(documentForm)
        });
        setDocumentForm((current) => ({
          ...current,
          title: '',
          fileName: '',
          fileUrl: '',
          mimeType: '',
          notes: '',
          visibleToEmployee: true
        }));
        setStatusMessage('Employee document saved.');
        loadData();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save document');
      }
    });
  };

  const createPayslip = () => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/employees/${employeeId}/payslips`, {
          method: 'POST',
          body: JSON.stringify(payslipForm)
        });
        setPayslipForm((current) => ({
          ...current,
          title: '',
          fileName: '',
          fileUrl: '',
          visibleToEmployee: true
        }));
        setStatusMessage('Payslip saved.');
        loadData();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save payslip');
      }
    });
  };

  const summaryItems = useMemo(
    () =>
      employee
        ? [
            ['Email', employee.email],
            ['Phone', employee.phone ?? 'Not set'],
            ['Birth date', employee.dateOfBirth ? employee.dateOfBirth.slice(0, 10) : 'Not set'],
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
          subtitle="The employee detail workspace is preparing the employee master surfaces."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label="Employee detail"
        title={employee.displayName}
        subtitle="Maintain employee master data, compliance, banking, exit records, and linked access controls in one workspace."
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
            description="Use tabs to move between employee master sections instead of one long form."
          >
            <div className="border-b border-[color:var(--border)]">
              <div className="flex flex-wrap gap-6">
                {tabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setActiveTab(tab.value)}
                    className={`tab-button ${activeTab === tab.value ? 'tab-button-active' : ''}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 space-y-6">
              {activeTab === 'general' ? (
                <SectionCard
                  title="Personal and contact info"
                  description="Capture identity and contact data, including birth date."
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
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Birth date
                      <input
                        type="date"
                        value={generalForm.dateOfBirth}
                        onChange={(event) =>
                          setGeneralForm((current) => ({
                            ...current,
                            dateOfBirth: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Gender
                      <select
                        value={generalForm.gender}
                        onChange={(event) =>
                          setGeneralForm((current) => ({
                            ...current,
                            gender: event.target.value as typeof current.gender
                          }))
                        }
                        className="control-input"
                      >
                        <option value="">Not set</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                        <option value="prefer_not_to_say">Prefer not to say</option>
                      </select>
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
                            dateOfBirth: generalForm.dateOfBirth || null,
                            gender: generalForm.gender || null,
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
              ) : null}

              {activeTab === 'employment' ? (
                <div className="space-y-6">
                  <SectionCard
                    title="Employment and assignment"
                    description="Track assignment, lifecycle milestones, and core employment context."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Employee code
                        <input
                          value={employmentForm.employeeCode}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              employeeCode: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Joining company
                        <input
                          value={employmentForm.joiningCompanyName}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              joiningCompanyName: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Join date
                        <input
                          type="date"
                          value={employmentForm.joinDate}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              joinDate: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Work mode
                        <select
                          value={employmentForm.workMode}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              workMode: event.target.value as typeof current.workMode
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">Not set</option>
                          <option value="wfo">Work from office</option>
                          <option value="wfh">Work from home</option>
                          <option value="hybrid">Hybrid</option>
                        </select>
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Job title
                        <select
                          value={employmentForm.designation}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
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
                          value={employmentForm.departmentId}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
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
                          value={employmentForm.office}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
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
                          value={employmentForm.managerEmployeeId}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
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
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Standard working days
                        <input
                          type="number"
                          min="0"
                          max="31"
                          value={employmentForm.standardWorkingDays}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              standardWorkingDays: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Employee status
                        <select
                          value={employmentForm.employeeStatus}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              employeeStatus: event.target.value as typeof current.employeeStatus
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
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Planned confirmation date
                        <input
                          type="date"
                          value={employmentForm.plannedConfirmationDate}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              plannedConfirmationDate: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Actual confirmation date
                        <input
                          type="date"
                          value={employmentForm.actualConfirmationDate}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              actualConfirmationDate: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        1-year completion date
                        <input
                          type="date"
                          value={employmentForm.oneYearCompletionDate}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              oneYearCompletionDate: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        1-year salary revision date
                        <input
                          type="date"
                          value={employmentForm.oneYearSalaryRevisionDate}
                          onChange={(event) =>
                            setEmploymentForm((current) => ({
                              ...current,
                              oneYearSalaryRevisionDate: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() =>
                          saveSection(
                            {
                              employeeCode: employmentForm.employeeCode || null,
                              joinDate: employmentForm.joinDate || null,
                              joiningCompanyName: employmentForm.joiningCompanyName || null,
                              designation: employmentForm.designation || null,
                              departmentId: employmentForm.departmentId || null,
                              office: employmentForm.office || null,
                              managerEmployeeId: employmentForm.managerEmployeeId || null,
                              lineManagerName: employmentForm.lineManagerName || null,
                              workMode: employmentForm.workMode || null,
                              standardWorkingDays: employmentForm.standardWorkingDays
                                ? Number(employmentForm.standardWorkingDays)
                                : null,
                              plannedConfirmationDate:
                                employmentForm.plannedConfirmationDate || null,
                              actualConfirmationDate:
                                employmentForm.actualConfirmationDate || null,
                              oneYearCompletionDate:
                                employmentForm.oneYearCompletionDate || null,
                              oneYearSalaryRevisionDate:
                                employmentForm.oneYearSalaryRevisionDate || null,
                              employeeStatus: employmentForm.employeeStatus
                            },
                            'Employment details updated.'
                          )
                        }
                        className="btn-primary"
                      >
                        Save Employment
                      </button>
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Current job timeline"
                    description="This first timeline row reflects the current assignment state."
                  >
                    <div className="table-shell divide-y divide-[color:var(--border)]">
                      {employee.employment.timeline.map((timelineEntry, index) => (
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
                    description="Attendance will use the schedule and timezone resolved for the target date."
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
                            Weekly total:{' '}
                            {employee.resolvedWorkSchedule.workSchedule.totalWeeklyHoursLabel}
                          </p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            Effective from:{' '}
                            {employee.resolvedWorkSchedule.effectiveFrom.slice(0, 10)}
                          </p>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            Saturday pattern:{' '}
                            {employee.resolvedWorkSchedule.workSchedule.saturdayPattern}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <InfoCard label="No resolved schedule">
                        No active work schedule currently resolves for this employee.
                      </InfoCard>
                    )}
                  </SectionCard>
                </div>
              ) : null}

              {activeTab === 'compliance' ? (
                <SectionCard
                  title="Statutory and compliance details"
                  description="Store statutory identifiers separately from the basic HR profile."
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      PAN number
                      <input
                        value={complianceForm.panNumber}
                        onChange={(event) =>
                          setComplianceForm((current) => ({
                            ...current,
                            panNumber: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Aadhaar number
                      <input
                        value={complianceForm.aadhaarNumber}
                        onChange={(event) =>
                          setComplianceForm((current) => ({
                            ...current,
                            aadhaarNumber: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      UAN number
                      <input
                        value={complianceForm.uanNumber}
                        onChange={(event) =>
                          setComplianceForm((current) => ({
                            ...current,
                            uanNumber: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      EPS account number
                      <input
                        value={complianceForm.epsAccountNumber}
                        onChange={(event) =>
                          setComplianceForm((current) => ({
                            ...current,
                            epsAccountNumber: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() =>
                        saveSection(
                          {
                            panNumber: complianceForm.panNumber || null,
                            aadhaarNumber: complianceForm.aadhaarNumber || null,
                            uanNumber: complianceForm.uanNumber || null,
                            epsAccountNumber: complianceForm.epsAccountNumber || null
                          },
                          'Compliance details updated.'
                        )
                      }
                      className="btn-primary"
                    >
                      Save Compliance
                    </button>
                  </div>
                </SectionCard>
              ) : null}

              {activeTab === 'banking' ? (
                <SectionCard
                  title="Banking details"
                  description="Keep payroll-facing bank fields in a dedicated section."
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Bank name
                      <input
                        value={bankingForm.bankName}
                        onChange={(event) =>
                          setBankingForm((current) => ({
                            ...current,
                            bankName: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      IFSC code
                      <input
                        value={bankingForm.bankIfscCode}
                        onChange={(event) =>
                          setBankingForm((current) => ({
                            ...current,
                            bankIfscCode: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Bank account number
                    <input
                      value={bankingForm.bankAccountNumber}
                      onChange={(event) =>
                        setBankingForm((current) => ({
                          ...current,
                          bankAccountNumber: event.target.value
                        }))
                      }
                      className="control-input"
                    />
                  </label>
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() =>
                        saveSection(
                          {
                            bankName: bankingForm.bankName || null,
                            bankIfscCode: bankingForm.bankIfscCode || null,
                            bankAccountNumber: bankingForm.bankAccountNumber || null
                          },
                          'Banking details updated.'
                        )
                      }
                      className="btn-primary"
                    >
                      Save Banking
                    </button>
                  </div>
                </SectionCard>
              ) : null}

              {activeTab === 'documents' ? (
                <div className="space-y-6">
                  <SectionCard
                    title="Document category master"
                    description="Create reusable employee document categories once and reuse them across employees."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Category name
                        <input
                          value={categoryForm.name}
                          onChange={(event) =>
                            setCategoryForm((current) => ({
                              ...current,
                              name: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Code
                        <input
                          value={categoryForm.code}
                          onChange={(event) =>
                            setCategoryForm((current) => ({
                              ...current,
                              code: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Description
                      <textarea
                        value={categoryForm.description}
                        onChange={(event) =>
                          setCategoryForm((current) => ({
                            ...current,
                            description: event.target.value
                          }))
                        }
                        className="control-textarea"
                      />
                    </label>
                    <label className="mt-4 flex items-center gap-3 text-sm font-medium text-slate-900">
                      <input
                        type="checkbox"
                        checked={categoryForm.visibleToEmployeeByDefault}
                        onChange={(event) =>
                          setCategoryForm((current) => ({
                            ...current,
                            visibleToEmployeeByDefault: event.target.checked
                          }))
                        }
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Visible to employee by default
                    </label>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button type="button" onClick={createCategory} className="btn-primary">
                        Add Category
                      </button>
                    </div>
                    <div className="mt-6 table-shell divide-y divide-[color:var(--border)]">
                      {documentCategories.map((category) => (
                        <div
                          key={category.id}
                          className="flex items-start justify-between gap-4 px-5 py-4"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{category.name}</p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {category.description ?? category.code}
                            </p>
                          </div>
                          <span className="status-pill-neutral">
                            {category.visibleToEmployeeByDefault ? 'Employee visible' : 'Internal'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </SectionCard>

                  <SectionCard
                    title="Employee documents"
                    description="Register employee documents using the category master. File URL can point to local or cloud-hosted files."
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Category
                        <select
                          value={documentForm.categoryId}
                          onChange={(event) =>
                            setDocumentForm((current) => ({
                              ...current,
                              categoryId: event.target.value
                            }))
                          }
                          className="control-input"
                        >
                          <option value="">Select a category</option>
                          {documentCategories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Title
                        <input
                          value={documentForm.title}
                          onChange={(event) =>
                            setDocumentForm((current) => ({
                              ...current,
                              title: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        File name
                        <input
                          value={documentForm.fileName}
                          onChange={(event) =>
                            setDocumentForm((current) => ({
                              ...current,
                              fileName: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        MIME type
                        <input
                          value={documentForm.mimeType}
                          onChange={(event) =>
                            setDocumentForm((current) => ({
                              ...current,
                              mimeType: event.target.value
                            }))
                          }
                          className="control-input"
                        />
                      </label>
                    </div>
                    <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                      File URL
                      <input
                        value={documentForm.fileUrl}
                        onChange={(event) =>
                          setDocumentForm((current) => ({
                            ...current,
                            fileUrl: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Notes
                      <textarea
                        value={documentForm.notes}
                        onChange={(event) =>
                          setDocumentForm((current) => ({
                            ...current,
                            notes: event.target.value
                          }))
                        }
                        className="control-textarea"
                      />
                    </label>
                    <label className="mt-4 flex items-center gap-3 text-sm font-medium text-slate-900">
                      <input
                        type="checkbox"
                        checked={documentForm.visibleToEmployee}
                        onChange={(event) =>
                          setDocumentForm((current) => ({
                            ...current,
                            visibleToEmployee: event.target.checked
                          }))
                        }
                        className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                      />
                      Visible in ESS
                    </label>
                    <div className="mt-4">
                      <button type="button" onClick={createDocument} className="btn-primary">
                        Save Document
                      </button>
                    </div>
                    <div className="mt-6 table-shell divide-y divide-[color:var(--border)]">
                      {documents.length ? (
                        documents.map((document) => (
                          <div
                            key={document.id}
                            className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {document.title}
                              </p>
                              <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                {document.category.name} | {document.fileName ?? 'Linked file'}
                              </p>
                              {document.notes ? (
                                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                                  {document.notes}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="status-pill-neutral">
                                {document.visibleToEmployee ? 'ESS visible' : 'Internal'}
                              </span>
                              <a
                                href={document.fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="btn-secondary no-underline"
                              >
                                Open
                              </a>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
                          No employee documents have been added yet.
                        </div>
                      )}
                    </div>
                  </SectionCard>
                </div>
              ) : null}

              {activeTab === 'payslips' ? (
                <SectionCard
                  title="Payslips"
                  description="Register payslips by month and year so they become available in ESS for download."
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Pay month
                      <input
                        type="number"
                        min="1"
                        max="12"
                        value={payslipForm.payMonth}
                        onChange={(event) =>
                          setPayslipForm((current) => ({
                            ...current,
                            payMonth: Number(event.target.value)
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Pay year
                      <input
                        type="number"
                        min="2000"
                        max="2100"
                        value={payslipForm.payYear}
                        onChange={(event) =>
                          setPayslipForm((current) => ({
                            ...current,
                            payYear: Number(event.target.value)
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Title
                      <input
                        value={payslipForm.title}
                        onChange={(event) =>
                          setPayslipForm((current) => ({
                            ...current,
                            title: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      File name
                      <input
                        value={payslipForm.fileName}
                        onChange={(event) =>
                          setPayslipForm((current) => ({
                            ...current,
                            fileName: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <label className="mt-4 grid gap-2 text-sm text-[color:var(--text-muted)]">
                    File URL
                    <input
                      value={payslipForm.fileUrl}
                      onChange={(event) =>
                        setPayslipForm((current) => ({
                          ...current,
                          fileUrl: event.target.value
                        }))
                      }
                      className="control-input"
                    />
                  </label>
                  <label className="mt-4 flex items-center gap-3 text-sm font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={payslipForm.visibleToEmployee}
                      onChange={(event) =>
                        setPayslipForm((current) => ({
                          ...current,
                          visibleToEmployee: event.target.checked
                        }))
                      }
                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                    />
                    Visible in ESS
                  </label>
                  <div className="mt-4">
                    <button type="button" onClick={createPayslip} className="btn-primary">
                      Save Payslip
                    </button>
                  </div>
                  <div className="mt-6 table-shell divide-y divide-[color:var(--border)]">
                    {payslips.length ? (
                      payslips.map((payslip) => (
                        <div
                          key={payslip.id}
                          className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">{payslip.title}</p>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {String(payslip.payMonth).padStart(2, '0')}/{payslip.payYear} |{' '}
                              {payslip.fileName ?? 'Linked file'}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="status-pill-neutral">
                              {payslip.visibleToEmployee ? 'ESS visible' : 'Internal'}
                            </span>
                            <a
                              href={payslip.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary no-underline"
                            >
                              Open
                            </a>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
                        No payslips have been added yet.
                      </div>
                    )}
                  </div>
                </SectionCard>
              ) : null}

              {activeTab === 'exit' ? (
                <SectionCard
                  title="Exit and separation details"
                  description="Track resignation, last working day, settlement, and letter references."
                >
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Employment status
                      <select
                        value={exitForm.employmentStatus}
                        onChange={(event) =>
                          setExitForm((current) => ({
                            ...current,
                            employmentStatus: event.target.value as typeof current.employmentStatus
                          }))
                        }
                        className="control-input"
                      >
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="resigned">Resigned</option>
                        <option value="terminated">Terminated</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Resignation date
                      <input
                        type="date"
                        value={exitForm.resignationDate}
                        onChange={(event) =>
                          setExitForm((current) => ({
                            ...current,
                            resignationDate: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Last working day
                      <input
                        type="date"
                        value={exitForm.lastWorkingDay}
                        onChange={(event) =>
                          setExitForm((current) => ({
                            ...current,
                            lastWorkingDay: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      F&F settlement date
                      <input
                        type="date"
                        value={exitForm.fullAndFinalSettlementDate}
                        onChange={(event) =>
                          setExitForm((current) => ({
                            ...current,
                            fullAndFinalSettlementDate: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Experience letter serial number
                      <input
                        value={exitForm.experienceLetterSerialNumber}
                        onChange={(event) =>
                          setExitForm((current) => ({
                            ...current,
                            experienceLetterSerialNumber: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                      Relieving letter serial number
                      <input
                        value={exitForm.relievingLetterSerialNumber}
                        onChange={(event) =>
                          setExitForm((current) => ({
                            ...current,
                            relievingLetterSerialNumber: event.target.value
                          }))
                        }
                        className="control-input"
                      />
                    </label>
                  </div>
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() =>
                        saveSection(
                          {
                            employmentStatus: exitForm.employmentStatus,
                            resignationDate: exitForm.resignationDate || null,
                            lastWorkingDay: exitForm.lastWorkingDay || null,
                            fullAndFinalSettlementDate:
                              exitForm.fullAndFinalSettlementDate || null,
                            experienceLetterSerialNumber:
                              exitForm.experienceLetterSerialNumber || null,
                            relievingLetterSerialNumber:
                              exitForm.relievingLetterSerialNumber || null
                          },
                          'Exit details updated.'
                        )
                      }
                      className="btn-primary"
                    >
                      Save Exit
                    </button>
                  </div>
                </SectionCard>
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
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                          {employee.accountStateLabel}
                        </p>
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
                  <div
                    key={label}
                    className="flex items-start justify-between gap-3 border-t border-[color:var(--border)] pt-3"
                  >
                    <p className="text-sm font-medium text-slate-500">{label}</p>
                    <p className="text-right text-sm text-slate-800">{value}</p>
                  </div>
                ))}
              </div>
            </SectionCard>

            <InfoCard label="Employment snapshot">
              <ul className="space-y-3 pl-4">
                <li>Join date: {employee.joinDate ? employee.joinDate.slice(0, 10) : 'Not set'}</li>
                <li>Employee code: {employee.employeeCode ?? 'Not set'}</li>
                <li>Tenure: {employee.tenureLabel ?? 'Not available yet'}</li>
                <li>Employment status: {employee.employmentStatusLabel}</li>
              </ul>
            </InfoCard>
          </div>
        }
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      {pending ? <p className="text-sm text-[color:var(--text-muted)]">Saving changes…</p> : null}
    </div>
  );
}
