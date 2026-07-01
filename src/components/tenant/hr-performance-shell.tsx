'use client';

import type { ComponentProps } from 'react';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/workspace-primitives';
import { HrEmployeePerformanceWorkspace } from '@/components/tenant/hr-employee-performance-workspace';
import { PerformanceTemplatesWorkspace } from '@/components/tenant/performance-templates-workspace';
import { HrPerformanceDashboard } from '@/components/tenant/hr-performance-dashboard';
import type {
  HrEmployeePerformanceListPayload,
  HrPerformanceDashboardPayload
} from '@/modules/performance-settings';

type HrPerformanceShellProps = {
  hrDashboard: HrPerformanceDashboardPayload;
  employeeListPayload: HrEmployeePerformanceListPayload;
  templateProps: ComponentProps<typeof PerformanceTemplatesWorkspace>;
};

export function HrPerformanceShell({
  hrDashboard,
  employeeListPayload,
  templateProps
}: HrPerformanceShellProps) {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'templates' | 'employees'>(
    'dashboard'
  );

  return (
    <div className="space-y-6">
      <PageHeader
        label="Work"
        title="Performance"
        subtitle="Review tenant-wide performance progress and scores, then manage HR-owned performance review templates."
      />

      <section className="surface-card p-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('dashboard');
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              activeTab === 'dashboard'
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
            }`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('employees');
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
              activeTab === 'employees'
                ? 'bg-[color:var(--brand)] text-white shadow-sm'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--surface-muted)]'
            }`}
          >
            Employees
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

      {activeTab === 'dashboard' ? (
        <HrPerformanceDashboard initialPayload={hrDashboard} />
      ) : activeTab === 'employees' ? (
        <HrEmployeePerformanceWorkspace initialPayload={employeeListPayload} />
      ) : (
        <PerformanceTemplatesWorkspace {...templateProps} />
      )}
    </div>
  );
}
