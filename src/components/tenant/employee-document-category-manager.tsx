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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

export function EmployeeDocumentCategoryManager({ initialCategories }: { initialCategories?: EmployeeDocumentCategory[] }) {
  const DESCRIPTION_MAX_LENGTH = 240;
  const [categories, setCategories] = useState<EmployeeDocumentCategory[]>(initialCategories ?? []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowErrorCategoryId, setRowErrorCategoryId] = useState<string | null>(null);
  const [rowErrorMessage, setRowErrorMessage] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<{
    name?: string;
    code?: string;
    description?: string;
    sortOrder?: string;
  }>({});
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
      return;
    }

    loadCategories();
  }, [initialCategories]);

  const resetForm = () => {
    setEditingId(null);
    setIsFormOpen(false);
    setFormErrors({});
    setForm({
      name: '',
      code: '',
      description: '',
      visibleToEmployeeByDefault: true,
      sortOrder: 0
    });
  };

  const saveCategory = () => {
    const nextErrors: {
      name?: string;
      code?: string;
      description?: string;
      sortOrder?: string;
    } = {};

    if (!form.name.trim()) {
      nextErrors.name = 'Category name is required.';
    } else if (form.name.trim().length < 2 || form.name.trim().length > 80) {
      nextErrors.name = 'Category name must be between 2 and 80 characters.';
    }

    if (!form.code.trim()) {
      nextErrors.code = 'Code is required.';
    } else if (form.code.trim().length < 2 || form.code.trim().length > 40) {
      nextErrors.code = 'Code must be between 2 and 40 characters.';
    }

    if (form.description.length > DESCRIPTION_MAX_LENGTH) {
      nextErrors.description = `Description must be ${String(
        DESCRIPTION_MAX_LENGTH
      )} characters or fewer.`;
    }

    if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0 || form.sortOrder > 999) {
      nextErrors.sortOrder = 'Sort order must be a whole number between 0 and 999.';
    }

    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError('Please fix the highlighted fields.');
      return;
    }

    startTransition(async () => {
      try {
        setError(null);
        setStatusMessage(null);
        setFormErrors({});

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
        setRowErrorCategoryId(null);
        setRowErrorMessage(null);
        await requestJson(`/api/tenant/employee-document-categories/${categoryId}`, {
          method: 'DELETE'
        });
        setStatusMessage('Document category deleted.');
        if (editingId === categoryId) {
          resetForm();
        }
        loadCategories();
      } catch (deleteError) {
        const message =
          deleteError instanceof Error ? deleteError.message : 'Unable to delete category';
        setError(message);
        setRowErrorCategoryId(categoryId);
        setRowErrorMessage(message);
      }
    });
  };

  const editCategory = (category: EmployeeDocumentCategory) => {
    setRowErrorCategoryId(null);
    setRowErrorMessage(null);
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
        }
      >
        <div className="rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-6 text-sm text-[color:var(--text-muted)]">
          Add a document category to organize employee files like ID proofs, contracts, and policy acknowledgements.
        </div>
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
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{category.name}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {category.description ?? category.code}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                    {category.code} | sort {category.sortOrder}
                  </p>
                  {rowErrorCategoryId === category.id && rowErrorMessage ? (
                    <p className="feedback-error mt-3">{rowErrorMessage}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="status-pill-neutral">
                    {category.visibleToEmployeeByDefault ? 'Employee visible' : 'Internal'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      editCategory(category);
                    }}
                    className="btn-secondary"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteCategory(category.id);
                    }}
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

      {isFormOpen ? (
        <>
          <button
            type="button"
            aria-label="Close document category drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              resetForm();
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Documents</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingId ? 'Edit document category' : 'Add document category'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Create reusable document categories for employee records across the tenant.
                </p>
              </div>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                    }}
                    className="btn-secondary !px-4 !py-2"
                  >
                    Close
                  </button>
            </div>

            <div className="mt-8 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Category name
                  <input
                    value={form.name}
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        name: event.target.value
                      }));
                    }}
                    className="control-input"
                  />
                  {formErrors.name ? <p className="feedback-error">{formErrors.name}</p> : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Code
                  <input
                    value={form.code}
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        code: event.target.value
                      }));
                    }}
                    className="control-input"
                  />
                  {formErrors.code ? <p className="feedback-error">{formErrors.code}</p> : null}
                </label>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Description
                  <textarea
                    value={form.description}
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        description: event.target.value
                      }));
                    }}
                    className="control-textarea"
                    maxLength={DESCRIPTION_MAX_LENGTH}
                  />
                  <p className="text-xs text-[color:var(--text-soft)]">
                    {Math.max(DESCRIPTION_MAX_LENGTH - form.description.length, 0)} characters remaining
                  </p>
                  {formErrors.description ? <p className="feedback-error">{formErrors.description}</p> : null}
                </label>
                <div className="grid gap-4">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Sort order
                    <input
                      type="number"
                      min="0"
                      max="999"
                      value={form.sortOrder}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          sortOrder: Number(event.target.value)
                        }));
                      }}
                      className="control-input"
                    />
                    {formErrors.sortOrder ? <p className="feedback-error">{formErrors.sortOrder}</p> : null}
                  </label>
                  <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={form.visibleToEmployeeByDefault}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          visibleToEmployeeByDefault: event.target.checked
                        }));
                      }}
                      className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                    />
                    Visible to employees by default
                  </label>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    saveCategory();
                  }}
                  className="btn-primary"
                >
                  {editingId ? 'Update category' : 'Save category'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
