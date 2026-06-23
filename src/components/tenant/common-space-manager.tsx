'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import {
  FormLabel,
  HeadingWithInfo,
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';

type AssetSpace = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
  activeAllocationCount: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type CommonSpaceManagerProps = {
  initialSpaces?: AssetSpace[];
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

export function CommonSpaceManager({ initialSpaces = [] }: CommonSpaceManagerProps) {
  const [spaces, setSpaces] = useState<AssetSpace[]>(initialSpaces);
  const [loaded, setLoaded] = useState(initialSpaces.length > 0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [spaceName, setSpaceName] = useState('');
  const [spaceCode, setSpaceCode] = useState('');
  const [description, setDescription] = useState('');
  const [archiveTarget, setArchiveTarget] = useState<AssetSpace | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadSpaces = useCallback(() => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ assetSpaces: AssetSpace[] }>(
          '/api/tenant/asset-spaces?includeArchived=1'
        );
        setSpaces(response.assetSpaces);
        setLoaded(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load common spaces');
      }
    });
  }, [startTransition]);

  useEffect(() => {
    if (!loaded) {
      loadSpaces();
    }
  }, [loaded, loadSpaces]);

  const resetForm = () => {
    setSpaceName('');
    setSpaceCode('');
    setDescription('');
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setStatusMessage(null);
    setError(null);
    setSpaceName('');
    setSpaceCode('');
    setDescription('');
    setDrawerOpen(true);
  };

  const submitSpace = () => {
    const name = spaceName.trim();
    if (!name) {
      setError('Common space name is required.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ assetSpace: AssetSpace }>('/api/tenant/asset-spaces', {
          method: 'POST',
          body: JSON.stringify({
            name,
            code: spaceCode.trim() || null,
            description: description.trim() || null
          })
        });
        setStatusMessage('Common space created.');
        resetForm();
        loadSpaces();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to create common space');
      }
    });
  };

  const openArchiveModal = (space: AssetSpace) => {
    setStatusMessage(null);
    setError(null);
    if (space.archivedAt || !space.isActive) {
      setError('This common space is already archived.');
      return;
    }

    if (space.activeAllocationCount > 0) {
      setError(
        'Cannot archive "' +
          space.name +
          '" because ' +
          String(space.activeAllocationCount) +
          ' asset(s) are still assigned.'
      );
      return;
    }

    setArchiveTarget(space);
  };

  const closeArchiveModal = () => {
    setArchiveTarget(null);
  };

  const archiveSpace = () => {
    if (!archiveTarget) {
      return;
    }

    const target = archiveTarget;
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ assetSpace: AssetSpace }>(`/api/tenant/asset-spaces/${target.id}`, {
          method: 'DELETE'
        });
        setStatusMessage('Common space archived.');
        closeArchiveModal();
        loadSpaces();
      } catch (archiveError) {
        setError(
          archiveError instanceof Error
            ? archiveError.message
            : 'Unable to archive common space'
        );
      }
    });
  };

  const activeCount = useMemo(
    () => spaces.filter((space) => space.isActive && !space.archivedAt).length,
    [spaces]
  );
  const archivedCount = useMemo(
    () => spaces.filter((space) => Boolean(space.archivedAt) || !space.isActive).length,
    [spaces]
  );
  const allocatedAssetsCount = useMemo(
    () => spaces.reduce((total, space) => total + space.activeAllocationCount, 0),
    [spaces]
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total common spaces"
          value={spaces.length}
          hint="All shared asset locations in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active spaces"
          value={activeCount}
          hint="Available for new asset assignments."
          tone="success"
        />
        <StatCard
          label="Allocated assets"
          value={allocatedAssetsCount}
          hint="Assets currently assigned into common spaces."
          tone="warning"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Common space master"
        description="Manage shared locations used when assets are assigned to common spaces instead of employees."
        descriptionDisplay="popover"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={loadSpaces} className="btn-secondary">
              Refresh
            </button>
            <button type="button" onClick={openCreateDrawer} className="btn-primary">
              Add
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          {archivedCount > 0 ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Warning: {archivedCount} archived common space
              {archivedCount === 1 ? ' is' : 's are'} read-only and cannot be used for new assignments.
            </div>
          ) : null}

          <div className="table-shell max-h-[300px] overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Active assets</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {spaces.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
                      No common spaces available.
                    </td>
                  </tr>
                ) : (
                  spaces.map((space) => (
                    <tr key={space.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4 font-medium text-slate-900">{space.name}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">{space.code}</td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {space.activeAllocationCount}
                      </td>
                      <td className="px-4 py-4">
                        {space.archivedAt ? (
                          <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-amber-800">
                            Archived
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {space.description ?? '-'}
                      </td>
                      <td className="px-4 py-4">
                        {!space.archivedAt ? (
                          <button
                            type="button"
                            onClick={() => {
                              openArchiveModal(space);
                            }}
                            className="btn-secondary !px-3 !py-1.5"
                          >
                            Archive
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close common space drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Common space master</p>
                <HeadingWithInfo
                  title="Add common space"
                  description="Create a shared location that can receive asset allocations outside the employee flow."
                  titleClassName="text-3xl font-semibold tracking-tight text-slate-900"
                  infoLabel="Show common space form information"
                />
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 grid gap-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Space name</FormLabel>
                <input
                  value={spaceName}
                  onChange={(event) => {
                    setSpaceName(event.target.value);
                  }}
                  className="control-input"
                  placeholder="Meeting Room"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Space code
                <input
                  value={spaceCode}
                  onChange={(event) => {
                    setSpaceCode(event.target.value);
                  }}
                  className="control-input"
                  placeholder="MEETING_ROOM"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="Optional notes about this shared space."
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={submitSpace}
                  disabled={pending || !spaceName.trim()}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : 'Create common space'}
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
        title="Archive common space"
        message={
          archiveTarget
            ? (
              <>
                This will archive{' '}
                <strong className="text-slate-900">{archiveTarget.name}</strong>. Archived
                spaces cannot be used for new assignments.
              </>
            )
            : ''
        }
        confirmLabel={pending ? 'Archiving...' : 'Archive common space'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={archiveSpace}
        onCancel={closeArchiveModal}
      />
    </div>
  );
}
