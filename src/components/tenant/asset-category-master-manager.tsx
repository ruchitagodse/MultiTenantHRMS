'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  FormLabel,
  HeadingWithInfo,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import { buildCsv, triggerCsvDownload } from '@/components/tenant/master-export-utils';

type AssetCategory = {
  id: string;
  tenantId: string;
  categoryName: string;
  categoryCode: string;
  generationTemplate: string;
  counterNextValue: number;
  counterPadding: number;
  description: string | null;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  nextGeneratedAssetCode: string;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (typeof payload === 'object' && payload !== null) {
      const maybeError = payload as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return payload as T;
};

const buildPreviewCode = (
  categoryCode: string,
  generationTemplate: string,
  counterNextValue: number,
  counterPadding: number
) =>
  generationTemplate
    .trim()
    .replaceAll('{categoryCode}', categoryCode.trim().toUpperCase())
    .replaceAll('{counter}', String(counterNextValue).padStart(counterPadding, '0'));

type AssetCategoryMasterManagerProps = {
  initialCategories?: AssetCategory[];
};

export function AssetCategoryMasterManager({
  initialCategories = []
}: AssetCategoryMasterManagerProps) {
  const [categories, setCategories] = useState<AssetCategory[]>(initialCategories);
  const [loaded, setLoaded] = useState(initialCategories.length > 0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryCode, setCategoryCode] = useState('');
  const [generationTemplate, setGenerationTemplate] = useState('{categoryCode}/{counter}');
  const [counterNextValue, setCounterNextValue] = useState('1');
  const [counterPadding, setCounterPadding] = useState('4');
  const [description, setDescription] = useState('');
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<AssetCategory | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadCategories = useCallback(() => {
    startTransition(async () => {
      try {
        const query = new URLSearchParams({ includeArchived: '1' });
        if (search.trim()) {
          query.set('search', search.trim());
        }
        const response = await requestJson<{ assetCategories: AssetCategory[] }>(
          `/api/tenant/asset-categories?${query.toString()}`
        );
        setCategories(response.assetCategories);
        setLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load categories');
      }
    });
  }, [search, startTransition]);

  useEffect(() => {
    const timer = window.setTimeout(loadCategories, 250);
    return () => window.clearTimeout(timer);
  }, [loadCategories]);

  const resetForm = () => {
    setEditingCategoryId(null);
    setCategoryName('');
    setCategoryCode('');
    setGenerationTemplate('{categoryCode}/{counter}');
    setCounterNextValue('1');
    setCounterPadding('4');
    setDescription('');
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    resetForm();
    setDrawerOpen(true);
  };

  const openEditDrawer = (category: AssetCategory) => {
    setStatusMessage(null);
    setError(null);
    if (category.archivedAt) {
      setError('Archived asset categories are read-only. Restore it before editing.');
      return;
    }
    setEditingCategoryId(category.id);
    setCategoryName(category.categoryName);
    setCategoryCode(category.categoryCode);
    setGenerationTemplate(category.generationTemplate);
    setCounterNextValue(String(category.counterNextValue));
    setCounterPadding(String(category.counterPadding));
    setDescription(category.description ?? '');
    setDrawerOpen(true);
  };

  const submitCategory = () => {
    const name = categoryName.trim();
    const code = categoryCode.trim();
    const template = generationTemplate.trim();
    const nextCounter = Number(counterNextValue);
    const padding = Number(counterPadding);

    if (!name || !code) {
      setError('Category name and code are required.');
      return;
    }

    if (!Number.isInteger(nextCounter) || nextCounter < 1) {
      setError('Next counter value must be a positive integer.');
      return;
    }

    if (!Number.isInteger(padding) || padding < 1 || padding > 8) {
      setError('Counter padding must be between 1 and 8.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const payload = {
          categoryName: name,
          categoryCode: code,
          generationTemplate: template,
          counterNextValue: nextCounter,
          counterPadding: padding,
          description: description.trim() || null
        };

        if (editingCategoryId) {
          await requestJson<{ assetCategory: AssetCategory }>(
            `/api/tenant/asset-categories/${editingCategoryId}`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload)
            }
          );
          setStatusMessage('Asset category updated.');
        } else {
          await requestJson<{ assetCategory: AssetCategory }>('/api/tenant/asset-categories', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Asset category created.');
        }

        resetForm();
        loadCategories();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save category');
      }
    });
  };

  const openArchiveModal = (category: AssetCategory) => {
    setStatusMessage(null);
    setError(null);
    if (category.archivedAt) {
      setError('This category is already archived.');
      return;
    }

    setArchiveTarget(category);
  };

  const closeArchiveModal = () => {
    setArchiveTarget(null);
  };

  const archiveCategory = () => {
    if (!archiveTarget) {
      return;
    }

    const target = archiveTarget;
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ assetCategory: AssetCategory }>(
          `/api/tenant/asset-categories/${target.id}`,
          {
            method: 'DELETE'
          }
        );
        setStatusMessage('Asset category archived.');
        closeArchiveModal();
        loadCategories();
      } catch (archiveError) {
        setError(archiveError instanceof Error ? archiveError.message : 'Unable to archive category');
      }
    });
  };

  const restoreCategory = (categoryId: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ assetCategory: AssetCategory }>(
          `/api/tenant/asset-categories/${categoryId}/restore`,
          {
            method: 'POST'
          }
        );
        setStatusMessage('Asset category restored.');
        loadCategories();
      } catch (restoreError) {
        setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore category');
      }
    });
  };

  const activeCount = useMemo(
    () => categories.filter((category) => category.isActive && !category.archivedAt).length,
    [categories]
  );
  const archivedCount = useMemo(
    () => categories.filter((category) => Boolean(category.archivedAt) || !category.isActive).length,
    [categories]
  );
  const archivedReadOnlyCount = archivedCount;
  const previewCode = buildPreviewCode(
    categoryCode || 'CATEGORY',
    generationTemplate || '{categoryCode}/{counter}',
    Number.isFinite(Number(counterNextValue)) ? Number(counterNextValue) : 1,
    Number.isFinite(Number(counterPadding)) ? Number(counterPadding) : 4
  );

  const downloadCategoriesCsv = () => {
    const csv = buildCsv(
      ['Name', 'Code', 'Template', 'Next counter', 'Next code', 'Status'],
      categories.map((category) => [
        category.categoryName,
        category.categoryCode,
        category.generationTemplate,
        String(category.counterNextValue),
        category.nextGeneratedAssetCode,
        category.archivedAt ? 'Archived' : category.isActive ? 'Active' : 'Inactive'
      ])
    );

    triggerCsvDownload('asset-categories.csv', csv);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total categories"
          value={categories.length}
          hint="All category master records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active categories"
          value={activeCount}
          hint="Available for new asset creation."
          tone="success"
        />
        <StatCard
          label="Archived categories"
          value={archivedCount}
          hint="Visible for history and migration."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Asset categories"
        description="Manage governed categories and the code generation rules used when new assets are created."
        descriptionDisplay="popover"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={loadCategories} className="btn-secondary">
              Refresh
            </button>
            <button type="button" onClick={downloadCategoriesCsv} className="btn-secondary">
              Export
            </button>
            <button type="button" onClick={openCreateDrawer} className="btn-primary">
              Add category
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="filter-bar">
            <label className="space-y-1">
              <FormLabel>Search</FormLabel>
              <input
                id="asset-category-search"
                type="search"
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
                placeholder="Search categories"
                className="control-input"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-3 pb-4">
            <button
              type="button"
              onClick={() => setSearch(draftSearch.trim())}
              className="btn-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftSearch('');
                setSearch('');
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          </div>
        </div>
        {archivedReadOnlyCount > 0 ? (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Warning: {archivedReadOnlyCount} archived asset category
            {archivedReadOnlyCount === 1 ? ' is' : 'ies are'} read-only and cannot be used for new
            asset creation.
          </div>
        ) : null}
        <div className="table-shell max-h-[400px] overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Template</th>
                <th className="px-4 py-3 font-semibold">Next counter</th>
                <th className="px-4 py-3 font-semibold">Next code</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No asset categories found.
                  </td>
                </tr>
              ) : (
                categories.map((category) => (
                  <tr key={category.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4 font-medium text-slate-900">{category.categoryName}</td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {category.categoryCode}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {category.generationTemplate}
                    </td>
                    <td className="px-4 py-4">{category.counterNextValue}</td>
                    <td className="px-4 py-4 text-slate-700">{category.nextGeneratedAssetCode}</td>
                    <td className="px-4 py-4">
                      {category.archivedAt ? (
                        <span className="status-pill-neutral">Archived</span>
                      ) : category.isActive ? (
                        <span className="status-pill-success">Active</span>
                      ) : (
                        <span className="status-pill-neutral">Inactive</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        {category.archivedAt ? (
                          <button
                            type="button"
                            onClick={() => {
                              restoreCategory(category.id);
                            }}
                            className="btn-primary !rounded-full !px-4 !py-2"
                          >
                            Restore
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                openEditDrawer(category);
                              }}
                              className="btn-secondary !rounded-full !px-4 !py-2"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                openArchiveModal(category);
                              }}
                              className="btn-accent !rounded-full !px-4 !py-2"
                            >
                              Archive
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close asset category drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto border-r bg-white px-6 py-6 shadow-2xl sm:px-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Asset category master</p>
                <HeadingWithInfo
                  title={editingCategoryId ? 'Update category' : 'Add category'}
                  description="Keep category names, codes, and generated asset identifiers consistent for new assets."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show asset category form information"
                />
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Category name</FormLabel>
                  <input
                    value={categoryName}
                    onChange={(event) => {
                      setCategoryName(event.target.value);
                    }}
                    className="control-input"
                    placeholder="Laptop"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Category code</FormLabel>
                  <input
                    value={categoryCode}
                    onChange={(event) => {
                      setCategoryCode(event.target.value);
                    }}
                    className="control-input"
                    placeholder="LAP"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Generation template</FormLabel>
                  <input
                    value={generationTemplate}
                    onChange={(event) => {
                      setGenerationTemplate(event.target.value);
                    }}
                    className="control-input"
                    placeholder="UJB/{categoryCode}/{counter}"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Counter padding</FormLabel>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    value={counterPadding}
                    onChange={(event) => {
                      setCounterPadding(event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Next counter value</FormLabel>
                  <input
                    type="number"
                    min="1"
                    value={counterNextValue}
                    onChange={(event) => {
                      setCounterNextValue(event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                <div className="rounded-[var(--radius-lg)] border border-dashed border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
                  <p className="font-medium text-slate-900">Preview</p>
                  <p className="mt-2">Next asset code: {previewCode}</p>
                </div>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="Optional notes about this category."
                />
              </label>

              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={submitCategory} disabled={pending} className="btn-primary">
                  {pending ? 'Saving...' : editingCategoryId ? 'Update category' : 'Create category'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Cancel
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive asset category"
        message={
          archiveTarget ? (
            <>
              This will archive <strong className="text-slate-900">{archiveTarget.categoryName}</strong>.
              Archived categories stay visible for history but cannot be used for new asset creation.
            </>
          ) : (
            ''
          )
        }
        confirmLabel={pending ? 'Archiving...' : 'Archive category'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={archiveCategory}
        onCancel={closeArchiveModal}
      />
    </div>
  );
}
