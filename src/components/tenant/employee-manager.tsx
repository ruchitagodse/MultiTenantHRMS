'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  FormLabel,
  InfoCard,
  PageHeader,
  SectionCard,
  SplitPanel
} from '@/components/ui/workspace-primitives';

type MembershipOption = {
  id: string;
  role: 'tenant_admin' | 'employee' | 'platform_admin';
  status: 'active' | 'invited' | 'disabled' | 'archived';
  user: {
    email: string;
    displayName: string;
  };
};

type DepartmentOption = {
  id: string;
  name: string;
  code: string | null;
  status: 'active' | 'archived';
};

type Employee = {
  id: string;
  tenantId: string;
  membershipId: string | null;
  departmentId: string | null;
  employeeCode: string | null;
  displayName: string;
  email: string;
  designation: string | null;
  employmentStatus: 'active' | 'inactive' | 'resigned' | 'terminated' | 'absconding';
  membership: MembershipOption | null;
  department: DepartmentOption | null;
};

const EMPLOYMENT_STATUS_OPTIONS = [
  'active',
  'inactive',
  'resigned',
  'terminated',
  'absconding'
] as const;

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

export function EmployeeManager() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [designation, setDesignation] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [employmentStatus, setEmploymentStatus] =
    useState<(typeof EMPLOYMENT_STATUS_OPTIONS)[number]>('active');
  const [loginAccessEnabled, setLoginAccessEnabled] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginRole, setLoginRole] = useState<'tenant_admin' | 'employee'>(
    'employee'
  );
  const [loginPassword, setLoginPassword] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadData = () => {
    startTransition(async () => {
      setError(null);
      try {
        const [employeeResponse, departmentResponse] =
          await Promise.all([
            requestJson<{ employees: Employee[] }>('/api/tenant/employees'),
            requestJson<{ departments: DepartmentOption[] }>(
              '/api/tenant/departments'
            )
          ]);

        setEmployees(employeeResponse.employees);
        setDepartments(
          departmentResponse.departments.filter(
            (department) => department.status === 'active'
          )
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load employee workspace'
        );
      }
    });
  };

  useEffect(() => {
    startTransition(async () => {
      setError(null);
      try {
        const [employeeResponse, departmentResponse] =
          await Promise.all([
            requestJson<{ employees: Employee[] }>('/api/tenant/employees'),
            requestJson<{ departments: DepartmentOption[] }>(
              '/api/tenant/departments'
            )
          ]);

        setEmployees(employeeResponse.employees);
        setDepartments(
          departmentResponse.departments.filter(
            (department) => department.status === 'active'
          )
        );
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load employee workspace'
        );
      }
    });
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setDisplayName('');
    setEmail('');
    setEmployeeCode('');
    setDesignation('');
    setDepartmentId('');
    setEmploymentStatus('active');
    setLoginAccessEnabled(false);
    setLoginEmail('');
    setLoginRole('employee');
    setLoginPassword('');
  };

  const submitEmployee = () => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        if (editingId) {
          await requestJson<{ employee: Employee }>(
            `/api/tenant/employees/${editingId}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                displayName,
                email,
                employeeCode,
                designation,
                departmentId: departmentId || null,
                employmentStatus,
                loginAccessEnabled,
                loginEmail: loginAccessEnabled ? loginEmail || email : null,
                loginRole,
                loginPassword: loginAccessEnabled && loginPassword ? loginPassword : undefined
              })
            }
          );
          setStatusMessage('Employee updated.');
        } else {
          await requestJson<{ employee: Employee }>('/api/tenant/employees', {
            method: 'POST',
            body: JSON.stringify({
              displayName,
              email,
              employeeCode,
              designation,
              departmentId: departmentId || null,
              employmentStatus,
              loginAccessEnabled,
              loginEmail: loginAccessEnabled ? loginEmail || email : null,
              loginRole,
              loginPassword: loginAccessEnabled && loginPassword ? loginPassword : undefined
            })
          });
          setStatusMessage('Employee created.');
        }

        resetForm();
        loadData();
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? submitError.message
            : 'Unable to save employee'
        );
      }
    });
  };

  const startEdit = (employee: Employee) => {
    setEditingId(employee.id);
    setDisplayName(employee.displayName);
    setEmail(employee.email);
    setEmployeeCode(employee.employeeCode ?? '');
    setDesignation(employee.designation ?? '');
    setDepartmentId(employee.departmentId ?? '');
    setEmploymentStatus(employee.employmentStatus);
    setLoginAccessEnabled(Boolean(employee.membership));
    setLoginEmail(employee.membership?.user.email ?? employee.email);
    setLoginRole(
      employee.membership?.role === 'tenant_admin' ? 'tenant_admin' : 'employee'
    );
    setLoginPassword('');
    setStatusMessage(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Employee master"
        title="Employees"
        subtitle="This screen now blends the list and detail patterns: a clearer roster on the left and a calmer, quieter employee editor on the right."
        actions={
          <button type="button" onClick={loadData} className="btn-secondary">
            Refresh data
          </button>
        }
      />

      <SplitPanel
        main={
          <SectionCard
            label="Employee list"
            title="Tenant employee records"
            description="Attendance, leave, and reporting will all anchor to this employee record, with login access handled as an optional linked capability."
          >
            <div className="table-shell">
              {employees.length === 0 ? (
                <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                  No employees yet. Create the first employee from the editor panel.
                </div>
              ) : (
                employees.map((employee) => (
                  <div key={employee.id} className="table-row">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {employee.displayName}
                        </h3>
                        <span
                          className={
                            employee.employmentStatus === 'active'
                              ? 'status-pill-success'
                              : 'status-pill-danger'
                          }
                        >
                          {employee.employmentStatus}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {employee.email}
                      </p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        code: {employee.employeeCode ?? 'Not set'} | designation:{' '}
                        {employee.designation ?? 'Not set'}
                      </p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        department: {employee.department?.name ?? 'Not linked'} | login:{' '}
                        {employee.membership
                          ? `${employee.membership.user.email} (${employee.membership.status})`
                          : 'Disabled / not linked'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        startEdit(employee);
                      }}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        }
        aside={
          <>
            <SectionCard
              label="Employee editor"
              title={editingId ? 'Update employee record' : 'Create employee record'}
              description="The employee form is the primary HR workflow. Access setup is optional and stays visually grouped so it doesn’t overpower the record itself."
            >
              <div className="space-y-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Display name</FormLabel>
                <input
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                  }}
                  className="control-input"
                />
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Work email</FormLabel>
                    <input
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                      }}
                      className="control-input"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Employee code
                    <input
                      value={employeeCode}
                      onChange={(event) => {
                        setEmployeeCode(event.target.value);
                      }}
                      className="control-input"
                      placeholder="EMP-001"
                    />
                  </label>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Designation
                    <input
                      value={designation}
                      onChange={(event) => {
                        setDesignation(event.target.value);
                      }}
                      className="control-input"
                      placeholder="Software Engineer"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Employment status</FormLabel>
                    <select
                      value={employmentStatus}
                      onChange={(event) => {
                        setEmploymentStatus(
                          event.target.value as (typeof EMPLOYMENT_STATUS_OPTIONS)[number]
                        );
                      }}
                      className="control-input"
                    >
                      {EMPLOYMENT_STATUS_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Department
                  <select
                    value={departmentId}
                    onChange={(event) => {
                      setDepartmentId(event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No department linked</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                        {department.code ? ` (${department.code})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="surface-muted p-4">
                  <label className="flex items-center gap-3 text-sm font-semibold text-slate-900">
                    <input
                      type="checkbox"
                      checked={loginAccessEnabled}
                      onChange={(event) => {
                        setLoginAccessEnabled(event.target.checked);
                      }}
                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                    />
                    Enable login access for this employee
                  </label>
                  <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                    When enabled, the system provisions or reactivates tenant login access and links the employee to that membership.
                  </p>
                </div>
                {loginAccessEnabled ? (
                  <div className="surface-muted grid gap-4 p-4">
                    <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Login email</FormLabel>
                      <input
                        value={loginEmail}
                        onChange={(event) => {
                          setLoginEmail(event.target.value);
                        }}
                        className="control-input"
                        placeholder="employee@company.com"
                        disabled={Boolean(
                          editingId &&
                            employees.find((item) => item.id === editingId)?.membership
                        )}
                      />
                    </label>
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>App role</FormLabel>
                        <select
                          value={loginRole}
                          onChange={(event) => {
                            setLoginRole(event.target.value as 'tenant_admin' | 'employee');
                          }}
                          className="control-input"
                        >
                          <option value="employee">Employee</option>
                          <option value="tenant_admin">Tenant admin</option>
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        {editingId ? 'Reset password (optional)' : 'Temporary password *'}
                        <input
                          type="password"
                          value={loginPassword}
                          onChange={(event) => {
                            setLoginPassword(event.target.value);
                          }}
                          className="control-input"
                          placeholder="Minimum 8 characters"
                        />
                      </label>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      submitEmployee();
                    }}
                    disabled={pending}
                    className="btn-primary"
                  >
                    {pending
                      ? 'Saving...'
                      : editingId
                        ? 'Update employee'
                        : 'Create employee'}
                  </button>
                  {editingId ? (
                    <button type="button" onClick={resetForm} className="btn-secondary">
                      Cancel edit
                    </button>
                  ) : null}
                </div>
                {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
                {error ? <p className="feedback-error">{error}</p> : null}
              </div>
            </SectionCard>
            <InfoCard label="Employee rules in v1">
              <ul className="space-y-3 pl-4">
                <li>Employee records remain distinct from identity and membership.</li>
                <li>Department assignment is allowed only against active departments.</li>
                <li>Login access can be disabled while preserving HR history.</li>
              </ul>
            </InfoCard>
          </>
        }
      />
    </div>
  );
}
