'use client';

/* eslint-disable @typescript-eslint/no-deprecated, @typescript-eslint/no-misused-promises -- React form submit handlers await API requests and use the stable form event shape. */

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FormLabel, PageHeader } from '@/components/ui/workspace-primitives';

type Option = { id: string; label: string };
const inputClass = 'mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50';
const submitClass = 'rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-50';

async function send(url: string, payload: Record<string, unknown>) {
  const response = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const result = await response.json().catch(() => null) as { data?: { id?: string }; error?: { message?: string } } | null;
  if (!response.ok) throw new Error(result?.error?.message ?? 'Request failed');
  return result?.data;
}

function FormShell({ title, subtitle, children, unified = false }: { title: string; subtitle: string; children: React.ReactNode; unified?: boolean }) {
  if (unified) {
    return <div className="surface-card mx-auto max-w-5xl overflow-hidden">
      <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-7 md:px-10 md:py-8">
        <p className="section-label">Workspaces</p>
        <h1 className="page-title mt-3">{title}</h1>
        <p className="page-subtitle mt-3">{subtitle}</p>
      </div>
      <div className="p-6 md:p-10">{children}</div>
    </div>;
  }

  return <div className="space-y-6"><PageHeader label="Workspaces" title={title} subtitle={subtitle}/><div className="surface-card mx-auto max-w-3xl p-6 md:p-8">{children}</div></div>;
}

export function CreateClientForm() {
  const router = useRouter(); const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); const form = new FormData(event.currentTarget); try { const row = await send('/api/tenant/workspaces/clients', { clientCode: form.get('clientCode'), displayName: form.get('displayName'), legalName: form.get('legalName') || null, industry: form.get('industry') || null, primaryEmail: form.get('primaryEmail') || null, primaryPhone: form.get('primaryPhone') || null, description: form.get('description') || null }); router.push(`/app/workspaces/clients/${String(row?.id)}`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to create client'); setPending(false); } };
  return <FormShell unified title="Add project client" subtitle="Create a project-delivery client. This does not create a Hire client."><form onSubmit={onSubmit} className="grid gap-x-8 gap-y-6 sm:grid-cols-2"><label><FormLabel required>Client code</FormLabel><input name="clientCode" required className={inputClass} placeholder="ACME"/></label><label><FormLabel required>Display name</FormLabel><input name="displayName" required className={inputClass}/></label><label><FormLabel>Legal name</FormLabel><input name="legalName" className={inputClass}/></label><label><FormLabel>Industry</FormLabel><input name="industry" className={inputClass}/></label><label><FormLabel>Primary email</FormLabel><input name="primaryEmail" type="email" className={inputClass}/></label><label><FormLabel>Primary phone</FormLabel><input name="primaryPhone" className={inputClass}/></label><label className="sm:col-span-2"><FormLabel>Description</FormLabel><textarea name="description" className={inputClass} rows={4}/></label>{error ? <p className="sm:col-span-2 text-sm text-rose-600">{error}</p> : null}<div className="sm:col-span-2 flex justify-end border-t border-slate-100 pt-6"><button disabled={pending} className={submitClass}>{pending ? 'Creating...' : 'Create client'}</button></div></form></FormShell>;
}

export function CreateProjectForm({ apiBase, returnBase, clients, managers, managerRequired }: { apiBase: string; returnBase: string; clients: Option[]; managers: Option[]; managerRequired: boolean }) {
  const router = useRouter(); const [pending, setPending] = useState(false); const [error, setError] = useState<string | null>(null);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); setError(null); const form = new FormData(event.currentTarget); const payload: Record<string, unknown> = { clientId: form.get('clientId'), projectCode: form.get('projectCode'), name: form.get('name'), description: form.get('description') || null, projectType: form.get('projectType') || null, deliveryModel: form.get('deliveryModel') || null, startDate: form.get('startDate') || null, targetDate: form.get('targetDate') || null, status: 'planned' }; if (managerRequired) payload.managerEmployeeId = form.get('managerEmployeeId'); try { const row = await send(`${apiBase}/projects`, payload); router.push(`${returnBase}/projects/${String(row?.id)}`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to create project'); setPending(false); } };
  return <FormShell title="Create project" subtitle="Create the delivery project, assign its manager, then add activities and members."><form onSubmit={onSubmit} className="grid gap-5 sm:grid-cols-2"><label><FormLabel required>Client</FormLabel><select name="clientId" required className={inputClass}><option value="">Select client</option>{clients.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>{managerRequired ? <label><FormLabel required>Project manager</FormLabel><select name="managerEmployeeId" required className={inputClass}><option value="">Select manager</option>{managers.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label> : null}<label><FormLabel required>Project code</FormLabel><input name="projectCode" required className={inputClass} placeholder="ACME-WEB-01"/></label><label><FormLabel required>Project name</FormLabel><input name="name" required className={inputClass}/></label><label><FormLabel>Project type</FormLabel><input name="projectType" className={inputClass} placeholder="Web development"/></label><label><FormLabel>Delivery model</FormLabel><input name="deliveryModel" className={inputClass} placeholder="Fixed scope"/></label><label><FormLabel>Start date</FormLabel><input name="startDate" type="date" className={inputClass}/></label><label><FormLabel>Target date</FormLabel><input name="targetDate" type="date" className={inputClass}/></label><label className="sm:col-span-2"><FormLabel>Description</FormLabel><textarea name="description" className={inputClass} rows={4}/></label>{error ? <p className="sm:col-span-2 text-sm text-rose-600">{error}</p> : null}<div className="sm:col-span-2"><button disabled={pending || clients.length === 0} className={submitClass}>{pending ? 'Creating...' : 'Create project'}</button>{clients.length === 0 ? <p className="mt-3 text-sm text-amber-700">A Workspace client must be created first.</p> : null}</div></form></FormShell>;
}

export function CreateCategoryForm({ apiBase, returnBase, projectId }: { apiBase: string; returnBase: string; projectId: string }) {
  const router = useRouter(); const [error, setError] = useState<string | null>(null); const [pending, setPending] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); const form = new FormData(event.currentTarget); try { await send(`${apiBase}/projects/${projectId}/categories`, { name: form.get('name'), description: form.get('description') || null }); router.push(`${returnBase}/projects/${projectId}#categories`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to create category'); setPending(false); } };
  return <FormShell title="Add work category" subtitle="Create the activity classification used by this project's work-management tasks."><form onSubmit={onSubmit} className="space-y-5"><label><FormLabel required>Name</FormLabel><input name="name" required className={inputClass}/></label><label><FormLabel>Description or note</FormLabel><textarea name="description" rows={4} className={inputClass}/></label>{error ? <p className="text-sm text-rose-600">{error}</p> : null}<button disabled={pending} className={submitClass}>{pending ? 'Creating...' : 'Create category'}</button></form></FormShell>;
}

export function AddMemberForm({ apiBase, returnBase, projectId, employees }: { apiBase: string; returnBase: string; projectId: string; employees: Option[] }) {
  const router = useRouter(); const [error, setError] = useState<string | null>(null); const [pending, setPending] = useState(false);
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setPending(true); const form = new FormData(event.currentTarget); try { await send(`${apiBase}/projects/${projectId}/members`, { employeeId: form.get('employeeId'), note: form.get('note') || null }); router.push(`${returnBase}/projects/${projectId}#team`); router.refresh(); } catch (caught) { setError(caught instanceof Error ? caught.message : 'Unable to add member'); setPending(false); } };
  return <FormShell title="Add project member" subtitle="Add an active employee with an optional project note."><form onSubmit={onSubmit} className="space-y-5"><label><FormLabel required>Employee</FormLabel><select name="employeeId" required className={inputClass}><option value="">Select employee</option>{employees.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label><FormLabel>Note</FormLabel><textarea name="note" rows={4} className={inputClass}/></label>{error ? <p className="text-sm text-rose-600">{error}</p> : null}<button disabled={pending} className={submitClass}>{pending ? 'Adding...' : 'Add member'}</button></form></FormShell>;
}
