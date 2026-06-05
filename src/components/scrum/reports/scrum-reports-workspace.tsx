'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { PageHeader, SectionCard } from '@/components/ui/workspace-primitives';
import { useScrumWorkspace } from '../workspace/use-scrum-workspace';
import type { ScrumReportSectionId } from './report-types';
import { scrumReportSections } from './report-helpers';
import { ReportNav } from './report-nav';
import { ExecutiveReport } from './executive-report';
import { SprintHealthReport } from './sprint-health-report';
import { BurndownReportView } from './burndown-report';
import { VelocityReportView } from './velocity-report';
import { PredictabilityReport } from './predictability-report';
import { CapacityReport } from './capacity-report';
import { WorkloadReport } from './workload-report';
import { BlockersReport } from './blockers-report';
import { ForecastReport } from './forecast-report';

type ScrumReportsWorkspaceProps = {
  projectId: string;
};

export function ScrumReportsWorkspace({ projectId }: ScrumReportsWorkspaceProps) {
  const {
    activeProjectId,
    burndownReport,
    error,
    loadWorkspace,
    showProjectWorkspaceLoading,
    velocityReport,
    workspace
  } = useScrumWorkspace({ initialProjectId: projectId, mode: 'reports' });
  const [activeSection, setActiveSection] = useState<ScrumReportSectionId>('executive');

  const activeSectionMeta = useMemo(
    () => scrumReportSections.find((section) => section.id === activeSection) ?? scrumReportSections[0],
    [activeSection]
  );

  const content = (() => {
    if (!workspace) {
      return null;
    }

    const sharedProps = {
      projectId,
      workspace,
      velocityReport,
      burndownReport
    };

    switch (activeSection) {
      case 'executive':
        return <ExecutiveReport {...sharedProps} />;
      case 'sprint_health':
        return <SprintHealthReport {...sharedProps} />;
      case 'burndown':
        return <BurndownReportView {...sharedProps} />;
      case 'velocity':
        return <VelocityReportView />;
      case 'predictability':
        return <PredictabilityReport />;
      case 'capacity':
        return <CapacityReport />;
      case 'workload':
        return <WorkloadReport />;
      case 'blockers':
        return <BlockersReport />;
      case 'forecast':
        return <ForecastReport />;
      default:
        return <ExecutiveReport {...sharedProps} />;
    }
  })();

  if (showProjectWorkspaceLoading) {
    return (
      <SectionCard title="Loading reports workspace" description="Fetching report data and project context.">
        <p className="text-sm text-[color:var(--text-muted)]">Please wait while the reports workspace loads.</p>
      </SectionCard>
    );
  }

  if (!workspace) {
    return (
      <SectionCard title="Reports not loaded" description="We could not bootstrap this reports workspace yet.">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-[color:var(--text-muted)]">
            Refresh the reports workspace to retry loading this project.
          </p>
          {activeProjectId ? (
            <button className="btn-secondary" type="button" onClick={() => { loadWorkspace(activeProjectId); }}>
              Retry load
            </button>
          ) : null}
        </div>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        label={workspace.project.projectKey}
        title={`${workspace.project.name} reports`}
        subtitle={activeSectionMeta.description}
        actions={
          <Link className="btn-secondary" href={`/ess/projects/${projectId}`}>
            Back to workspace
          </Link>
        }
      />

      {error ? <div className="status-pill-warning">{error}</div> : null}

      <div className="grid gap-6 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <ReportNav
            activeSection={activeSection}
            onSelect={setActiveSection}
            sections={scrumReportSections}
          />
        </aside>

        <div className="space-y-6">
          {content}
        </div>
      </div>
    </div>
  );
}
