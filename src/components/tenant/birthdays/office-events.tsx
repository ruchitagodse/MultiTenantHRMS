'use client';

import { useMemo, useState, useTransition } from 'react';
import type { CelebrationEvent, BirthdayFilters } from './birthday-types';

type EventType = CelebrationEvent['eventType'];
type AudienceScope = CelebrationEvent['audienceScope'];

const EVENT_TYPES: Array<{ value: EventType; label: string }> = [
  { value: 'town_hall', label: 'Town hall' },
  { value: 'festival', label: 'Festival' },
  { value: 'team_celebration', label: 'Team celebration' },
  { value: 'awards', label: 'Awards' },
  { value: 'offsite', label: 'Offsite' },
  { value: 'other', label: 'Other' }
];

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers }
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof data === 'object' && data && 'message' in data ? String((data as { message: unknown }).message) : 'Request failed');
  return data as T;
};

const toInputDateTime = (value: string) => {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const formatEventDate = (value: string) => new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
}).format(new Date(value));

const labelForEventType = (type: EventType) => EVENT_TYPES.find((item) => item.value === type)?.label ?? 'Other';

type EventForm = {
  title: string;
  eventType: EventType;
  description: string;
  startsAt: string;
  endsAt: string;
  audienceScope: AudienceScope;
  departmentId: string;
  officeId: string;
};

const newForm = (): EventForm => ({
  title: '', eventType: 'other', description: '', startsAt: '', endsAt: '', audienceScope: 'company', departmentId: '', officeId: ''
});

const formFromEvent = (event: CelebrationEvent): EventForm => ({
  title: event.title,
  eventType: event.eventType,
  description: event.description ?? '',
  startsAt: toInputDateTime(event.startsAt),
  endsAt: event.endsAt ? toInputDateTime(event.endsAt) : '',
  audienceScope: event.audienceScope,
  departmentId: event.department?.id ?? '',
  officeId: event.office?.id ?? ''
});

export function OfficeEvents({ events, filters, onChanged, compact = false }: { events: CelebrationEvent[]; filters: BirthdayFilters; onChanged: () => void; compact?: boolean }) {
  const [editing, setEditing] = useState<CelebrationEvent | null>(null);
  const [form, setForm] = useState<EventForm>(newForm);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const sortedEvents = useMemo(() => [...events].sort((a, b) => a.startsAt.localeCompare(b.startsAt)), [events]);
  const update = <K extends keyof EventForm>(key: K, value: EventForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  const closeForm = () => { setOpen(false); setEditing(null); setForm(newForm()); setError(null); };
  const startCreate = () => { setEditing(null); setForm(newForm()); setError(null); setOpen(true); };
  const startEdit = (event: CelebrationEvent) => { setEditing(event); setForm(formFromEvent(event)); setError(null); setOpen(true); };
  const body = () => ({
    title: form.title,
    eventType: form.eventType,
    description: form.description || null,
    startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : '',
    endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
    audienceScope: form.audienceScope,
    departmentId: form.audienceScope === 'department' ? form.departmentId || null : null,
    officeId: form.audienceScope === 'office' ? form.officeId || null : null
  });
  const save = () => startTransition(async () => {
    setError(null);
    try {
      await requestJson(editing ? `/api/tenant/celebration-events/${editing.id}` : '/api/tenant/celebration-events', {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body())
      });
      closeForm();
      onChanged();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to save event'); }
  });
  const remove = (event: CelebrationEvent) => startTransition(async () => {
    setError(null);
    try {
      await requestJson(`/api/tenant/celebration-events/${event.id}`, { method: 'DELETE' });
      onChanged();
    } catch (removeError) { setError(removeError instanceof Error ? removeError.message : 'Unable to remove event'); }
  });

  return <div className={compact ? 'space-y-4' : 'space-y-5'}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-sm font-semibold text-slate-900">Office events</p><p className="mt-1 text-sm text-[color:var(--text-muted)]">Publish town halls, festivals, team celebrations, awards, or offsites. RSVP is not included.</p></div>
      <button type="button" className="btn-primary" disabled={isPending} onClick={startCreate}>Add event</button>
    </div>
    {error && !open ? <p className="text-sm text-rose-700">{error}</p> : null}
    {open ? <><button type="button" aria-label="Close office event drawer" className="app-drawer-backdrop" disabled={isPending} onClick={closeForm} /><aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label={editing ? 'Edit office event' : 'Add office event'}>
      <div className="flex items-start justify-between gap-3 border-b border-[color:var(--border)] pb-4"><div><p className="section-label">Office events</p><h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">{editing ? 'Edit event' : 'Add event'}</h2><p className="mt-1 text-sm text-[color:var(--text-muted)]">Publish an event without RSVP or attendance tracking.</p></div><button type="button" className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--border)] text-xl text-slate-500 hover:text-slate-950" aria-label="Close office event drawer" disabled={isPending} onClick={closeForm}>×</button></div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">Title<input className="input-field mt-1" value={form.title} disabled={isPending} onChange={(event) => update('title', event.target.value)} placeholder="Diwali celebration" /></label>
        <label className="block text-sm font-medium text-slate-700">Event type<select className="input-field mt-1" value={form.eventType} disabled={isPending} onChange={(event) => update('eventType', event.target.value as EventType)}>{EVENT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
        <label className="block text-sm font-medium text-slate-700">Starts at<input type="datetime-local" className="input-field mt-1" value={form.startsAt} disabled={isPending} onChange={(event) => update('startsAt', event.target.value)} /></label>
        <label className="block text-sm font-medium text-slate-700">Ends at <span className="font-normal text-slate-500">(optional)</span><input type="datetime-local" className="input-field mt-1" value={form.endsAt} disabled={isPending} onChange={(event) => update('endsAt', event.target.value)} /></label>
        <label className="block text-sm font-medium text-slate-700 md:col-span-2">Description <span className="font-normal text-slate-500">(optional)</span><textarea className="input-field mt-1 min-h-24" value={form.description} disabled={isPending} onChange={(event) => update('description', event.target.value)} /></label>
        <label className="block text-sm font-medium text-slate-700">Audience<select className="input-field mt-1" value={form.audienceScope} disabled={isPending} onChange={(event) => update('audienceScope', event.target.value as AudienceScope)}><option value="company">Everyone</option><option value="office">One office</option><option value="department">One department</option></select></label>
        {form.audienceScope === 'office' ? <label className="block text-sm font-medium text-slate-700">Office<select className="input-field mt-1" value={form.officeId} disabled={isPending} onChange={(event) => update('officeId', event.target.value)}><option value="">Select office</option>{filters.officeOptions.map((office) => <option key={office.id} value={office.id}>{office.name}</option>)}</select></label> : null}
        {form.audienceScope === 'department' ? <label className="block text-sm font-medium text-slate-700">Department<select className="input-field mt-1" value={form.departmentId} disabled={isPending} onChange={(event) => update('departmentId', event.target.value)}><option value="">Select department</option>{filters.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label> : null}
      </div>
      {error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-2 border-t border-[color:var(--border)] pt-5"><button type="button" className="btn-secondary" disabled={isPending} onClick={closeForm}>Cancel</button><button type="button" className="btn-primary" disabled={isPending} onClick={save}>{isPending ? 'Saving...' : editing ? 'Save changes' : 'Publish event'}</button></div>
    </aside></> : null}
    <div className={`divide-y divide-[color:var(--border)] overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white${compact ? ' max-h-[25rem] overflow-y-auto' : ''}`}>
      {sortedEvents.length === 0 ? <p className="px-5 py-10 text-center text-sm text-[color:var(--text-muted)]">No office events in the next 120 days.</p> : sortedEvents.map((event) => <div key={event.id} className={`flex flex-wrap items-start justify-between gap-4 px-5 py-4${compact ? ' px-4 py-3' : ''}`}><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-950">{event.title}</p><span className="status-pill-warning">{labelForEventType(event.eventType)}</span><span className="status-pill-neutral">{event.audienceScope === 'company' ? 'Everyone' : event.office?.name ?? event.department?.name ?? 'Targeted'}</span></div><p className="mt-1 text-sm text-slate-700">{formatEventDate(event.startsAt)}{event.endsAt ? ` – ${formatEventDate(event.endsAt)}` : ''}</p>{event.description ? <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm text-[color:var(--text-muted)]">{event.description}</p> : null}</div><div className="flex shrink-0 gap-2"><button type="button" className="btn-secondary" disabled={isPending} onClick={() => startEdit(event)}>Edit</button><button type="button" className="btn-secondary text-rose-700" disabled={isPending} onClick={() => remove(event)}>Delete</button></div></div>)}
    </div>
  </div>;
}
