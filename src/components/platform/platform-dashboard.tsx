'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  InfoCard,
  SectionCard,
  SplitPanel,
  StatCard
} from '@/components/ui/workspace-primitives';

type TenantSummary = {
  id: string;
  name: string;
  slug: string;
  subdomain: string;
  status: 'draft' | 'active' | 'suspended';
  createdAt: string;
  onboardingStatus: string;
  invite?: {
    initialAdminName: string | null;
    initialAdminEmail: string;
    deliveryStatus: 'pending' | 'sent' | 'failed';
    emailSentAt: string | null;
    lastDeliveryError: string | null;
  } | null;
};

type CreateTenantState = {
  name: string;
  slug: string;
  subdomain: string;
  initialAdminName: string;
  initialAdminEmail: string;
};

type TenantDetailResponse = {
  tenant: {
    id: string;
    name: string;
    slug: string;
    subdomain: string;
    status: TenantSummary['status'];
    onboardingStatus: string;
    invite: {
      initialAdminName: string | null;
      initialAdminEmail: string;
      deliveryStatus: 'pending' | 'sent' | 'failed';
      emailSentAt: string | null;
      lastDeliveryError: string | null;
    } | null;
  };
};

type PlatformDashboardProps = {
  view?: 'overview' | 'list' | 'create' | 'onboarding';
};

const fetchJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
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

const formatLabel = (value: string) =>
  value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());

export function PlatformDashboard({
  view = 'overview'
}: PlatformDashboardProps) {
  const emptyTenantState: CreateTenantState = {
    name: '',
    slug: '',
    subdomain: '',
    initialAdminName: '',
    initialAdminEmail: ''
  };
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [createState, setCreateState] = useState<CreateTenantState>(emptyTenantState);
  const [error, setError] = useState<string | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    onboardingStatus: '',
    deliveryStatus: ''
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    status: '',
    onboardingStatus: '',
    deliveryStatus: ''
  });

  const loadTenants = () => {
    startTransition(async () => {
      try {
        const response = await fetchJson<{ tenants: TenantSummary[] }>('/api/platform/tenants');
        setTenants(response.tenants);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load tenants');
      }
    });
  };

  useEffect(() => {
    loadTenants();
  }, []);

  const resetDrawer = () => {
    setCreateState(emptyTenantState);
    setEditingTenantId(null);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setError(null);
    setStatusMessage(null);
    setCreateState(emptyTenantState);
    setEditingTenantId(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (tenantId: string) => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        const response = await fetchJson<TenantDetailResponse>(
          `/api/platform/tenants/${tenantId}`
        );
        setCreateState({
          name: response.tenant.name,
          slug: response.tenant.slug,
          subdomain: response.tenant.subdomain,
          initialAdminName: response.tenant.invite?.initialAdminName ?? '',
          initialAdminEmail: response.tenant.invite?.initialAdminEmail ?? ''
        });
        setEditingTenantId(response.tenant.id);
        setDrawerOpen(true);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load tenant details');
      }
    });
  };

  const saveTenant = () => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        if (editingTenantId) {
          await fetchJson(`/api/platform/tenants/${editingTenantId}`, {
            method: 'PATCH',
            body: JSON.stringify(createState)
          });
          setStatusMessage('Tenant updated.');
        } else {
          await fetchJson('/api/platform/tenants', {
            method: 'POST',
            body: JSON.stringify(createState)
          });
          setStatusMessage('Tenant created and onboarding invite processed.');
        }
        resetDrawer();
        loadTenants();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : editingTenantId
              ? 'Unable to update tenant'
              : 'Unable to create tenant'
        );
      }
    });
  };

  const updateTenantStatus = (tenantId: string, status: TenantSummary['status']) => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await fetchJson(`/api/platform/tenants/${tenantId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status })
        });
        setStatusMessage(`Tenant moved to ${status}.`);
        loadTenants();
      } catch (statusError) {
        setError(statusError instanceof Error ? statusError.message : 'Unable to update tenant status');
      }
    });
  };

  const loadOnboardingStatus = () => {
    if (!selectedTenantId) {
      setStatusMessage('Select a tenant first.');
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const response = await fetchJson<{
          onboardingStatus: {
            onboardingStatus: string;
            tenantStatus: string;
            initialAdminAssigned: boolean;
          };
        }>(`/api/platform/tenants/${selectedTenantId}/onboarding-status`);

        setStatusMessage(
          `Onboarding: ${response.onboardingStatus.onboardingStatus}, tenant status: ${response.onboardingStatus.tenantStatus}, initial admin linked: ${String(response.onboardingStatus.initialAdminAssigned)}`
        );
      } catch (onboardingError) {
        setError(onboardingError instanceof Error ? onboardingError.message : 'Unable to load onboarding status');
      }
    });
  };

  const activeTenants = tenants.filter((tenant) => tenant.status === 'active').length;
  const inviteFailures = tenants.filter(
    (tenant) => tenant.invite?.deliveryStatus === 'failed'
  ).length;
  const needsSetup = tenants.filter(
    (tenant) =>
      tenant.onboardingStatus === 'awaiting_tenant_login' ||
      tenant.onboardingStatus === 'awaiting_required_setup'
  ).length;

  const filterOptions = useMemo(() => {
    const onboardingStatuses = Array.from(
      new Set(tenants.map((tenant) => tenant.onboardingStatus))
    ).sort((left, right) => left.localeCompare(right));
    const deliveryStatuses = Array.from(
      new Set(tenants.map((tenant) => tenant.invite?.deliveryStatus ?? 'pending'))
    );

    return {
      onboardingStatuses,
      deliveryStatuses
    };
  }, [tenants]);

  const visibleTenants = useMemo(() => {
    const searchTerm = appliedFilters.search.trim().toLowerCase();

    return tenants.filter((tenant) => {
      const matchesSearch =
        !searchTerm ||
        tenant.name.toLowerCase().includes(searchTerm) ||
        tenant.slug.toLowerCase().includes(searchTerm) ||
        tenant.subdomain.toLowerCase().includes(searchTerm) ||
        (tenant.invite?.initialAdminEmail ?? '').toLowerCase().includes(searchTerm);

      const matchesStatus =
        !appliedFilters.status || tenant.status === appliedFilters.status;

      const matchesOnboarding =
        !appliedFilters.onboardingStatus ||
        tenant.onboardingStatus === appliedFilters.onboardingStatus;

      const deliveryStatus = tenant.invite?.deliveryStatus ?? 'pending';
      const matchesDelivery =
        !appliedFilters.deliveryStatus || deliveryStatus === appliedFilters.deliveryStatus;

      return matchesSearch && matchesStatus && matchesOnboarding && matchesDelivery;
    });
  }, [appliedFilters, tenants]);

  const showCreate = view === 'overview' || view === 'create';
  const showList = view === 'overview' || view === 'list';
  const showOnboarding = view === 'overview' || view === 'onboarding';
  const drawerVisible = drawerOpen || view === 'create';

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total tenants"
          value={tenants.length}
          hint="Every provisioned tenant record currently visible to the platform workspace."
        />
        <StatCard
          label="Active workspaces"
          value={activeTenants}
          hint="Tenants already promoted into active access."
          tone="success"
        />
        <StatCard
          label="Awaiting setup"
          value={needsSetup}
          hint="Tenants that still need tenant-admin login or required setup completion."
          tone="warning"
        />
        <StatCard
          label="Invite issues"
          value={inviteFailures}
          hint="Provisioning did not stop, but these invites need attention."
          tone={inviteFailures > 0 ? 'warning' : 'neutral'}
        />
      </section>

      {view === 'overview' ? (
        <SplitPanel
          main={
            <div className="space-y-6">
              <SectionCard
                label="Tenant pulse"
                title="Current onboarding queue"
                description="The list view is now denser and more readable, with lifecycle state and invite context shown together so platform teams can scan faster."
              >
                <div className="table-shell">
                  {tenants.length === 0 ? (
                    <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                      No tenants yet. Start with a new workspace from the create panel.
                    </div>
                  ) : (
                    tenants.map((tenant) => (
                      <div key={tenant.id} className="table-row">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-semibold text-slate-900">
                              {tenant.name}
                            </h3>
                            <span
                              className={
                                tenant.status === 'active'
                                  ? 'status-pill-success'
                                  : tenant.status === 'suspended'
                                    ? 'status-pill-danger'
                                    : 'status-pill-neutral'
                              }
                            >
                              {tenant.status}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            slug: <code>{tenant.slug}</code> | host:{' '}
                            <code>{tenant.subdomain}.localhost:3000</code>
                          </p>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            onboarding: <strong>{tenant.onboardingStatus}</strong>
                          </p>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            initial admin:{' '}
                            <strong>{tenant.invite?.initialAdminName ?? 'Pending'}</strong>{' '}
                            ({tenant.invite?.initialAdminEmail ?? 'No email'})
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => updateTenantStatus(tenant.id, 'draft')}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            Draft
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTenantStatus(tenant.id, 'active')}
                            className="btn-primary !rounded-full !px-4 !py-2"
                          >
                            Activate
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTenantStatus(tenant.id, 'suspended')}
                            className="btn-accent !rounded-full !px-4 !py-2"
                          >
                            Suspend
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </SectionCard>
            </div>
          }
          aside={
            <>
              <InfoCard label="Delivery watch">
                <div className="space-y-3">
                  {tenants.slice(0, 4).map((tenant) => (
                    <div key={tenant.id} className="surface-muted p-4">
                      <p className="font-semibold text-slate-900">{tenant.name}</p>
                      <p className="mt-2 text-sm">
                        invite delivery:{' '}
                        <strong>{tenant.invite?.deliveryStatus ?? 'pending'}</strong>
                      </p>
                      {tenant.invite?.lastDeliveryError ? (
                        <p className="mt-2 text-sm text-[color:var(--danger)]">
                          {tenant.invite.lastDeliveryError}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </InfoCard>
              <InfoCard label="What comes next">
                <ul className="space-y-3 pl-4">
                  <li>Keep tenant provisioning lean and let tenant admins finish setup inside their host.</li>
                  <li>Track invite delivery separately from tenant lifecycle so operational fixes stay clear.</li>
                  <li>Use the onboarding status view to monitor incomplete workspace activation.</li>
                </ul>
              </InfoCard>
            </>
          }
        />
      ) : null}

      {showOnboarding ? (
        <SectionCard
          label="Onboarding status"
          title="Read the current onboarding state for a tenant"
          description="Use this view when you want one focused operational check without opening the full queue."
        >
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Tenant
              <select
                value={selectedTenantId}
                onChange={(event) => setSelectedTenantId(event.target.value)}
                className="control-input"
              >
                <option value="">Select a tenant</option>
                {tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={loadOnboardingStatus}
              disabled={pending}
              className="btn-secondary"
            >
              Read onboarding status
            </button>
          </div>
        </SectionCard>
      ) : null}

      {showList && view !== 'overview' ? (
        <SectionCard
          label="Tenant master"
          title="Tenant master"
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={loadTenants} className="btn-secondary">
                Refresh
              </button>
              <button
                type="button"
                onClick={openCreateDrawer}
                className="btn-primary"
              >
                Add New
              </button>
              <button
                type="button"
                onClick={() => setStatusMessage('Use filters to narrow the tenant portfolio and open tenant creation for new workspaces.')}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[color:var(--border-strong)] bg-white text-lg font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
                aria-label="Show tenant list help"
              >
                i
              </button>
            </div>
          }
        >
          <div className="filter-bar">
            <input
              value={filters.search}
              onChange={(event) =>
                setFilters((current) => ({ ...current, search: event.target.value }))
              }
              className="control-input"
              placeholder="Search tenant"
            />
            <select
              value={filters.status}
              onChange={(event) =>
                setFilters((current) => ({ ...current, status: event.target.value }))
              }
              className="control-input"
            >
              <option value="">All Status</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <select
              value={filters.onboardingStatus}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  onboardingStatus: event.target.value
                }))
              }
              className="control-input"
            >
              <option value="">All Onboarding</option>
              {filterOptions.onboardingStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <select
              value={filters.deliveryStatus}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  deliveryStatus: event.target.value
                }))
              }
              className="control-input"
            >
              <option value="">All Delivery</option>
              {filterOptions.deliveryStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setAppliedFilters(filters)}
              className="btn-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                const cleared = {
                  search: '',
                  status: '',
                  onboardingStatus: '',
                  deliveryStatus: ''
                };
                setFilters(cleared);
                setAppliedFilters(cleared);
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          </div>

          <div className="table-shell mt-6">
            <div className="table-grid-header lg:grid-cols-[1.35fr_1fr_1fr_1fr_0.8fr_1.1fr]">
              <span>Tenant Name</span>
              <span>Host</span>
              <span>Initial Admin</span>
              <span>Onboarding</span>
              <span>Status</span>
              <span>Actions</span>
            </div>

            {visibleTenants.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No tenants match the current filters.
              </div>
            ) : (
              visibleTenants.map((tenant) => (
                <div
                  key={tenant.id}
                  className="table-grid-row lg:grid-cols-[1.35fr_1fr_1fr_1fr_0.8fr_1.1fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{tenant.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">{tenant.slug}</p>
                  </div>
                  <p className="text-sm text-slate-700">{tenant.subdomain}.localhost:3000</p>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700">
                      {tenant.invite?.initialAdminName ?? 'Pending'}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {tenant.invite?.initialAdminEmail ?? 'No email'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-700">
                      {formatLabel(tenant.onboardingStatus)}
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Invite: {formatLabel(tenant.invite?.deliveryStatus ?? 'pending')}
                    </p>
                  </div>
                  <div>
                    <span
                      className={
                        tenant.status === 'active'
                          ? 'status-pill-success'
                          : tenant.status === 'suspended'
                            ? 'status-pill-danger'
                            : 'status-pill-neutral'
                      }
                    >
                      {tenant.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 lg:justify-start">
                    <button
                      type="button"
                      onClick={() => openEditDrawer(tenant.id)}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {tenant.status !== 'draft' ? (
                      <button
                        type="button"
                        onClick={() => updateTenantStatus(tenant.id, 'draft')}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Draft
                      </button>
                    ) : null}
                    {tenant.status !== 'active' ? (
                      <button
                        type="button"
                        onClick={() => updateTenantStatus(tenant.id, 'active')}
                        className="btn-primary !rounded-full !px-4 !py-2"
                      >
                        Activate
                      </button>
                    ) : null}
                    {tenant.status !== 'suspended' ? (
                      <button
                        type="button"
                        onClick={() => updateTenantStatus(tenant.id, 'suspended')}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        Suspend
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </SectionCard>
      ) : null}

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      {(drawerVisible || showCreate) && view !== 'overview' ? (
        <>
          {drawerVisible ? (
            <button
              type="button"
              className="app-drawer-backdrop"
              aria-label="Close tenant drawer"
              onClick={resetDrawer}
            />
          ) : null}
          <aside
            className={`app-drawer-panel ${drawerVisible ? 'translate-x-0' : 'translate-x-full'}`}
            aria-hidden={!drawerVisible}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--accent-strong)]">
                  Tenant provisioning
                </p>
                <h2 className="mt-3 text-2xl font-semibold text-slate-900">
                  {editingTenantId ? 'Edit tenant' : 'Create tenant'}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Manage workspace identity and the initial admin details without leaving the tenant list.
                </p>
              </div>
              <button
                type="button"
                onClick={resetDrawer}
                className="btn-secondary !rounded-full !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 grid gap-4">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Tenant name
                <input
                  value={createState.name}
                  onChange={(event) =>
                    setCreateState((current) => ({ ...current, name: event.target.value }))
                  }
                  className="control-input"
                  placeholder="Tenant name"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Slug
                <input
                  value={createState.slug}
                  onChange={(event) =>
                    setCreateState((current) => ({ ...current, slug: event.target.value }))
                  }
                  className="control-input"
                  placeholder="acme-hr"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Subdomain
                <input
                  value={createState.subdomain}
                  onChange={(event) =>
                    setCreateState((current) => ({
                      ...current,
                      subdomain: event.target.value
                    }))
                  }
                  className="control-input"
                  placeholder="acme"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Initial admin name
                <input
                  value={createState.initialAdminName}
                  onChange={(event) =>
                    setCreateState((current) => ({
                      ...current,
                      initialAdminName: event.target.value
                    }))
                  }
                  className="control-input"
                  placeholder="Faisal Shaikh"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Initial admin email
                <input
                  value={createState.initialAdminEmail}
                  onChange={(event) =>
                    setCreateState((current) => ({
                      ...current,
                      initialAdminEmail: event.target.value
                    }))
                  }
                  className="control-input"
                  placeholder="owner@company.com"
                />
              </label>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={saveTenant}
                disabled={pending}
                className="btn-primary"
              >
                {pending ? 'Working...' : editingTenantId ? 'Save tenant' : 'Create tenant'}
              </button>
              <button
                type="button"
                onClick={resetDrawer}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
