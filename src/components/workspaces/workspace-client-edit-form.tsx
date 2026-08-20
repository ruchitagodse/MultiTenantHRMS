'use client';

import { type SyntheticEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, PageHeader } from '@/components/ui/workspace-primitives';
import type { WorkspaceClientDetailResponse } from '@/modules/workspaces';

const inputClass = 'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:bg-slate-50';

type FormValues = {
  clientCode: string;
  displayName: string;
  clientType: 'prospect' | 'customer';
  legalName: string;
  industry: string;
  primaryEmail: string;
  primaryPhone: string;
  description: string;
  status: 'prospect' | 'active' | 'inactive' | 'archived';
};

const toFormValues = (client: WorkspaceClientDetailResponse['data']): FormValues => ({
  clientCode: client.clientCode,
  displayName: client.displayName,
  clientType: client.clientType,
  legalName: client.legalName ?? '',
  industry: client.industry ?? '',
  primaryEmail: client.primaryEmail ?? '',
  primaryPhone: client.primaryPhone ?? '',
  description: client.description ?? '',
  status: client.status
});

export function EditWorkspaceClientForm({ client }: { client: WorkspaceClientDetailResponse['data'] }) {
  const router = useRouter();
  const initialValues = useMemo(() => toFormValues(client), [client]);
  const [values, setValues] = useState(initialValues);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const detailHref = `/app/workspaces/clients/${client.id}`;
  const isDirty = JSON.stringify(values) !== JSON.stringify(initialValues);

  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty || pending) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isDirty, pending]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending && !discardOpen) {
        if (isDirty) setDiscardOpen(true);
        else router.push(detailHref);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [detailHref, discardOpen, isDirty, pending, router]);

  const requestClose = () => {
    if (pending) return;
    if (isDirty) {
      setDiscardOpen(true);
      return;
    }
    router.push(detailHref);
  };

  const update = <Key extends keyof FormValues>(key: Key, value: FormValues[Key]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const persist = async () => {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/tenant/workspaces/clients/${client.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...values,
          legalName: values.legalName || null,
          industry: values.industry || null,
          primaryEmail: values.primaryEmail || null,
          primaryPhone: values.primaryPhone || null,
          description: values.description || null
        })
      });
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.error?.message ?? 'Unable to update client');
      router.push(`${detailHref}?updated=1`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update client');
      setPending(false);
    }
  };

  const save = (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    if (values.status === 'archived' && initialValues.status !== 'archived') {
      setArchiveConfirmOpen(true);
      return;
    }
    void persist();
  };

  return (
    <div className="space-y-6">
      <PageHeader label={`Workspaces / Clients / ${client.clientCode}`} title={`Edit ${client.displayName}`} subtitle="Update this project-delivery client. Changes are saved to the workspace client record." />
      <form onSubmit={save} className="surface-card mx-auto max-w-5xl p-6 md:p-10">
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <label><FormLabel required>Client name</FormLabel><input value={values.displayName} onChange={(event) => update('displayName', event.target.value)} required disabled={pending} className={inputClass} /></label>
          <label><FormLabel required>Client code</FormLabel><input value={values.clientCode} onChange={(event) => update('clientCode', event.target.value)} required disabled={pending} className={inputClass} /></label>
          <label><FormLabel required>Client type</FormLabel><select value={values.clientType} onChange={(event) => update('clientType', event.target.value as FormValues['clientType'])} required disabled={pending} className={inputClass}><option value="prospect">Prospect</option><option value="customer">Customer</option></select></label>
          <label><FormLabel>Legal name</FormLabel><input value={values.legalName} onChange={(event) => update('legalName', event.target.value)} disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Industry</FormLabel><input value={values.industry} onChange={(event) => update('industry', event.target.value)} disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Primary email</FormLabel><input value={values.primaryEmail} onChange={(event) => update('primaryEmail', event.target.value)} type="email" disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Primary phone</FormLabel><input value={values.primaryPhone} onChange={(event) => update('primaryPhone', event.target.value)} disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Status</FormLabel><select value={values.status} onChange={(event) => update('status', event.target.value as FormValues['status'])} disabled={pending} className={inputClass}><option value="prospect">Prospect</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></select></label>
          <label className="sm:col-span-2"><FormLabel>Description</FormLabel><textarea value={values.description} onChange={(event) => update('description', event.target.value)} disabled={pending} rows={5} className={inputClass} /></label>
          {error ? <p className="sm:col-span-2 text-sm text-rose-600" role="alert">{error}</p> : null}
          <div className="sm:col-span-2 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-6"><button type="button" onClick={requestClose} disabled={pending} className="btn-secondary">Cancel</button><button type="submit" disabled={pending || !isDirty} className="btn-primary">{pending ? 'Saving…' : 'Save changes'}</button></div>
        </div>
      </form>
      <ConfirmModal open={discardOpen} title="Discard client changes?" message="Your unsaved client changes will be lost." confirmLabel="Discard changes" confirmButtonClassName="btn-secondary text-rose-700" pending={pending} onCancel={() => setDiscardOpen(false)} onConfirm={() => router.push(detailHref)} />
      <ConfirmModal open={archiveConfirmOpen} title="Archive this client?" message="Archived clients are no longer available for new project creation. You can reactivate the client later." confirmLabel="Archive client" confirmButtonClassName="btn-secondary text-rose-700" pending={pending} onCancel={() => setArchiveConfirmOpen(false)} onConfirm={() => { void persist(); }} />
    </div>
  );
}
