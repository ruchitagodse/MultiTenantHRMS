'use client';

import { useEffect, useState, useTransition } from 'react';
import { SectionCard } from '@/components/ui/workspace-primitives';

type HelpdeskCategory = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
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
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

export function HelpdeskCategoryManager({
  initialCategories
}: {
  initialCategories?: HelpdeskCategory[];
}) {
  const DESCRIPTION_MAX_LENGTH = 240;
  const [categories, setCategories] = useState<HelpdeskCategory[]>(initialCategories ?? []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<{
    name?: string;
    code?: string;
    description?: string;
  }>({});
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState({
    name: '',
    code: '',
    description: ''
  });

  const loadCategories = () => {
    startTransition(async () => {
      try {
        setError(null);
        const response = await requestJson<{ categories: HelpdeskCategory[] }>(
          '/api/tenant/helpdesk/categories'
        );
        setCategories(response.categories);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load helpdesk categories');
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
      description: ''
    });
  };

  const saveCategory = () => {
    const nextErrors: {
      name?: string;
      code?: string;
      description?: string;
    } = {};

    if (!form.name.trim()) {
      nextErrors.name = 'Category name is required.';
    } else if (form.name.trim().length < 2 || form.name.trim().length > 80) {
      nextErrors.name = 'Category name must be between 2 and 80 characters.';
    }

    if (!form.code.trim()) {
      nextErrors.code = 'Category code is required.';
    } else if (form.code.trim().length < 2 || form.code.trim().length > 50) {
      nextErrors.code = 'Category code must be between 2 and 50 characters.';
    }

  if (form.description.length > DESCRIPTION_MAX_LENGTH) {
      nextErrors.description =
        'Description must be ' + String(DESCRIPTION_MAX_LENGTH) + ' characters or fewer.';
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
          await requestJson(`/api/tenant/helpdesk/categories/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(form)
          });
          setStatusMessage('Helpdesk category updated.');
        } else {
          await requestJson('/api/tenant/helpdesk/categories', {
            method: 'POST',
            body: JSON.stringify(form)
          });
          setStatusMessage('Helpdesk category created.');
        }

        resetForm();
        loadCategories();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save category');
      }
    });
  };

  const toggleActiveState = (category: HelpdeskCategory) => {
    startTransition(async () => {
      try {
        setError(null);
        setStatusMessage(null);
        await requestJson(`/api/tenant/helpdesk/categories/${category.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            isActive: !category.isActive
          })
        });
        setStatusMessage(category.isActive ? 'Category deactivated.' : 'Category activated.');
        loadCategories();
      } catch (updateError) {
        setError(updateError instanceof Error ? updateError.message : 'Unable to update category');
      }
    });
  };

  const startEdit = (category: HelpdeskCategory) => {
    setEditingId(category.id);
    setIsFormOpen(true);
    setForm({
      name: category.name,
      code: category.code,
      description: category.description ?? ''
    });
  };

  return (
    <div className="space-y-6">
      <SectionCard
        label="Helpdesk"
        title="Category management"
        description="Create and maintain tenant-specific helpdesk categories for ticket routing."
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
                description: ''
              });
            }}
            className="btn-primary"
          >
            Add category
          </button>
        }
      >
        <div className="rounded-[var(--radius-xl)] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] px-5 py-6 text-sm text-[color:var(--text-muted)]">
          Categories are tenant-scoped and control which ticket groups employees can choose while raising helpdesk requests.
        </div>
      </SectionCard>

      <SectionCard
        title="Category list"
        description="Activate, deactivate, and edit categories used in Helpdesk ticket creation."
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
                    {category.code}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={category.isActive ? 'status-pill-success' : 'status-pill-neutral'}>
                    {category.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      startEdit(category);
                    }}
                    className="btn-secondary"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleActiveState(category);
                    }}
                    className="btn-secondary"
                  >
                    {category.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-5 py-6 text-sm text-[color:var(--text-muted)]">
              No helpdesk categories yet.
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
            aria-label="Close helpdesk category drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Helpdesk</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingId ? 'Edit category' : 'Add category'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Create and maintain tenant-specific helpdesk categories for ticket routing.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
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
                    placeholder="Payroll"
                  />
                  {formErrors.name ? <p className="feedback-error">{formErrors.name}</p> : null}
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Category code
                  <input
                    value={form.code}
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        code: event.target.value
                      }));
                    }}
                    className="control-input"
                    placeholder="payroll"
                  />
                  {formErrors.code ? <p className="feedback-error">{formErrors.code}</p> : null}
                </label>
              </div>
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
                <button type="button" onClick={resetForm} className="btn-secondary">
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
