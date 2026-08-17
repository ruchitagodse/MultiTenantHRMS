'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { InfoCard, PageHeader } from '@/components/ui/workspace-primitives';
import { TableLoading } from '@/components/ui/table-loading';
import { MembershipGrantAccess } from './membership/membership-grant-access';
import type { Membership } from './membership/membership-types';

type Pagination = { page: number; pageSize: number; total: number; totalPages: number };
type AccessRow = { employee: { id: string; displayName: string; email: string; employmentStatus: string }; membership: Membership | null };
type Summary = { totalUsers: number; activeAccess: number; tenantAdmins: number; noAccess: number; invited: number; disabled: number };
type Props = { initialRows?: AccessRow[]; initialPagination?: Pagination; initialSummary?: Summary };
type AccessFilter = 'all' | 'no_access' | Membership['status'];
type RoleFilter = 'all' | 'employee' | 'tenant_admin';
const statusLabel: Record<Membership['status'], string> = { active: 'Active', invited: 'Invited', disabled: 'Disabled', archived: 'Archived' };

async function requestJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, { ...init, credentials: 'include', headers });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error('Request failed');
  return body as T;
}

type AccessKpiCardProps = {
  label: string;
  value: number;
  hint: string;
  selected: boolean;
  tone?: 'default' | 'warning';
  onClick: () => void;
};

function AccessKpiCard({
  label,
  value,
  hint,
  selected,
  tone = 'default',
  onClick
}: AccessKpiCardProps) {
  const selectedClass = tone === 'warning'
    ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-200'
    : 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] ring-2 ring-[color:var(--brand-ring)]';
  const idleClass = tone === 'warning'
    ? 'border-amber-200 bg-amber-50 hover:border-amber-400 hover:shadow-md'
    : 'hover:border-[color:var(--brand)] hover:shadow-md';

  return (
    <button
      type="button"
      className={`kpi-card w-full text-left transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] ${selected ? selectedClass : idleClass}`}
      aria-pressed={selected}
      aria-controls="users-access-results"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className={`mt-3 text-3xl font-semibold ${tone === 'warning' ? 'text-amber-700' : ''}`}>
            {value}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${selected ? 'bg-white text-slate-800' : 'bg-slate-100 text-slate-600'}`}>
          {selected ? 'Viewing' : 'View'}
        </span>
      </div>
      <p className="mt-3 text-xs leading-5 text-[color:var(--text-muted)]">{hint}</p>
    </button>
  );
}

export function MembershipManager({ initialRows, initialPagination, initialSummary }: Props) {
  const [rows, setRows] = useState(initialRows ?? []);
  const [pagination, setPagination] = useState(initialPagination ?? { page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [summary, setSummary] = useState<Summary>(initialSummary ?? { totalUsers: 0, activeAccess: 0, tenantAdmins: 0, noAccess: 0, invited: 0, disabled: 0 });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AccessFilter>('active');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'tenant_admin' | 'employee'>('employee');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const controller = useRef<AbortController | null>(null);

  const load = (page = pagination.page, pageSize = pagination.pageSize, nextSearch = search, nextFilter = filter, nextRole = roleFilter) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    startTransition(async () => {
      try {
        const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), search: nextSearch, status: nextFilter, role: nextRole });
        const result = await requestJson<{ rows: AccessRow[]; pagination: Pagination; summary: Summary }>(`/api/tenant/memberships?${params.toString()}`, { signal: current.signal });
        if (!current.signal.aborted) { setRows(result.rows); setPagination(result.pagination); setSummary(result.summary); }
      } catch (cause) {
        if (!current.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load access');
      }
    });
  };

  useEffect(() => {
    if (initialRows === undefined) load(1, 10, '', 'active', 'all');
    return () => { controller.current?.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); };
  }, [drawerOpen, email, pending]);

  useEffect(() => {
    const timer = window.setTimeout(() => { load(1, pagination.pageSize, search, filter, roleFilter); }, 300);
    return () => { window.clearTimeout(timer); };
    // Search and filter changes intentionally trigger the server query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filter, roleFilter]);

  const visibleRows = rows;
  const selectKpi = (nextFilter: AccessFilter, nextRole: RoleFilter) => {
    setSearch('');
    setFilter(nextFilter);
    setRoleFilter(nextRole);
  };
  const requestClose = () => { if (pending) return; if (email.trim()) setConfirmClose(true); else setDrawerOpen(false); };
  const closeDrawer = () => { setConfirmClose(false); setDrawerOpen(false); setEmail(''); setError(null); };
  const openGrant = (employee?: AccessRow['employee']) => { setEmail(employee?.email ?? ''); setRole('employee'); setMessage(null); setError(null); setDrawerOpen(true); };
  const grant = () => { startTransition(async () => { try { await requestJson('/api/tenant/memberships', { method: 'POST', body: JSON.stringify({ email, role }) }); setMessage('User access granted or reactivated.'); load(1, pagination.pageSize); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to grant access'); } }); };

  return <div className="membership-page space-y-6">
    <PageHeader label="Organization" title="Users and access" subtitle="Manage login access, tenant roles, employee links, and module permissions." actions={<div className="flex items-center gap-2"><button type="button" className="btn-danger" disabled={pending} onClick={() => { openGrant(); }}>Grant access</button><button type="button" className="btn-secondary" disabled={pending} onClick={() => { load(1, pagination.pageSize); }}>{pending ? 'Loading...' : 'Refresh'}</button></div>} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <AccessKpiCard label="Active access" value={summary.activeAccess} hint="Show accounts that can currently sign in." selected={!search && filter === 'active' && roleFilter === 'all'} onClick={() => { selectKpi('active', 'all'); }} />
      <AccessKpiCard label="Tenant admins" value={summary.tenantAdmins} hint="Review users with organization-wide administration rights." selected={!search && filter === 'all' && roleFilter === 'tenant_admin'} onClick={() => { selectKpi('all', 'tenant_admin'); }} />
      <AccessKpiCard label="Disabled access" value={summary.disabled} hint="Review login accounts that have been deactivated." selected={!search && filter === 'disabled' && roleFilter === 'all'} onClick={() => { selectKpi('disabled', 'all'); }} />
      <AccessKpiCard label="No access" value={summary.noAccess} hint="Find employees who still need login access." tone="warning" selected={!search && filter === 'no_access' && roleFilter === 'all'} onClick={() => { selectKpi('no_access', 'all'); }} />
    </div>
    <section id="users-access-results" className="surface-panel scroll-mt-6 p-5"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">Users and access</h2></div><div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem_16rem_auto]"><input className="control-input" placeholder="Search by user, email, or employee" value={search} onChange={(event) => { setSearch(event.target.value); }} /><select className="control-input" value={filter} onChange={(event) => { setFilter(event.target.value as AccessFilter); }}><option value="all">All access statuses</option><option value="active">Active access</option><option value="disabled">Disabled</option><option value="no_access">No login access</option><option value="archived">Archived</option></select><select className="control-input" value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value as RoleFilter); }}><option value="all">All roles</option><option value="employee">Employee</option><option value="tenant_admin">Tenant admin</option></select><button type="button" className="btn-secondary" onClick={() => { setSearch(''); setFilter('active'); setRoleFilter('all'); }}>Reset</button></div>
      <div className="table-shell relative mt-4" aria-busy={pending}><TableLoading pending={pending} />{visibleRows.length === 0 ? <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">No users match the current access filters.</div> : <table className="w-full min-w-[1050px] text-left text-sm"><thead><tr><th className="w-16 px-5 py-3">Sr.</th><th className="px-5 py-3">User</th><th className="px-5 py-3">Employee status</th><th className="px-5 py-3">Tenant role</th><th className="px-5 py-3">Login access</th><th className="px-5 py-3">Module access</th><th className="px-5 py-3 text-right">Action</th></tr></thead><tbody>{visibleRows.map((row, index) => <tr key={row.employee.id}><td>{(pagination.page - 1) * pagination.pageSize + index + 1}</td><td>{row.membership ? <Link href={`/app/users/${row.membership.id}/access`} className="font-semibold text-slate-900 hover:underline">{row.membership.user.displayName} ↗</Link> : <p className="font-semibold text-slate-900">{row.employee.displayName}</p>}<p className="mt-1 text-xs text-[color:var(--text-muted)]">{row.membership?.user.email ?? row.employee.email}</p></td><td>{row.employee.employmentStatus}</td><td>{row.membership ? row.membership.role === 'tenant_admin' ? 'Tenant admin' : 'Employee' : '—'}</td><td>{row.membership ? <span className={row.membership.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>{statusLabel[row.membership.status]}</span> : <span className="text-[color:var(--text-muted)]">No login access</span>}</td><td>{row.membership?.moduleRoles?.length ? `${row.membership.moduleRoles.length} assigned` : 'No module access'}</td><td className="text-right">{row.membership ? <Link href={`/app/users/${row.membership.id}/access`} className="btn-secondary !rounded-full !px-4 !py-2">Manage access</Link> : <button type="button" className="btn-danger !rounded-full !px-4 !py-2" onClick={() => { openGrant(row.employee); }}>Grant access</button>}</td></tr>)}</tbody></table>}</div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]"><span>Showing {visibleRows.length} of {pagination.total} employees</span><div className="flex items-center gap-2"><span>Per page</span><select className="control-input !w-auto !py-1.5" value={pagination.pageSize} disabled={pending} onChange={(event) => { load(1, Number(event.target.value), search, filter, roleFilter); }}><option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option></select><button type="button" className="btn-secondary" disabled={pending || pagination.page <= 1} onClick={() => { load(pagination.page - 1, pagination.pageSize, search, filter, roleFilter); }}>Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" className="btn-secondary" disabled={pending || pagination.page >= pagination.totalPages} onClick={() => { load(pagination.page + 1, pagination.pageSize, search, filter, roleFilter); }}>Next</button></div></div></section>
    {drawerOpen ? <><button type="button" className="app-drawer-backdrop" aria-label="Close grant access panel" onClick={requestClose} /><aside className="app-drawer-panel" aria-label="Grant access"><div className="flex items-start justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border)' }}><div><p className="section-label">Organization</p><h2 className="mt-2 text-2xl font-semibold">Grant access</h2></div><button type="button" onClick={requestClose} className="btn-secondary" aria-label="Close grant access panel">×</button></div><div className="mt-6 space-y-6"><MembershipGrantAccess email={email} role={role} pending={pending} statusMessage={message} error={error} onEmailChange={setEmail} onRoleChange={setRole} onGrant={grant} /><InfoCard label="Note">Employee access requires a matching HR employee record.</InfoCard></div></aside></> : null}<ConfirmModal open={confirmClose} title="Discard grant access changes?" message="The entered email will be cleared if you close this panel." confirmLabel="Discard changes" onConfirm={closeDrawer} onCancel={() => { setConfirmClose(false); }} /></div>;
}
