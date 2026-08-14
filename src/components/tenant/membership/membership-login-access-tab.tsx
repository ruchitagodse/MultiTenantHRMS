'use client';

import { useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { getInitialTimezoneOptions } from '@/shared/config/timezones';
import { updateEmployeeLoginSettings } from './membership-api';
import { MembershipDeviceAccessCard } from './membership-device-access-card';
import type { EmployeeLoginSettings, Membership } from './membership-types';

type MembershipLoginAccessTabProps = {
  membership: Membership;
  employeeId: string | null;
  employeeSettings: EmployeeLoginSettings | null;
  onChanged: (changes: Partial<Membership>) => void;
};

type LoginAccessForm = {
  loginAccessEnabled: boolean;
  loginEmail: string;
  loginRole: 'tenant_admin' | 'employee';
  allowPasswordLogin: boolean;
  allowGoogleLogin: boolean;
  allowMicrosoftLogin: boolean;
  timezone: string;
  loginPassword: string;
};

export function MembershipLoginAccessTab({
  membership,
  employeeId,
  employeeSettings,
  onChanged
}: MembershipLoginAccessTabProps) {
  const [form, setForm] = useState<LoginAccessForm>(() => ({
    loginAccessEnabled: employeeSettings?.loginAccessEnabled ?? membership.status === 'active',
    loginEmail: employeeSettings?.loginEmail ?? membership.user.email,
    loginRole: employeeSettings?.loginRole === 'tenant_admin' ? 'tenant_admin' : 'employee',
    allowPasswordLogin: employeeSettings?.allowPasswordLogin ?? false,
    allowGoogleLogin: employeeSettings?.allowGoogleLogin ?? false,
    allowMicrosoftLogin: employeeSettings?.allowMicrosoftLogin ?? false,
    timezone: employeeSettings?.timezone ?? '',
    loginPassword: ''
  }));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmDisable, setConfirmDisable] = useState(false);

  const updateForm = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setMessage(null);
    setError(null);
  };

  if (!employeeId || !employeeSettings) {
    return (
      <div className="space-y-6">
        <MembershipDeviceAccessCard membership={membership} onChanged={onChanged} />
        <section className="surface-card w-full p-6">
          <p className="section-label">Login access</p>
          <p className="mt-4 text-sm leading-6 text-[color:var(--text-muted)]">
            No employee record with this user’s email was found in this tenant.
          </p>
        </section>
      </div>
    );
  }

  const save = (nextForm = form, successMessage = 'Access settings updated.') => {
    if (
      nextForm.loginAccessEnabled &&
      nextForm.allowPasswordLogin &&
      !employeeSettings.allowPasswordLogin &&
      !nextForm.loginPassword
    ) {
      setError('A temporary password is required when Email and Password login is enabled.');
      setMessage(null);
      return;
    }

    startTransition(async () => {
      try {
        const result = await updateEmployeeLoginSettings(employeeId, {
          loginAccessEnabled: nextForm.loginAccessEnabled,
          loginEmail: nextForm.loginAccessEnabled ? nextForm.loginEmail : null,
          loginRole: nextForm.loginRole,
          allowPasswordLogin: nextForm.loginAccessEnabled && nextForm.allowPasswordLogin,
          allowGoogleLogin: nextForm.loginAccessEnabled && nextForm.allowGoogleLogin,
          allowMicrosoftLogin: nextForm.loginAccessEnabled && nextForm.allowMicrosoftLogin,
          timezone: nextForm.timezone || null,
          ...(nextForm.loginPassword ? { loginPassword: nextForm.loginPassword } : {})
        });
        setForm({
          loginAccessEnabled: result.employee.settings.loginAccessEnabled,
          loginEmail: result.employee.settings.loginEmail ?? membership.user.email,
          loginRole:
            result.employee.settings.loginRole === 'tenant_admin'
              ? 'tenant_admin'
              : 'employee',
          allowPasswordLogin: result.employee.settings.allowPasswordLogin,
          allowGoogleLogin: result.employee.settings.allowGoogleLogin,
          allowMicrosoftLogin: result.employee.settings.allowMicrosoftLogin,
          timezone: result.employee.settings.timezone ?? '',
          loginPassword: ''
        });
        setMessage(successMessage);
        setError(null);
        onChanged({
          status: result.employee.settings.loginAccessEnabled ? 'active' : 'disabled',
          role: result.employee.settings.loginRole === 'tenant_admin' ? 'tenant_admin' : 'employee'
        });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to update access settings');
        setMessage(null);
      }
    });
  };

  const timezoneOptions = getInitialTimezoneOptions();

  return (
    <div className="space-y-6">
      <MembershipDeviceAccessCard membership={membership} onChanged={onChanged} />
      <section className="surface-card w-full p-6">
      <p className="section-label">Account and access settings</p>
      <p className="mt-3 text-sm leading-6 text-[color:var(--text-muted)]">
        These fields are shared with the employee Settings tab.
      </p>
      <div className="mt-6 space-y-5" aria-busy={pending}>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Employee timezone
            <select
              value={form.timezone}
              onChange={(event) => {
                updateForm({ timezone: event.target.value });
              }}
              className="control-input"
            >
              <option value="">Use fallback timezone</option>
              {timezoneOptions.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <div className="surface-muted p-4">
            <p className="text-sm font-semibold text-slate-900">Account state</p>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              {form.loginAccessEnabled ? 'Access granted' : 'Access disabled'}
            </p>
          </div>
        </div>
        <div className="surface-muted flex items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-semibold text-slate-900">Login access enabled</p>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
              {form.loginAccessEnabled
                ? 'Turn off to immediately revoke this employee’s login access.'
                : 'Choose at least one sign-in method, then save to grant access.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.loginAccessEnabled}
            aria-label={form.loginAccessEnabled ? 'Disable login access' : 'Enable login access'}
            disabled={pending}
            onClick={() => {
              if (form.loginAccessEnabled) {
                setConfirmDisable(true);
              } else {
                updateForm({ loginAccessEnabled: true });
              }
            }}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${form.loginAccessEnabled ? 'bg-[color:var(--brand)]' : 'bg-slate-300'} disabled:cursor-wait disabled:opacity-70`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${form.loginAccessEnabled ? 'left-6' : 'left-1'}`} />
          </button>
        </div>
        {form.loginAccessEnabled ? (
          <div className="grid gap-4">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Login email
              <input value={form.loginEmail} onChange={(event) => { updateForm({ loginEmail: event.target.value }); }} className="control-input" />
            </label>
            <div className="grid gap-3 md:grid-cols-3">
              {([['allowPasswordLogin', 'Email and Password'], ['allowGoogleLogin', 'Google'], ['allowMicrosoftLogin', 'Microsoft']] as const).map(([key, label]) => (
                <label key={key} className="flex items-center gap-3 rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm font-medium text-slate-800">
                  <input type="checkbox" checked={form[key]} onChange={(event) => { updateForm({ [key]: event.target.checked }); }} className="h-4 w-4 rounded border-[color:var(--border-strong)]" />
                  {label}
                </label>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                App role
                <select value={form.loginRole} onChange={(event) => { updateForm({ loginRole: event.target.value === 'tenant_admin' ? 'tenant_admin' : 'employee' }); }} className="control-input">
                  <option value="employee">Employee</option>
                  <option value="tenant_admin">Tenant admin</option>
                </select>
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                {employeeSettings.allowPasswordLogin ? 'Reset password' : 'Temporary password'}
                <input type="password" value={form.loginPassword} onChange={(event) => { updateForm({ loginPassword: event.target.value }); }} className="control-input" placeholder={form.allowPasswordLogin ? (employeeSettings.allowPasswordLogin ? 'Leave blank to keep current password' : 'Required to enable Email and Password') : 'Password requires Email and Password'} disabled={!form.allowPasswordLogin} />
              </label>
            </div>
          </div>
        ) : null}
        {form.loginAccessEnabled ? (
          <button type="button" onClick={() => { save(); }} disabled={pending} className="btn-primary disabled:cursor-not-allowed disabled:opacity-60">
            {pending ? 'Saving...' : 'Save access settings'}
          </button>
        ) : (
          <p className="text-sm text-[color:var(--text-muted)]">
            Turn on login access to configure sign-in methods and grant access.
          </p>
        )}
        {message ? <p className="feedback-success">{message}</p> : null}
        {error ? <p className="feedback-error">{error}</p> : null}
      </div>
      <ConfirmModal
        open={confirmDisable}
        title="Disable login access?"
        message="This also disables Email and Password, Google, and Microsoft sign-in for this employee."
        confirmLabel="Disable access"
        confirmButtonClassName="btn-danger"
        pending={false}
        onConfirm={() => {
          setConfirmDisable(false);
          save(
            {
              ...form,
              loginAccessEnabled: false,
              allowPasswordLogin: false,
              allowGoogleLogin: false,
              allowMicrosoftLogin: false,
              loginPassword: ''
            },
            'Login access disabled.'
          );
        }}
        onCancel={() => { setConfirmDisable(false); }}
      />
      </section>
    </div>
  );
}
