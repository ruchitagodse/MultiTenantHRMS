'use client';

import { type SyntheticEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { Drawer } from '@/components/workspaces/workspace-project-drawers';
import { FormLabel } from '@/components/ui/workspace-primitives';
import type { WorkspaceClientSummary } from '@/modules/workspaces';

const detailLabel = 'text-xs font-semibold uppercase tracking-wide text-slate-500';
const detailValue = 'mt-1 text-sm font-semibold text-slate-900';
const inputClass = 'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:bg-slate-50';
type EditValues = { clientCode: string; displayName: string; clientType: WorkspaceClientSummary['clientType']; legalName: string; industry: string; primaryEmail: string; primaryPhone: string };

const editValuesFor = (client: WorkspaceClientSummary): EditValues => ({
  clientCode: client.clientCode,
  displayName: client.displayName,
  clientType: client.clientType,
  legalName: client.legalName ?? '',
  industry: client.industry ?? '',
  primaryEmail: client.primaryContact?.email ?? '',
  primaryPhone: client.primaryContact?.phone ?? ''
});

export function WorkspaceClientDrawerActions({ client, canEdit }: { client: WorkspaceClientSummary; canEdit: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<'view' | 'edit' | null>(null);
  const [values, setValues] = useState(() => editValuesFor(client));
  const [pending, setPending] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(editValuesFor(client));

  const close = () => {
    setMode(null);
    setDiscardOpen(false);
    setError(null);
    setPending(false);
    setValues(editValuesFor(client));
  };
  const requestClose = () => {
    if (pending) return;
    if (mode === 'edit' && dirty) setDiscardOpen(true);
    else close();
  };
  const update = <Key extends keyof EditValues>(key: Key, value: EditValues[Key]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };
  const save = async (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/tenant/workspaces/clients/${client.id}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, legalName: values.legalName || null, industry: values.industry || null, primaryEmail: values.primaryEmail || null, primaryPhone: values.primaryPhone || null }) });
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.error?.message ?? 'Unable to update client');
      setSuccess('Client updated.');
      close();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update client');
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex justify-end gap-2"><button type="button" onClick={() => { setSuccess(null); setMode('view'); }} className="btn-secondary !rounded-xl !px-3 !py-2">View</button>{canEdit ? <button type="button" onClick={() => { setSuccess(null); setValues(editValuesFor(client)); setMode('edit'); }} className="btn-secondary !rounded-xl !px-3 !py-2">Edit</button> : null}</div>
      {success ? <p role="status" className="text-xs font-medium text-emerald-700">{success}</p> : null}
      {mode ? <Drawer eyebrow="Workspaces / Clients" title={mode === 'view' ? 'Client Details' : 'Edit Client'} description={mode === 'view' ? 'Review the client profile, stakeholders, resource allocation, and delivery projects.' : 'Update the selected project-delivery client.'} pending={pending} onClose={requestClose}>
        {mode === 'edit' ? <form onSubmit={save} className="grid gap-5 sm:grid-cols-2"><label><FormLabel required>Client name</FormLabel><input value={values.displayName} onChange={(event) => { update('displayName', event.target.value); }} required disabled={pending} className={inputClass} autoFocus /></label><label><FormLabel required>Client code</FormLabel><input value={values.clientCode} onChange={(event) => { update('clientCode', event.target.value); }} required disabled={pending} className={inputClass} /></label><label><FormLabel required>Client type</FormLabel><select value={values.clientType} onChange={(event) => { update('clientType', event.target.value as EditValues['clientType']); }} required disabled={pending} className={inputClass}><option value="prospect">Prospect</option><option value="customer">Customer</option></select></label><label><FormLabel>Legal name</FormLabel><input value={values.legalName} onChange={(event) => { update('legalName', event.target.value); }} disabled={pending} className={inputClass} /></label><label><FormLabel>Industry</FormLabel><input value={values.industry} onChange={(event) => { update('industry', event.target.value); }} disabled={pending} className={inputClass} /></label><label><FormLabel>Primary email</FormLabel><input type="email" value={values.primaryEmail} onChange={(event) => { update('primaryEmail', event.target.value); }} disabled={pending} className={inputClass} /></label><label><FormLabel>Primary phone</FormLabel><input value={values.primaryPhone} onChange={(event) => { update('primaryPhone', event.target.value); }} disabled={pending} className={inputClass} /></label>{error ? <p role="alert" className="sm:col-span-2 text-sm text-rose-600">{error}</p> : null}<div className="sm:col-span-2 flex justify-end gap-3 border-t border-slate-100 pt-5"><button type="button" onClick={requestClose} disabled={pending} className="btn-secondary">Cancel</button><button type="submit" disabled={pending || !dirty} className="btn-primary">{pending ? 'Saving…' : 'Save changes'}</button></div></form> : <div className="space-y-8"><section><h3 className="border-b border-slate-200 pb-3 text-lg font-semibold text-slate-900">Client overview</h3><dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4"><div><dt className={detailLabel}>Client code</dt><dd className={detailValue}>{client.clientCode}</dd></div><div><dt className={detailLabel}>Client type</dt><dd className={detailValue}>{client.clientType === 'customer' ? 'Customer' : 'Prospect'}</dd></div><div><dt className={detailLabel}>Status</dt><dd className="mt-1"><span className={client.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>{client.status}</span></dd></div><div><dt className={detailLabel}>Legal name</dt><dd className={detailValue}>{client.legalName ?? 'Not set'}</dd></div><div><dt className={detailLabel}>Industry</dt><dd className={detailValue}>{client.industry ?? 'Not set'}</dd></div><div><dt className={detailLabel}>Primary email</dt><dd className={detailValue}>{client.primaryContact?.email ?? 'Not set'}</dd></div><div><dt className={detailLabel}>Primary phone</dt><dd className={detailValue}>{client.primaryContact?.phone ?? 'Not set'}</dd></div><div className="sm:col-span-2"><dt className={detailLabel}>Description</dt><dd className={detailValue}>No description added.</dd></div></dl></section><section><h3 className="border-b border-slate-200 pb-3 text-lg font-semibold text-slate-900">Account stakeholders</h3><div className="mt-4 grid gap-4 md:grid-cols-2"><article className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className={detailLabel}>HR business partner (internal)</p><p className="mt-3 font-semibold text-slate-900">Not assigned</p><p className="mt-1 text-sm text-slate-500">Internal stakeholder information is not configured.</p></article><article className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-4 text-center"><p className={detailLabel}>Primary client contact</p><p className="mt-2 font-semibold text-slate-900">{client.primaryContact?.name ?? 'No primary contact assigned'}</p><p className="mt-1 text-sm text-slate-500">{client.primaryContact?.email ?? 'Contact details are not configured.'}</p></article></div></section><section><h3 className="border-b border-slate-200 pb-3 text-lg font-semibold text-slate-900">HR resource allocation</h3><div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm text-slate-600">Resource allocation is not configured for this client.</div></section><section><h3 className="border-b border-slate-200 pb-3 text-lg font-semibold text-slate-900">Delivery projects ({client.projectCount})</h3><div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-sm text-slate-600">Project details are not loaded in this frontend-only view.</div></section></div>}
      </Drawer> : null}
      <ConfirmModal open={discardOpen} title="Discard client changes?" message="Your unsaved client changes will be lost." confirmLabel="Discard changes" confirmButtonClassName="btn-secondary text-rose-700" pending={pending} onCancel={() => { setDiscardOpen(false); }} onConfirm={close} />
    </div>
  );
}
