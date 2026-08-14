import { FormLabel } from '@/components/ui/workspace-primitives';

type MembershipGrantAccessProps = {
  email: string;
  role: 'tenant_admin' | 'employee';
  pending: boolean;
  statusMessage: string | null;
  error: string | null;
  onEmailChange: (value: string) => void;
  onRoleChange: (value: 'tenant_admin' | 'employee') => void;
  onGrant: () => void;
};

export function MembershipGrantAccess({
  email,
  role,
  pending,
  statusMessage,
  error,
  onEmailChange,
  onRoleChange,
  onGrant
}: MembershipGrantAccessProps) {
  return (
    <div className="space-y-4">
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          <FormLabel required>Work email</FormLabel>
          <input
            value={email}
            onChange={(event) => {
              onEmailChange(event.target.value);
            }}
            className="control-input"
            placeholder="employee@company.com"
          />
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          <FormLabel required>Tenant role</FormLabel>
          <select
            value={role}
            onChange={(event) => {
              onRoleChange(event.target.value as typeof role);
            }}
            className="control-input"
          >
            <option value="employee">Employee</option>
            <option value="tenant_admin">Tenant admin</option>
          </select>
        </label>
        <button type="button" onClick={onGrant} disabled={pending} className="btn-primary">
          {pending ? 'Saving...' : 'Grant access'}
        </button>
        {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
        {error ? <p className="feedback-error">{error}</p> : null}
        <p className="text-sm leading-7 text-[color:var(--text-muted)]">
          Use this form for an existing Firebase user. If the person has never signed in before, create their login access from the employee record instead.
        </p>
    </div>
  );
}
