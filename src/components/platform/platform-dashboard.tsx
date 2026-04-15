'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  InfoCard,
  PageHeader,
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

export function PlatformDashboard({
  view = 'overview'
}: PlatformDashboardProps) {
  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [createState, setCreateState] = useState<CreateTenantState>({
    name: '',
    slug: '',
    subdomain: '',
    initialAdminName: '',
    initialAdminEmail: ''
  });
  const [error, setError] = useState<string | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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

  const createTenant = () => {
    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await fetchJson('/api/platform/tenants', {
          method: 'POST',
          body: JSON.stringify(createState)
        });
        setCreateState({
          name: '',
          slug: '',
          subdomain: '',
          initialAdminName: '',
          initialAdminEmail: ''
        });
        setStatusMessage('Tenant created and onboarding invite processed.');
        loadTenants();
      } catch (createError) {
        setError(createError instanceof Error ? createError.message : 'Unable to create tenant');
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

  const showCreate = view === 'overview' || view === 'create';
  const showList = view === 'overview' || view === 'list';
  const showOnboarding = view === 'overview' || view === 'onboarding';

  return (
    <div className="space-y-6">
      <PageHeader
        label="Platform dashboard"
        title="Monitor tenant rollout and control the onboarding pipeline"
        subtitle="This dashboard uses the overview pattern: fast metrics on top, denser tenant operations below, and explicit lifecycle actions for provisioning and governance."
        actions={
          <button type="button" onClick={loadTenants} className="btn-secondary">
            Refresh data
          </button>
        }
      />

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

      {showCreate ? (
        <SectionCard
          label="Tenant provisioning"
          title="Create a tenant and trigger the first onboarding invite"
          description="This form stays white and neutral so brand color can be applied later on the tenant side as an accent, not a full surface tint."
        >
          <div className="grid gap-4 lg:grid-cols-2">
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
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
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
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={createTenant}
              disabled={pending}
              className="btn-primary"
            >
              {pending ? 'Working...' : 'Create tenant'}
            </button>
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
          label="Tenant portfolio"
          title="Current onboarding queue"
          description="The list page is the management pattern: clean white panels, denser content, and inline actions."
          actions={
            <button type="button" onClick={loadTenants} className="btn-secondary">
              Refresh
            </button>
          }
        >
          <div className="table-shell">
            {tenants.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No tenants yet.
              </div>
            ) : (
              tenants.map((tenant) => (
                <div key={tenant.id} className="table-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-slate-900">{tenant.name}</h3>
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
                      invite delivery: <strong>{tenant.invite?.deliveryStatus ?? 'pending'}</strong>
                      {tenant.invite?.lastDeliveryError
                        ? ` | issue: ${tenant.invite.lastDeliveryError}`
                        : ''}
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
      ) : null}

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}
    </div>
  );
}
