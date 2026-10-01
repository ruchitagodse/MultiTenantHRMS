'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { ConfirmModal } from '@/components/ui/confirm-modal';

/* eslint-disable @typescript-eslint/no-deprecated, @typescript-eslint/no-misused-promises -- Form submissions use the stable React form event shape and await workspace API requests. */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type {
  WorkspaceProjectCategory,
  WorkspaceProjectMember,
  WorkspaceProjectSummary
} from '@/modules/workspaces';

type Option = { id: string; label: string };

const primaryButton = 'btn-primary !rounded-xl !px-4 !py-2.5 hover:underline';
const secondaryButton = 'btn-secondary !rounded-xl !px-4 !py-2.5 hover:underline';
const textButton = 'text-sm font-semibold text-blue-700 hover:text-blue-900';

async function send(url: string, method: 'POST' | 'PATCH' | 'DELETE', payload?: Record<string, unknown>) {
  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
  const result = await response.json().catch(() => null) as { error?: { message?: string } } | null;
  if (!response.ok) throw new Error(result?.error?.message ?? 'Request failed');
}

export function Drawer({
  title,
  description,
  eyebrow = 'Project workspace',
  headerAction,
  pending,
  onClose,
  children
}: {
  title: string;
  description: string;
  eyebrow?: string;
  headerAction?: ReactNode;
  pending: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, pending]);

  return (
    <>
      <button
        type="button"
        className="app-drawer-backdrop"
        aria-label={`Close ${title}`}
        onClick={pending ? undefined : onClose}
      />
      <aside className="app-drawer-panel text-left" role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="section-label">{eyebrow}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h2>
            <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">{description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerAction}
            <button type="button" onClick={onClose} className={secondaryButton} disabled={pending}>Close</button>
          </div>
        </div>
        <div className="mt-8">{children}</div>
      </aside>
    </>
  );
}

function FormActions({ pending, submitLabel, onCancel }: { pending: boolean; submitLabel: string; onCancel: () => void }) {
  return (
    <div className="flex flex-wrap justify-end gap-3 border-t border-[color:var(--border)] pt-5">
      <button type="button" className={secondaryButton} onClick={onCancel} disabled={pending}>Cancel</button>
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Saving...' : submitLabel}
      </button>
    </div>
  );
}

function useDrawerState() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };
  return { triggerRef, open, setOpen, close };
}

export function EditProjectDrawerButton({ project, apiBase, employees }: {
  project: WorkspaceProjectSummary & { manager: { id: string; displayName: string; email: string } };
  apiBase: string;
  employees: Option[];
}) {
  const router = useRouter();
  const drawer = useDrawerState();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [pendingForm, setPendingForm] = useState<FormData | null>(null);

  const persist = async (form: FormData) => {
    setPending(true);
    setError(null);
    try {
      await send(`${apiBase}/projects/${project.id}`, 'PATCH', {
        projectCode: form.get('projectCode'),
        name: form.get('name'),
        projectType: form.get('projectType') || null,
        deliveryModel: form.get('deliveryModel') || null,
        status: form.get('status'),
        priority: form.get('priority') || null,
        startDate: form.get('startDate') || null,
        targetDate: form.get('targetDate') || null,
        managerEmployeeId: form.get('managerEmployeeId'),
        description: form.get('description') || null
      });
      drawer.close();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update project');
    } finally {
      setPending(false);
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('status') === 'archived' && project.status !== 'archived') {
      setPendingForm(form);
      setArchiveConfirmOpen(true);
      return;
    }
    await persist(form);
  };

  return (
    <>
      <button ref={drawer.triggerRef} type="button" className={secondaryButton} onClick={() => { setError(null); drawer.setOpen(true); }}>
        Edit project
      </button>
      {drawer.open ? (
        <Drawer title="Edit project" description="Update the project details without leaving the workspace." pending={pending} onClose={drawer.close}>
          <form onSubmit={onSubmit} className="grid gap-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Project code
              <input name="projectCode" required defaultValue={project.projectCode} className="control-input" autoFocus />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Project name
              <input name="name" required defaultValue={project.name} className="control-input" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Project type
              <input name="projectType" defaultValue={project.projectType ?? ''} className="control-input" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Delivery model
              <input name="deliveryModel" defaultValue={project.deliveryModel ?? ''} className="control-input" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Status
              <select name="status" defaultValue={project.status} className="control-input">
                <option value="draft">Draft</option><option value="planned">Planned</option><option value="active">Active</option>
                <option value="on_hold">On hold</option><option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option><option value="archived">Archived</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Priority
              <select name="priority" defaultValue={project.priority ?? ''} className="control-input">
                <option value="">Not set</option><option value="low">Low</option><option value="medium">Medium</option>
                <option value="high">High</option><option value="critical">Critical</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] sm:col-span-2">
              Project manager
              <select name="managerEmployeeId" defaultValue={project.manager.id} className="control-input" required>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>{employee.label}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Start date
              <FormattedDateInput name="startDate"defaultValue={project.startDate?.slice(0, 10) ?? ''} className="control-input" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Target date
              <FormattedDateInput name="targetDate"defaultValue={project.targetDate?.slice(0, 10) ?? ''} className="control-input" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] sm:col-span-2">
              Description
              <textarea name="description" defaultValue={project.description ?? ''} className="control-textarea" rows={5} />
            </label>
            {error ? <p className="feedback-error sm:col-span-2" role="alert">{error}</p> : null}
            <div className="sm:col-span-2"><FormActions pending={pending} submitLabel="Save project" onCancel={drawer.close} /></div>
          </form>
        </Drawer>
      ) : null}
      <ConfirmModal open={archiveConfirmOpen} title="Archive this project?" message="Archived projects are hidden from the active project list. You can restore the project later." confirmLabel="Archive project" confirmButtonClassName="btn-secondary text-rose-700" pending={pending} onCancel={() => { setArchiveConfirmOpen(false); setPendingForm(null); }} onConfirm={() => { setArchiveConfirmOpen(false); if (pendingForm) { void persist(pendingForm); setPendingForm(null); } }} />
    </>
  );
}

export function CategoryDrawerButton({ projectId, apiBase, category }: { projectId: string; apiBase: string; category?: WorkspaceProjectCategory }) {
  const router = useRouter();
  const drawer = useDrawerState();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editing = Boolean(category);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await send(`${apiBase}/projects/${projectId}/categories${category ? `/${category.id}` : ''}`, category ? 'PATCH' : 'POST', {
        name: form.get('name'),
        categoryColor: form.get('categoryColor') || '#ffffff',
        categoryType: form.get('categoryType'),
        description: form.get('description') || null
      });
      drawer.close();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Unable to ${editing ? 'update' : 'create'} category`);
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button ref={drawer.triggerRef} type="button" className={`hover:underline ${editing ? textButton : primaryButton}`} onClick={() => { setError(null); drawer.setOpen(true); }}>
        {editing ? 'Edit' : 'Add category'}
      </button>
      {drawer.open ? (
        <Drawer title={editing ? 'Edit category' : 'Add category'} description="Manage the work classification used by this project's tasks." pending={pending} onClose={drawer.close}>
          <form onSubmit={onSubmit} className="space-y-5">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              <span className="flex items-center gap-1">
                <span>Name</span>
                <span className="text-rose-500">*</span>
              </span>
            <input name="name" required defaultValue={category?.name ?? ''} className="control-input" autoFocus />
          </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">Category type<select name="categoryType" defaultValue={category?.categoryType ?? 'work'} className="control-input"><option value="presales">Presales</option><option value="work">Work</option></select></label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Category background colour
              <span className="flex items-center gap-3">
                <input name="categoryColor" type="color" defaultValue={category?.categoryColor ?? '#ffffff'} className="h-11 w-16 cursor-pointer rounded-lg border border-slate-200 bg-white p-1" aria-label="Category background colour" />
                <span className="text-xs text-slate-500">Use white for the default background.</span>
              </span>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Description or note
              <textarea name="description" defaultValue={category?.description ?? ''} className="control-textarea" rows={5} />
            </label>
            {error ? <p className="feedback-error" role="alert">{error}</p> : null}
            <FormActions pending={pending} submitLabel={editing ? 'Save category' : 'Create category'} onCancel={drawer.close} />
          </form>
        </Drawer>
      ) : null}
    </>
  );
}

export function ArchiveCategoryButton({ projectId, apiBase, category }: { projectId: string; apiBase: string; category: WorkspaceProjectCategory }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const archive = async () => {
    setPending(true);
    setError(null);
    try {
      await send(`${apiBase}/projects/${projectId}/categories/${category.id}`, 'DELETE');
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to archive category');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button type="button" className="text-sm font-semibold text-rose-600 hover:text-rose-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={category.archivedAt !== null || category.taskCount > 0} onClick={() => { setError(null); setOpen(true); }} title={category.taskCount > 0 ? 'Categories with tasks cannot be archived' : undefined}>
        Archive
      </button>
      <ConfirmModal
        open={open}
        title="Archive category?"
        message={<>This will hide <strong>{category.name}</strong> from the active category list. Categories with tasks cannot be archived.</>}
        confirmLabel="Archive category"
        confirmButtonClassName="btn-danger"
        pending={pending}
        onConfirm={() => { void archive(); }}
        onCancel={() => { if (!pending) setOpen(false); }}
      />
      {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
    </>
  );
}

export function AddMemberDrawerButton({ projectId, apiBase, employees }: { projectId: string; apiBase: string; employees: Option[] }) {
  const router = useRouter();
  const drawer = useDrawerState();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await send(`${apiBase}/projects/${projectId}/members`, 'POST', {
        employeeId: form.get('employeeId'),
        note: form.get('note') || null,
        canManageCategories: form.get('canManageCategories') === 'on',
        isDefaultMember: form.get('isDefaultMember') === 'on'
      });
      drawer.close();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to add member');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button ref={drawer.triggerRef} type="button" className={primaryButton} onClick={() => { setError(null); drawer.setOpen(true); }} disabled={employees.length === 0}>
        Add member
      </button>
      {drawer.open ? (
        <Drawer title="Add project member" description="Add an active employee with an optional project note." pending={pending} onClose={drawer.close}>
          <form onSubmit={onSubmit} className="space-y-5">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee
              <select name="employeeId" required defaultValue="" className="control-input" autoFocus>
                <option value="" disabled>Select employee</option>
                {employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.label}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Note
              <textarea name="note" className="control-textarea" rows={5} />
            </label>
            <label className="flex items-center gap-3 text-sm text-slate-700">
              <input name="canManageCategories" type="checkbox" className="h-4 w-4" />
              <span>Can manage project categories</span>
            </label>
            <label className="flex items-center gap-3 text-sm text-slate-700"><input name="isDefaultMember" type="checkbox" className="h-4 w-4" /><span>Use as default task member</span></label>
            {error ? <p className="feedback-error" role="alert">{error}</p> : null}
            <FormActions pending={pending} submitLabel="Add member" onCancel={drawer.close} />
          </form>
        </Drawer>
      ) : null}
    </>
  );
}

export function EditMemberNoteDrawerButton({ projectId, apiBase, member, isProjectManager = false }: { projectId: string; apiBase: string; member: WorkspaceProjectMember; isProjectManager?: boolean }) {
  const router = useRouter();
  const drawer = useDrawerState();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    try {
      await send(`${apiBase}/projects/${projectId}/members/${member.id}`, 'PATCH', {
        note: form.get('note') || null,
        canManageCategories: form.get('canManageCategories') === 'on',
        isDefaultMember: form.get('isDefaultMember') === 'on'
      });
      drawer.close();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to update member note');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button ref={drawer.triggerRef} type="button" className={`${textButton} hover:underline`} onClick={() => { setError(null); drawer.setOpen(true); }}>Edit</button>
      {drawer.open ? (
        <Drawer title="Edit member" description={`Update the project note for ${member.employee.displayName}.`} pending={pending} onClose={drawer.close}>
          <form onSubmit={onSubmit} className="space-y-5">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Note
              <textarea name="note" defaultValue={member.note ?? ''} className="control-textarea" rows={6} autoFocus />
            </label>
            <label className="flex items-center gap-3 text-sm text-slate-700">
              <input name="canManageCategories" type="checkbox" className="h-4 w-4" defaultChecked={isProjectManager || member.canManageCategories} disabled={isProjectManager} />
              <span>Can manage project categories</span>
            </label>
            <label className="flex items-center gap-3 text-sm text-slate-700"><input name="isDefaultMember" type="checkbox" className="h-4 w-4" defaultChecked={member.isDefaultMember} /><span>Use as default task member</span></label>
            {error ? <p className="feedback-error" role="alert">{error}</p> : null}
            <FormActions pending={pending} submitLabel="Save note" onCancel={drawer.close} />
          </form>
        </Drawer>
      ) : null}
    </>
  );
}
