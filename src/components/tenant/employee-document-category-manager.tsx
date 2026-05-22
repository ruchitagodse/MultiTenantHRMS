'use client';

import { useEffect, useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

type EmployeeDocumentCategory = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  visibleToEmployeeByDefault: boolean;
  sortOrder: number;
  status: 'active' | 'archived';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

export function EmployeeDocumentCategoryManager({ initialCategories }: { initialCategories?: EmployeeDocumentCategory[] }) {
  const [categories, setCategories] = useState<EmployeeDocumentCategory[]>(initialCategories ?? []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    visibleToEmployeeByDefault: true,
    sortOrder: 0
  });

  const loadCategories = () => {
    startTransition(async () => {
      try {
        setError(null);
        const response = await requestJson<{ categories: EmployeeDocumentCategory[] }>(
          '/api/tenant/employee-document-categories'
        );
        setCategories(response.categories);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load categories');
      }
    });
  };

  useEffect(() => {
    if (initialCategories) {
      setCategories(initialCategories);
      return;
    }

    loadCategories();
  }, [initialCategories]);

  const resetForm = () => {
    setEditingId(null);
    setIsFormOpen(false);
    setForm({
      name: '',
      code: '',
      description: '',
      visibleToEmployeeByDefault: true,
      sortOrder: 0
    });
  };

  const saveCategory = () => {
    startTransition(async () => {
      try {
        setError(null);
        setStatusMessage(null);

        if (editingId) {
          await requestJson(`/api/tenant/employee-document-categories/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(form)
          });
          setStatusMessage('Document category updated.');
        } else {
          await requestJson('/api/tenant/employee-document-categories', {
            method: 'POST',
            body: JSON.stringify(form)
          });
          setStatusMessage('Document category created.');
        }

        resetForm();
        loadCategories();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save category');
      }
    });
  };

  const deleteCategory = (categoryId: string) => {
    startTransition(async () => {
      try {
        setError(null);
        setStatusMessage(null);
        await requestJson(`/api/tenant/employee-document-categories/${categoryId}`, {
          method: 'DELETE'
        });
        setStatusMessage('Document category deleted.');
        if (editingId === categoryId) {
          resetForm();
        }
        loadCategories();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete category');
      }
    });
  };

  const editCategory = (category: EmployeeDocumentCategory) => {
    setEditingId(category.id);
    setIsFormOpen(true);
    setForm({
      name: category.name,
      code: category.code,
      description: category.description ?? '',
      visibleToEmployeeByDefault: category.visibleToEmployeeByDefault,
      sortOrder: category.sortOrder
    });
  };

  return (
    <div className="space-y-6">
      <SectionCard
        label="Documents"
        title="Document categories"
        description="Manage reusable document categories for employee records across the tenant."
        actions={
          !isFormOpen ? (
            <button
              type="button"
              onClick={() => {
                setStatusMessage(null);
                setError(null);
                setEditingId(null);
                setIsFormOpen(true);
                setForm({
                  name: '',
                  code: '',
                  description: '',
                  visibleToEmployeeByDefault: true,
                  sortOrder: 0
                });
              }}
              className="btn-primary"
            >
              Add category
            </button>
          ) : null
        }
      >
        {isFormOpen ? (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Category name
                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value
                    }))
                  }
                  className="control-input"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Code
                <input
                  value={form.code}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      code: event.target.value
                    }))
                  }
                  className="control-input"
                />
              </label>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value
                    }))
                  }
                  className="control-textarea"
                />
              </label>
              <div className="grid gap-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Sort order
                  <input
                    type="number"
                    min="0"
                    max="999"
                    value={form.sortOrder}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        sortOrder: Number(event.target.value)
                      }))
                    }
                    className="control-input"
                  />
                </label>
                <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
                  <input
                    type="checkbox"
                    checked={form.visibleToEmployeeByDefault}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        visibleToEmployeeByDefault: event.target.checked
                      }))
                    }
                    className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                  />
                  Visible to employees by default
                </label>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={saveCategory} className="btn-primary">
                {editingId ? 'Update category' : 'Save category'}
              </button>
              <button type="button" onClick={resetForm} className="btn-secondary">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-6 text-sm text-[color:var(--text-muted)]">
            Add a document category to organize employee files like ID proofs, contracts, and policy acknowledgements.
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Category list"
        description="Review existing categories and edit or delete the ones you no longer need."
      >
        <div className="table-shell divide-y divide-[color:var(--border)]">
          {categories.length ? (
            categories.map((category) => (
              <div
                key={category.id}
                className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{category.name}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {category.description ?? category.code}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    {category.code} | sort {category.sortOrder}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="status-pill-neutral">
                    {category.visibleToEmployeeByDefault ? 'Employee visible' : 'Internal'}
                  </span>
                  <button
                    type="button"
                    onClick={() => editCategory(category)}
                    className="btn-secondary"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCategory(category.id)}
                    className="btn-danger"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
              No document categories yet.
            </div>
          )}
        </div>
      </SectionCard>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
      {pending ? <p className="text-sm text-[color:var(--text-muted)]">Saving changes...</p> : null}
    </div>
  );
}
