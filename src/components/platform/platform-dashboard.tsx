'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  SectionCard,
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

type TenantFormErrors = Partial<Record<keyof CreateTenantState, string>>;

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

type TenantMutationResponse = {
  tenant: TenantSummary;
};

type PlatformDashboardProps = {
  view?: 'overview' | 'list' | 'create' | 'onboarding';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (payload: unknown, fallback: string) => {
  if (!isRecord(payload)) {
    return fallback;
  }

  const error = payload.error;
  if (isRecord(error) && typeof error.message === 'string' && error.message.trim()) {
    return error.message;
  }

  if (typeof payload.message === 'string' && payload.message.trim()) {
    return payload.message;
  }

  return fallback;
};

const fetchJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data, 'Request failed'));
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
  const [drawerContentLoading, setDrawerContentLoading] = useState(false);
  const [editingTenantId, setEditingTenantId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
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
  const [formErrors, setFormErrors] = useState<TenantFormErrors>({});
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const slugInputRef = useRef<HTMLInputElement | null>(null);
  const subdomainInputRef = useRef<HTMLInputElement | null>(null);
  const initialAdminNameInputRef = useRef<HTMLInputElement | null>(null);
  const initialAdminEmailInputRef = useRef<HTMLInputElement | null>(null);

  const isLoadingAction = (action: string) => loadingAction === action;
  const hasLoadingAction = loadingAction !== null;

  const fetchTenants = useCallback(async () => {
    const response = await fetchJson<{ tenants: TenantSummary[] }>('/api/platform/tenants');
    setTenants(response.tenants);
  }, []);

  const loadTenants = useCallback((actionKey?: string) => {
    startTransition(async () => {
      if (actionKey) {
        setLoadingAction(actionKey);
      }

      try {
        await fetchTenants();
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load tenants');
      } finally {
        if (actionKey) {
          setLoadingAction(null);
        }
      }
    });
  }, [fetchTenants, startTransition]);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  const resetDrawer = () => {
    setCreateState(emptyTenantState);
    setFormErrors({});
    setEditingTenantId(null);
    setDrawerContentLoading(false);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setError(null);
    setStatusMessage(null);
    setDrawerContentLoading(false);
    setCreateState(emptyTenantState);
    setFormErrors({});
    setEditingTenantId(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (tenantId: string) => {
    setError(null);
    setStatusMessage(null);
    setDrawerOpen(true);
    setDrawerContentLoading(true);
    setEditingTenantId(tenantId);
    setFormErrors({});
    startTransition(async () => {
      try {
        setLoadingAction(`edit:${tenantId}`);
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
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load tenant details');
      } finally {
        setDrawerContentLoading(false);
        setLoadingAction(null);
      }
    });
  };

  const saveTenant = () => {
    setError(null);
    setStatusMessage(null);
    const nextErrors: TenantFormErrors = {};

    if (createState.name.trim().length < 2) {
      nextErrors.name = 'Tenant name is required.';
    }
    if (createState.slug.trim().length < 2) {
      nextErrors.slug = 'Slug is required.';
    }
    if (createState.subdomain.trim().length < 2) {
      nextErrors.subdomain = 'Subdomain is required.';
    }
    if (createState.initialAdminName.trim().length < 2) {
      nextErrors.initialAdminName = 'Initial admin name is required.';
    }
    if (!createState.initialAdminEmail.trim()) {
      nextErrors.initialAdminEmail = 'Initial admin email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createState.initialAdminEmail.trim())) {
      nextErrors.initialAdminEmail = 'Enter a valid email address.';
    }

    setFormErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.name) {
        nameInputRef.current?.focus();
      } else if (nextErrors.slug) {
        slugInputRef.current?.focus();
      } else if (nextErrors.subdomain) {
        subdomainInputRef.current?.focus();
      } else if (nextErrors.initialAdminName) {
        initialAdminNameInputRef.current?.focus();
      } else if (nextErrors.initialAdminEmail) {
        initialAdminEmailInputRef.current?.focus();
      }
      return;
    }

    startTransition(async () => {
      setLoadingAction('save-tenant');
      try {
        if (editingTenantId) {
          const response = await fetchJson<TenantMutationResponse>(`/api/platform/tenants/${editingTenantId}`, {
            method: 'PATCH',
            body: JSON.stringify(createState)
          });
          setStatusMessage(
            response.tenant.invite?.deliveryStatus === 'failed'
              ? `Tenant updated, but invite email failed: ${response.tenant.invite.lastDeliveryError ?? 'unknown error'}`
              : 'Tenant updated and onboarding invite processed.'
          );
        } else {
          const response = await fetchJson<TenantMutationResponse>('/api/platform/tenants', {
            method: 'POST',
            body: JSON.stringify(createState)
          });
          setStatusMessage(
            response.tenant.invite?.deliveryStatus === 'failed'
              ? `Tenant created, but invite email failed: ${response.tenant.invite.lastDeliveryError ?? 'unknown error'}`
              : 'Tenant created and onboarding invite sent.'
          );
        }
        setFormErrors({});
        resetDrawer();
        await fetchTenants();
      } catch (saveError) {
        setError(
          saveError instanceof Error
            ? saveError.message
            : editingTenantId
              ? 'Unable to update tenant'
              : 'Unable to create tenant'
        );
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const updateTenantStatus = (tenantId: string, status: TenantSummary['status']) => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      setLoadingAction(`status:${tenantId}:${status}`);
      try {
        await fetchJson(`/api/platform/tenants/${tenantId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status })
        });
        setStatusMessage(`Tenant moved to ${status}.`);
        await fetchTenants();
      } catch (statusError) {
        setError(statusError instanceof Error ? statusError.message : 'Unable to update tenant status');
      } finally {
        setLoadingAction(null);
      }
    });
  };

  const resendInvite = (tenantId: string) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      setLoadingAction(`resend:${tenantId}`);
      try {
        await fetchJson(`/api/platform/tenants/${tenantId}/resend-invite`, {
          method: 'POST'
        });
        setStatusMessage('Onboarding invite email resent.');
        await fetchTenants();
      } catch (resendError) {
        setError(resendError instanceof Error ? resendError.message : 'Unable to resend invite');
      } finally {
        setLoadingAction(null);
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
      setLoadingAction('onboarding-status');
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
      } finally {
        setLoadingAction(null);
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

  const showList = view === 'overview' || view === 'list';
  const showOnboarding = view === 'overview' || view === 'onboarding';
  const drawerVisible = drawerOpen || view === 'create';

  return (
    <div className="space-y-6">
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total tenants"
          value={tenants.length}
          hint="All tenant workspaces in the platform."
        />
        <StatCard
          label="Active workspaces"
          value={activeTenants}
          hint="Tenant workspaces currently active."
          tone="success"
        />
        <StatCard
          label="Awaiting setup"
          value={needsSetup}
          hint="Tenants that still need onboarding to be completed."
          tone="warning"
        />
        <StatCard
          label="Invite issues"
          value={inviteFailures}
          hint="Initial admin invites that need attention."
          tone={inviteFailures > 0 ? 'warning' : 'neutral'}
        />
      </section>

      {view === 'overview' ? (
        <SectionCard
          title="Tenants"
          description="Manage tenant workspaces, onboarding status, and initial admin access."
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => { loadTenants('refresh'); }}
                disabled={hasLoadingAction}
                className="btn-secondary"
              >
                {isLoadingAction('refresh') ? 'Refreshing...' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={openCreateDrawer}
                disabled={hasLoadingAction}
                className="btn-primary"
              >
                Add tenant
              </button>
            </div>
          }
        >
          <div className="table-shell">
            {tenants.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No tenants yet. Add your first tenant to get started.
              </div>
            ) : (
              <>
                <div className="table-grid-header lg:grid-cols-[1.2fr_0.9fr_1fr_0.95fr_0.8fr_1.1fr]">
                  <span>Tenant</span>
                  <span>Host</span>
                  <span>Initial admin</span>
                  <span>Invite</span>
                  <span>Status</span>
                  <span>Actions</span>
                </div>
                {tenants.map((tenant) => (
                  <div
                    key={tenant.id}
                    className="table-grid-row items-start lg:grid-cols-[1.2fr_0.9fr_1fr_0.95fr_0.8fr_1.1fr]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {tenant.name}
                        </h3>
                        <span className="rounded-full bg-[color:var(--surface-muted)] px-3 py-1 text-xs font-medium text-slate-700">
                          {formatLabel(tenant.onboardingStatus)}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {tenant.slug}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm text-slate-700">
                        {tenant.subdomain}.localhost:3000
                      </p>
                    </div>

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
                        {formatLabel(tenant.invite?.deliveryStatus ?? 'pending')}
                      </p>
                      {tenant.invite?.lastDeliveryError ? (
                        <p className="mt-1 text-sm text-[color:var(--danger)]">
                          {tenant.invite.lastDeliveryError}
                        </p>
                      ) : null}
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
                        onClick={() => { openEditDrawer(tenant.id); }}
                        disabled={hasLoadingAction}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        {isLoadingAction(`edit:${tenant.id}`) ? 'Loading...' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { resendInvite(tenant.id); }}
                        disabled={hasLoadingAction}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        {isLoadingAction(`resend:${tenant.id}`) ? 'Resending...' : 'Resend invite'}
                      </button>
                      {tenant.status !== 'draft' ? (
                        <button
                          type="button"
                          onClick={() => { updateTenantStatus(tenant.id, 'draft'); }}
                          disabled={hasLoadingAction}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          {isLoadingAction(`status:${tenant.id}:draft`) ? 'Updating...' : 'Draft'}
                        </button>
                      ) : null}
                      {tenant.status !== 'active' ? (
                        <button
                          type="button"
                          onClick={() => { updateTenantStatus(tenant.id, 'active'); }}
                          disabled={hasLoadingAction}
                          className="btn-primary !rounded-full !px-4 !py-2"
                        >
                          {isLoadingAction(`status:${tenant.id}:active`) ? 'Activating...' : 'Activate'}
                        </button>
                      ) : null}
                      {tenant.status !== 'suspended' ? (
                        <button
                          type="button"
                          onClick={() => { updateTenantStatus(tenant.id, 'suspended'); }}
                          disabled={hasLoadingAction}
                          className="btn-accent !rounded-full !px-4 !py-2"
                        >
                          {isLoadingAction(`status:${tenant.id}:suspended`) ? 'Suspending...' : 'Suspend'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </SectionCard>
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
                onChange={(event) => { setSelectedTenantId(event.target.value); }}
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
              disabled={hasLoadingAction}
              className="btn-secondary"
            >
              {isLoadingAction('onboarding-status') ? 'Reading...' : 'Read onboarding status'}
            </button>
          </div>
        </SectionCard>
      ) : null}

      {showList && view !== 'overview' ? (
        <SectionCard
          title="Tenants"
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => { loadTenants('refresh'); }}
                disabled={hasLoadingAction}
                className="btn-secondary"
              >
                {isLoadingAction('refresh') ? 'Refreshing...' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={openCreateDrawer}
                disabled={hasLoadingAction}
                className="btn-primary"
              >
                Add tenant
              </button>
            </div>
          }
        >
          <div className="filter-bar">
            <input
              value={filters.search}
              onChange={(event) =>
                { setFilters((current) => ({ ...current, search: event.target.value })); }
              }
              className="control-input"
              placeholder="Search tenants"
            />
            <select
              value={filters.status}
              onChange={(event) =>
                { setFilters((current) => ({ ...current, status: event.target.value })); }
              }
              className="control-input"
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <select
              value={filters.onboardingStatus}
              onChange={(event) =>
                { setFilters((current) => ({
                  ...current,
                  onboardingStatus: event.target.value
                })); }
              }
              className="control-input"
            >
              <option value="">All onboarding statuses</option>
              {filterOptions.onboardingStatuses.map((status) => (
                <option key={status} value={status}>
                  {formatLabel(status)}
                </option>
              ))}
            </select>
            <select
              value={filters.deliveryStatus}
              onChange={(event) =>
                { setFilters((current) => ({
                  ...current,
                  deliveryStatus: event.target.value
                })); }
              }
              className="control-input"
            >
              <option value="">All invite statuses</option>
              {filterOptions.deliveryStatuses.map((status) => (
                <option key={status} value={status}>
                  {formatLabel(status)}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => { setAppliedFilters(filters); }}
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
              <span>Tenant</span>
              <span>Host</span>
              <span>Initial admin</span>
              <span>Onboarding</span>
              <span>Status</span>
              <span>Actions</span>
            </div>

            {visibleTenants.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No tenants match your current filters.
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
                      onClick={() => { openEditDrawer(tenant.id); }}
                      disabled={hasLoadingAction}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      {isLoadingAction(`edit:${tenant.id}`) ? 'Loading...' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { resendInvite(tenant.id); }}
                      disabled={hasLoadingAction}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      {isLoadingAction(`resend:${tenant.id}`) ? 'Resending...' : 'Resend invite'}
                    </button>
                    {tenant.status !== 'draft' ? (
                      <button
                        type="button"
                        onClick={() => { updateTenantStatus(tenant.id, 'draft'); }}
                        disabled={hasLoadingAction}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        {isLoadingAction(`status:${tenant.id}:draft`) ? 'Updating...' : 'Draft'}
                      </button>
                    ) : null}
                    {tenant.status !== 'active' ? (
                      <button
                        type="button"
                        onClick={() => { updateTenantStatus(tenant.id, 'active'); }}
                        disabled={hasLoadingAction}
                        className="btn-primary !rounded-full !px-4 !py-2"
                      >
                        {isLoadingAction(`status:${tenant.id}:active`) ? 'Activating...' : 'Activate'}
                      </button>
                    ) : null}
                    {tenant.status !== 'suspended' ? (
                      <button
                        type="button"
                        onClick={() => { updateTenantStatus(tenant.id, 'suspended'); }}
                        disabled={hasLoadingAction}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        {isLoadingAction(`status:${tenant.id}:suspended`) ? 'Suspending...' : 'Suspend'}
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

      {drawerVisible ? (
        <>
          {drawerVisible ? (
            <button
              type="button"
              className="app-drawer-backdrop"
              aria-label="Close tenant drawer"
              onClick={resetDrawer}
              disabled={isLoadingAction('save-tenant')}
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
                  {editingTenantId ? 'Edit tenant' : 'Add tenant'}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  Manage the workspace name, host, and initial admin details.
                </p>
              </div>
              <button
                type="button"
                onClick={resetDrawer}
                disabled={isLoadingAction('save-tenant')}
                className="btn-secondary !rounded-full !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 grid gap-4">
              {drawerContentLoading ? (
                <div className="surface-muted rounded-[var(--radius-xl)] p-4 text-sm text-[color:var(--text-muted)]">
                  Loading tenant details...
                </div>
              ) : null}
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  Tenant name <span className="text-[color:var(--danger)]">*</span>
                </span>
                <input
                  ref={nameInputRef}
                  required
                  value={createState.name}
                  disabled={drawerContentLoading}
                  onChange={(event) => {
                    setCreateState((current) => ({ ...current, name: event.target.value }));
                    setFormErrors((current) => ({ ...current, name: undefined }));
                  }}
                  className="control-input"
                  placeholder="Tenant name"
                />
                {formErrors.name ? (
                  <span className="text-xs text-[color:var(--danger)]">{formErrors.name}</span>
                ) : null}
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  Slug <span className="text-[color:var(--danger)]">*</span>
                </span>
                <input
                  ref={slugInputRef}
                  required
                  value={createState.slug}
                  disabled={drawerContentLoading}
                  onChange={(event) => {
                    setCreateState((current) => ({ ...current, slug: event.target.value }));
                    setFormErrors((current) => ({ ...current, slug: undefined }));
                  }}
                  className="control-input"
                  placeholder="acme-hr"
                />
                {formErrors.slug ? (
                  <span className="text-xs text-[color:var(--danger)]">{formErrors.slug}</span>
                ) : null}
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  Subdomain <span className="text-[color:var(--danger)]">*</span>
                </span>
                <input
                  ref={subdomainInputRef}
                  required
                  value={createState.subdomain}
                  disabled={drawerContentLoading}
                  onChange={(event) => {
                    setCreateState((current) => ({
                      ...current,
                      subdomain: event.target.value
                    }));
                    setFormErrors((current) => ({ ...current, subdomain: undefined }));
                  }}
                  className="control-input"
                  placeholder="acme"
                />
                {formErrors.subdomain ? (
                  <span className="text-xs text-[color:var(--danger)]">{formErrors.subdomain}</span>
                ) : null}
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  Initial admin name <span className="text-[color:var(--danger)]">*</span>
                </span>
                <input
                  ref={initialAdminNameInputRef}
                  required
                  value={createState.initialAdminName}
                  disabled={drawerContentLoading}
                  onChange={(event) => {
                    setCreateState((current) => ({
                      ...current,
                      initialAdminName: event.target.value
                    }));
                    setFormErrors((current) => ({ ...current, initialAdminName: undefined }));
                  }}
                  className="control-input"
                  placeholder="Faisal Shaikh"
                />
                {formErrors.initialAdminName ? (
                  <span className="text-xs text-[color:var(--danger)]">{formErrors.initialAdminName}</span>
                ) : null}
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  Initial admin email <span className="text-[color:var(--danger)]">*</span>
                </span>
                <input
                  ref={initialAdminEmailInputRef}
                  required
                  type="email"
                  value={createState.initialAdminEmail}
                  disabled={drawerContentLoading}
                  onChange={(event) => {
                    setCreateState((current) => ({
                      ...current,
                      initialAdminEmail: event.target.value
                    }));
                    setFormErrors((current) => ({ ...current, initialAdminEmail: undefined }));
                  }}
                  className="control-input"
                  placeholder="owner@company.com"
                />
                {formErrors.initialAdminEmail ? (
                  <span className="text-xs text-[color:var(--danger)]">{formErrors.initialAdminEmail}</span>
                ) : null}
              </label>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={saveTenant}
                disabled={hasLoadingAction || drawerContentLoading}
                className="btn-primary"
              >
                {isLoadingAction('save-tenant')
                  ? editingTenantId
                    ? 'Saving tenant...'
                    : 'Creating tenant...'
                  : editingTenantId
                    ? 'Save tenant'
                    : 'Create tenant'}
              </button>
              <button
                type="button"
                onClick={resetDrawer}
                disabled={isLoadingAction('save-tenant')}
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
