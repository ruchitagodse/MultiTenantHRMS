'use client';

import { FormLabel } from '@/components/ui/workspace-primitives';
import { WorkManagementModal } from '@/components/ess/work-management/work-management-modal';

export type CategoryForm = {
  name: string;
  categoryType: 'presales' | 'work';
  description: string;
  shareWithDirectReports: boolean;
  workspaceProjectId: string;
};

type CategoryModalProps = {
  form: CategoryForm;
  projects: Array<{ id: string; projectCode: string; name: string }>;
  showDirectReportsOption: boolean;
  feedback: { tone: 'success' | 'error'; message: string } | null;
  pending: boolean;
  onChange: (patch: Partial<CategoryForm>) => void;
  onSubmit: () => void;
  onClose: () => void;
};

export function CategoryModal({ form, projects, showDirectReportsOption, feedback, pending, onChange, onSubmit, onClose }: CategoryModalProps) {
  return (
    <WorkManagementModal title="Edit category" description="Categories are shared team workspaces for non-Scrum work." onClose={onClose}>
      <div className="space-y-4">
        {feedback ? <p className={feedback.tone === 'success' ? 'feedback-success' : 'feedback-error'} role="alert">{feedback.message}</p> : null}
        <label className="space-y-2 text-sm font-medium"><FormLabel required>Name</FormLabel><input className="input-field" value={form.name} onChange={(event) => onChange({ name: event.target.value })} /></label>
        <label className="space-y-2 text-sm font-medium"><FormLabel required>Workspace project</FormLabel><select className="input-field" value={form.workspaceProjectId} required onChange={(event) => onChange({ workspaceProjectId: event.target.value })}><option value="">Choose workspace project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.projectCode} | {project.name}</option>)}</select></label>
        <label className="space-y-2 text-sm font-medium"><FormLabel required>Category type</FormLabel><select className="input-field" value={form.categoryType} onChange={(event) => onChange({ categoryType: event.target.value as CategoryForm['categoryType'] })}><option value="presales">Presales</option><option value="work">Work</option></select></label>
        <label className="space-y-2 text-sm font-medium"><FormLabel>Description</FormLabel><textarea className="input-field min-h-28" value={form.description} onChange={(event) => onChange({ description: event.target.value })} /></label>
        {showDirectReportsOption ? <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"><input className="mt-1 h-4 w-4" type="checkbox" checked={form.shareWithDirectReports} onChange={(event) => onChange({ shareWithDirectReports: event.target.checked })} /><span className="space-y-1"><span className="block font-medium text-slate-900">Show this category to my direct reports</span><span className="block text-[color:var(--text-muted)]">If turned off, employees will still see this category only when they already have task history in it.</span></span></label> : null}
        <div className="flex justify-end"><button type="button" className="btn-primary" onClick={onSubmit} disabled={pending}>{pending ? 'Saving...' : 'Save Category'}</button></div>
      </div>
    </WorkManagementModal>
  );
}
