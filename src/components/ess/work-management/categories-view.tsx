'use client';

import { labelize } from './work-management.utils';

type CategoryRow = {
  id: string;
  name: string;
  categoryColor?: string;
  categoryType: 'presales' | 'work';
  description: string | null;
  shareWithDirectReports: boolean;
  status: string;
  workspaceProjectId: string | null;
  createdBy: { membershipId: string; employeeId: string | null; displayName: string; email: string };
  permissions: { canEdit: boolean; canArchive: boolean; canCreateTask: boolean };
};

type WorkspaceProject = { id: string; projectCode: string; name: string };

type CategoriesViewProps = {
  categories: CategoryRow[];
  workspaceProjects: WorkspaceProject[];
  onEditCategory: (category: CategoryRow) => void;
  onArchiveCategory: (category: CategoryRow) => void;
};

export function CategoriesView({
  categories,
  workspaceProjects,
  onEditCategory,
  onArchiveCategory
}: CategoriesViewProps) {
  if (categories.length === 0) {
    return <p className="py-16 text-center text-sm text-slate-500">No categories matched this view.</p>;
  }

  return (
    <div className="table-shell">
      <table className="w-full min-w-[1000px] text-left text-sm">
        <thead className="sticky top-0 z-20 bg-white text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
          <tr>
            <th className="px-5 py-3 font-semibold">Category name</th>
            <th className="px-5 py-3 font-semibold">Workspace</th>
            <th className="px-5 py-3 font-semibold">Description</th>
            <th className="px-5 py-3 font-semibold">Created by</th>
            <th className="px-5 py-3 font-semibold">Visibility</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {categories.map((category) => {
            const project = category.workspaceProjectId
              ? workspaceProjects.find((item) => item.id === category.workspaceProjectId)
              : null;

            return (
              <tr key={category.id} className="border-t border-[color:var(--border)]">
                <td className="px-5 py-4">
                  <p className="flex items-center gap-2 font-semibold text-slate-900">
                    <span className="h-3 w-3 rounded-full border border-slate-300" style={{ backgroundColor: category.categoryColor ?? '#ffffff' }} aria-hidden="true" />
                    {category.name}
                  </p>
                </td>
                <td className="px-5 py-4 text-[color:var(--text-muted)]">
                  {project ? `${project.projectCode} | ${project.name}` : category.workspaceProjectId ? 'Workspace unavailable' : 'No workspace'}
                </td>
                <td className="max-w-96 px-5 py-4 leading-6 text-[color:var(--text-muted)]">{category.description || 'No description'}</td>
                <td className="px-5 py-4">{category.createdBy.displayName}</td>
                <td className="px-5 py-4">
                  {category.shareWithDirectReports ? <span className="status-pill-success">Shared to reports</span> : <span className="status-pill-neutral">Private history only</span>}
                </td>
                <td className="px-5 py-4"><span className="status-pill-neutral">{labelize(category.status)}</span></td>
                <td className="px-5 py-4 text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    {category.permissions.canEdit ? <button type="button" className="btn-secondary" onClick={() => onEditCategory(category)}>Edit</button> : null}
                    {category.permissions.canArchive ? <button type="button" className="btn-secondary" onClick={() => onArchiveCategory(category)}>Archive</button> : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
