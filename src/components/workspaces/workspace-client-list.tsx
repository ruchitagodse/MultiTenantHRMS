'use client';

import Link from 'next/link';
import { type SyntheticEvent, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { TableLoading } from '@/components/ui/table-loading';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { AddWorkspaceClientDrawerButton } from '@/components/workspaces/workspace-client-drawer';
import { WorkspaceTabs } from '@/components/workspaces/workspace-tabs';
import { WorkspaceClientDrawerActions } from '@/components/workspaces/workspace-client-drawer-actions';
import type { WorkspaceClientListOptions, WorkspaceClientSummary, WorkspaceClientsResponse } from '@/modules/workspaces';

type ClientFilters = Required<Pick<WorkspaceClientListOptions, 'search' | 'status' | 'clientType' | 'hasActiveProjects' | 'updatedWithin' | 'kpi' | 'sort' | 'pageSize'>>;

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(value));

const statusClassName = (status: WorkspaceClientSummary['status']) => {
  switch (status) {
    case 'active': return 'status-pill-success';
    case 'prospect': return 'status-pill-brand';
    case 'inactive': return 'status-pill-neutral';
    case 'archived': return 'status-pill-danger';
  }
};

const statusLabel = (status: WorkspaceClientSummary['status']) => status.replace(/^./, (letter) => letter.toUpperCase());

const buildHref = (filters: ClientFilters, page: number) => {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.status !== 'all') params.set('status', filters.status);
  if (filters.clientType !== 'all') params.set('clientType', filters.clientType);
  if (filters.hasActiveProjects !== 'all') params.set('hasActiveProjects', filters.hasActiveProjects);
  if (filters.updatedWithin !== 'all') params.set('updatedWithin', filters.updatedWithin);
  if (filters.kpi !== 'all') params.set('kpi', filters.kpi);
  if (filters.sort !== 'name_asc') params.set('sort', filters.sort);
  if (filters.pageSize !== 25) params.set('pageSize', String(filters.pageSize));
  if (page !== 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/app/workspaces/clients?${query}` : '/app/workspaces/clients';
};

export function WorkspaceClients({ response, filters, initialAddOpen = false, canEdit }: { response: WorkspaceClientsResponse; filters: ClientFilters; initialAddOpen?: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { data: clients, meta, summary } = response;
  const firstRecord = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize + 1;
  const lastRecord = Math.min(meta.page * meta.pageSize, meta.total);
  const navigate = (href: string) => {
    startTransition(() => {
      router.push(href);
    });
  };

  const applyFilters = (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const value = (name: string, fallback: string) => {
      const entry = values.get(name);
      return typeof entry === 'string' ? entry : fallback;
    };
    navigate(buildHref({
      search: value('search', '').trim(),
      status: value('status', 'all') as ClientFilters['status'],
      clientType: value('clientType', 'all') as ClientFilters['clientType'],
      hasActiveProjects: value('hasActiveProjects', 'all') as ClientFilters['hasActiveProjects'],
      updatedWithin: value('updatedWithin', 'all') as ClientFilters['updatedWithin'],
      kpi: filters.kpi,
      sort: value('sort', 'name_asc') as ClientFilters['sort'],
      pageSize: Number(value('pageSize', '25'))
    }, 1));
  };

  return (
    <div className="space-y-6">
      <WorkspaceTabs active="clients" />
      <PageHeader label="Workspaces / Clients" title="Project clients" subtitle="Clients represented here purchase delivery services, not recruitment services." actions={canEdit ? <AddWorkspaceClientDrawerButton initialOpen={initialAddOpen} /> : undefined} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => { navigate(buildHref({ ...filters, kpi: 'all' }, 1)); }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${filters.kpi === 'all' ? 'border-rose-400 bg-rose-50/70' : 'border-slate-200 bg-white hover:border-slate-300'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Total Records</span>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.total}</p>
          <p className="mt-2 text-xs text-slate-500">All customer and prospect records after your filters.</p>
        </button>
        <button
          type="button"
          onClick={() => { navigate(buildHref({ ...filters, kpi: 'customer' }, 1)); }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${filters.kpi === 'customer' ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-white hover:border-emerald-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Customers</span>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {summary.customer}
          </p>
          <p className="mt-2 text-xs text-slate-500">Actual client accounts, excluding prospects.</p>
        </button>
        <button
          type="button"
          onClick={() => { navigate(buildHref({ ...filters, kpi: 'prospect' }, 1)); }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${filters.kpi === 'prospect' ? 'border-sky-300 bg-sky-50/70' : 'border-slate-200 bg-white hover:border-sky-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Prospects</span>
          <p className="mt-2 text-2xl font-bold text-slate-900">{summary.prospect}</p>
          <p className="mt-2 text-xs text-slate-500">Potential future clients not yet converted to customers.</p>
        </button>
        <button
          type="button"
          onClick={() => { navigate(buildHref({ ...filters, kpi: 'active_customer' }, 1)); }}
          className={`rounded-2xl border p-5 text-left shadow-sm transition ${filters.kpi === 'active_customer' ? 'border-amber-300 bg-amber-50/70' : 'border-slate-200 bg-white hover:border-amber-200'}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Active Customers</span>
          <p className="mt-2 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {summary.activeCustomer}
          </p>
          <p className="mt-2 text-xs text-slate-500">Customer records whose status is currently active.</p>
        </button>
      </div>

      <SectionCard title="Clients" description={`${String(meta.total)} clients`}>
        <form onSubmit={applyFilters} className="filter-bar mb-6" aria-busy={isPending}>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Search clients<input name="search" defaultValue={filters.search} placeholder="Name, code, industry, or legal name" className="control-input normal-case tracking-normal font-medium" disabled={isPending} /></label>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Status<select name="status" defaultValue={filters.status} className="control-input normal-case tracking-normal font-medium" disabled={isPending}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></select></label>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Client type<select name="clientType" defaultValue={filters.clientType} className="control-input normal-case tracking-normal font-medium" disabled={isPending}><option value="all">All types</option><option value="prospect">Prospect</option><option value="customer">Customer</option></select></label>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Active projects<select name="hasActiveProjects" defaultValue={filters.hasActiveProjects} className="control-input normal-case tracking-normal font-medium" disabled={isPending}><option value="all">All clients</option><option value="yes">Has active projects</option><option value="no">No active projects</option></select></label>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Updated recently<select name="updatedWithin" defaultValue={filters.updatedWithin} className="control-input normal-case tracking-normal font-medium" disabled={isPending}><option value="all">Any time</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option></select></label>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Sort by<select name="sort" defaultValue={filters.sort} className="control-input normal-case tracking-normal font-medium" disabled={isPending}><option value="name_asc">Name: A to Z</option><option value="name_desc">Name: Z to A</option><option value="updated_desc">Recently updated</option><option value="updated_asc">Least recently updated</option></select></label>
          <label className="grid gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Rows per page<select name="pageSize" defaultValue={String(filters.pageSize)} className="control-input normal-case tracking-normal font-medium" disabled={isPending}><option value="10">10</option><option value="25">25</option><option value="50">50</option><option value="100">100</option></select></label>
          <div className="flex items-end justify-end gap-3 lg:col-span-4"><button type="submit" disabled={isPending} className="btn-primary">{isPending ? 'Applying…' : 'Apply filters'}</button><Link href="/app/workspaces/clients" aria-disabled={isPending} tabIndex={isPending ? -1 : undefined} onClick={(event) => { if (isPending) event.preventDefault(); }} className="btn-secondary aria-disabled:pointer-events-none aria-disabled:opacity-50">Reset</Link></div>
        </form>

        {clients.length ? (
          <div className="table-shell relative" aria-busy={isPending}>
            <TableLoading pending={isPending} />
            <table className={isPending ? 'w-full min-w-[1120px] text-left text-sm opacity-50' : 'w-full min-w-[1120px] text-left text-sm'}>
              <thead className="sticky top-0 z-10 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500"><tr><th scope="col" className="w-16 px-5 py-3 font-semibold">#</th><th scope="col" className="px-5 py-3 font-semibold">Client</th><th scope="col" className="px-5 py-3 font-semibold">Industry</th><th scope="col" className="px-5 py-3 font-semibold">Primary contact</th><th scope="col" className="px-5 py-3 font-semibold">Projects</th><th scope="col" className="px-5 py-3 font-semibold">Last updated</th><th scope="col" className="px-5 py-3 font-semibold">Status</th><th scope="col" className="px-5 py-3 text-right font-semibold">Action</th></tr></thead>
              <tbody>{clients.map((client, index) => <tr key={client.id} className="border-t border-[color:var(--border)]"><td className="px-5 py-4 text-slate-500">{firstRecord + index}</td><td className="px-5 py-4"><p className="font-semibold text-slate-900">{client.displayName}</p><p className="mt-1 text-xs font-medium text-slate-500">{client.clientCode}</p></td><td className="px-5 py-4 text-slate-600">{client.industry ?? 'Not set'}</td><td className="px-5 py-4">{client.primaryContact ? <div><p className="font-medium text-slate-800">{client.primaryContact.name}</p><p className="mt-1 text-xs text-slate-500">{client.primaryContact.email ?? client.primaryContact.phone ?? 'No contact details'}</p></div> : <span className="text-slate-500">Not added</span>}</td><td className="px-5 py-4 text-slate-700"><span className="font-medium">{client.projectCount}</span><span className="text-slate-500"> total · {client.activeProjectCount} active</span></td><td className="px-5 py-4 text-slate-600">{formatDate(client.updatedAt)}</td><td className="px-5 py-4"><span className="status-pill-brand">{client.clientType === 'customer' ? 'Customer' : 'Prospect'}</span><span className={`${statusClassName(client.status)} ml-2`}>{statusLabel(client.status)}</span></td><td className="px-5 py-4 text-right"><WorkspaceClientDrawerActions client={client} canEdit={canEdit} /></td></tr>)}</tbody>
            </table>
          </div>
        ) : (
          <div className="relative rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center" aria-busy={isPending}>
            <TableLoading pending={isPending} />
            <p className="text-lg font-semibold text-slate-900">{meta.total === 0 && !filters.search && filters.status === 'all' ? 'No workspace clients yet' : 'No clients match these filters'}</p>
            <p className="mt-2 text-sm text-slate-600">{meta.total === 0 && !filters.search && filters.status === 'all' ? 'Create a project client before adding delivery projects.' : 'Try changing or clearing your search and client filters.'}</p>
            {meta.total === 0 && !filters.search && filters.status === 'all' ? canEdit ? <div className="mt-4"><AddWorkspaceClientDrawerButton className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white" /></div> : null : <Link href="/app/workspaces/clients" className="mt-4 inline-flex rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800">Clear filters</Link>}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600"><p>{meta.total === 0 ? 'No clients to show' : `Showing ${firstRecord}–${lastRecord} of ${meta.total}`}</p><div className="flex items-center gap-3"><button type="button" disabled={isPending || meta.page <= 1} onClick={() => { navigate(buildHref(filters, Math.max(1, meta.page - 1))); }} className="btn-secondary">Previous</button><span aria-live="polite">Page {meta.page} of {meta.totalPages}</span><button type="button" disabled={isPending || meta.page >= meta.totalPages} onClick={() => { navigate(buildHref(filters, Math.min(meta.totalPages, meta.page + 1))); }} className="btn-secondary">Next</button></div></div>
      </SectionCard>
    </div>
  );
}
