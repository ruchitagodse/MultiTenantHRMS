'use client';

import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { Drawer } from '@/components/workspaces/workspace-project-drawers';
import { FormLabel } from '@/components/ui/workspace-primitives';

const inputClass = 'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:bg-slate-50';

export function AddWorkspaceClientDrawerButton({
  initialOpen = false,
  className = 'rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white'
}: {
  initialOpen?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(initialOpen);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (initialOpen) setOpen(true);
  }, [initialOpen]);

  const close = () => {
    setOpen(false);
    setDirty(false);
    setDiscardOpen(false);
    setError(null);
    setFormKey((current) => current + 1);
    if (initialOpen) router.replace('/app/workspaces/clients');
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const requestClose = () => {
    if (pending) return;
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    close();
  };

  const create = async (event: SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/tenant/workspaces/clients', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientCode: form.get('clientCode'),
          displayName: form.get('displayName'),
          clientType: form.get('clientType'),
          legalName: form.get('legalName') || null,
          industry: form.get('industry') || null,
          primaryEmail: form.get('primaryEmail') || null,
          primaryPhone: form.get('primaryPhone') || null,
          description: form.get('description') || null
        })
      });
      const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(payload?.error?.message ?? 'Unable to create client');
      setSuccess('Client created successfully.');
      close();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to create client');
      setPending(false);
    }
  };

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => { setSuccess(null); setError(null); setOpen(true); }} className={className}>Add client</button>
      {success ? <p role="status" className="text-sm font-medium text-emerald-700">{success}</p> : null}
      {open ? <Drawer eyebrow="Workspaces / Clients" title="Add project client" description="Create a client for project delivery. This does not create a Hire client." pending={pending} onClose={requestClose}>
        <form key={formKey} onSubmit={create} onChange={() => { setDirty(true); }} className="grid gap-5 sm:grid-cols-2">
          <label><FormLabel required>Client name</FormLabel><input name="displayName" required disabled={pending} className={inputClass} autoFocus /></label>
          <label><FormLabel required>Client code</FormLabel><input name="clientCode" required disabled={pending} className={inputClass} placeholder="ACME" /></label>
          <label><FormLabel required>Client type</FormLabel><select name="clientType" required defaultValue="customer" disabled={pending} className={inputClass}><option value="prospect">Prospect</option><option value="customer">Customer</option></select></label>
          <label><FormLabel>Legal name</FormLabel><input name="legalName" disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Industry</FormLabel><input name="industry" disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Primary email</FormLabel><input name="primaryEmail" type="email" disabled={pending} className={inputClass} /></label>
          <label><FormLabel>Primary phone</FormLabel><input name="primaryPhone" disabled={pending} className={inputClass} /></label>
          <label className="sm:col-span-2"><FormLabel>Description</FormLabel><textarea name="description" disabled={pending} rows={5} className={inputClass} /></label>
          {error ? <p role="alert" className="sm:col-span-2 text-sm text-rose-600">{error}</p> : null}
          <div className="sm:col-span-2 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5"><button type="button" onClick={requestClose} disabled={pending} className="btn-secondary">Cancel</button><button type="submit" disabled={pending} className="btn-primary">{pending ? 'Creating…' : 'Create client'}</button></div>
        </form>
      </Drawer> : null}
      <ConfirmModal open={discardOpen} title="Discard new client?" message="The information entered for this client will be lost." confirmLabel="Discard changes" confirmButtonClassName="btn-secondary text-rose-700" pending={pending} onCancel={() => setDiscardOpen(false)} onConfirm={close} />
    </>
  );
}
