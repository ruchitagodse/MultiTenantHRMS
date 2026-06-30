'use client';

import type { ComponentProps } from 'react';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { PerformanceTemplatesWorkspace } from '@/components/tenant/performance-templates-workspace';
import { ManagerTeamDashboard } from '@/components/ess/manager-team-dashboard';
import type { ManagerTeamPerformanceDashboardPayload } from '@/modules/performance-settings';

type EssManagerPerformanceShellProps = {
  teamDashboard: ManagerTeamPerformanceDashboardPayload;
  templateProps: ComponentProps<typeof PerformanceTemplatesWorkspace>;
};

export function EssManagerPerformanceShell({
  teamDashboard,
  templateProps
}: EssManagerPerformanceShellProps) {
  const [activeTab, setActiveTab] = useState<'team' | 'templates'>('team');

  return (
    <div className="space-y-6">
      <PageHeader
        label="Reporting Manager"
        title="Team performance"
        subtitle="Review your team's progress and scores, then manage your performance review templates."
      />

      <section className="surface-card p-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('team');
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              activeTab === 'team'
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
            }`}
          >
            Team dashboard
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('templates');
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              activeTab === 'templates'
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
            }`}
          >
            Templates
          </button>
        </div>
      </section>

      {activeTab === 'team' ? (
        <ManagerTeamDashboard initialPayload={teamDashboard} />
      ) : (
        <PerformanceTemplatesWorkspace {...templateProps} />
      )}
    </div>
  );
}
