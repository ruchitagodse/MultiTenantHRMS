'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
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
import { SprintSelector } from './sprint-selector';

type ScrumReportsWorkspaceProps = {
  projectId: string;
};

export function ScrumReportsWorkspace({ projectId }: ScrumReportsWorkspaceProps) {
  const {
    activeProjectId,
    burndownReport,
    error,
    loadReports,
    loadWorkspace,
    showProjectWorkspaceLoading,
    velocityReport,
    workspace
  } = useScrumWorkspace({ initialProjectId: projectId, mode: 'reports' });
  const [activeSection, setActiveSection] = useState<ScrumReportSectionId>('executive');
  const [selectedSprintId, setSelectedSprintId] = useState<string | null>(null);

  const activeSectionMeta = useMemo(
    () => scrumReportSections.find((section) => section.id === activeSection) ?? scrumReportSections[0],
    [activeSection]
  );
  const selectableSprints = useMemo(() => {
    if (!workspace) {
      return [];
    }

    return workspace.sprints
      .filter((sprint) => sprint.status === 'active' || sprint.status === 'completed')
      .sort((left, right) => {
        if (left.status === 'active' && right.status !== 'active') {
          return -1;
        }
        if (right.status === 'active' && left.status !== 'active') {
          return 1;
        }

        return new Date(right.endDate).getTime() - new Date(left.endDate).getTime();
      });
  }, [workspace]);
  const selectedSprint = useMemo(
    () => selectableSprints.find((sprint) => sprint.id === selectedSprintId) ?? null,
    [selectableSprints, selectedSprintId]
  );
  const showSprintSelector =
    activeSection === 'executive' || activeSection === 'sprint_health' || activeSection === 'burndown' || activeSection === 'velocity' || activeSection === 'predictability' || activeSection === 'capacity' || activeSection === 'workload' || activeSection === 'blockers' || activeSection === 'forecast';

  useEffect(() => {
    if (!selectableSprints.length) {
      setSelectedSprintId(null);
      return;
    }

    setSelectedSprintId((current) => {
      if (current && selectableSprints.some((sprint) => sprint.id === current)) {
        return current;
      }

      const preferredSprint =
        selectableSprints.find((sprint) => sprint.status === 'active') ?? selectableSprints[0];

      return preferredSprint?.id ?? null;
    });
  }, [selectableSprints]);

  useEffect(() => {
    if (!activeProjectId || !selectedSprintId) {
      return;
    }

    loadReports(activeProjectId, selectedSprintId);
  }, [activeProjectId, loadReports, selectedSprintId]);

  const content = (() => {
    if (!workspace) {
      return null;
    }

    const sharedProps = {
      projectId,
      workspace,
      velocityReport,
      burndownReport,
      selectedSprint
    };

    switch (activeSection) {
      case 'executive':
        return <ExecutiveReport {...sharedProps} />;
      case 'sprint_health':
        return <SprintHealthReport {...sharedProps} />;
      case 'burndown':
        return <BurndownReportView {...sharedProps} />;
      case 'velocity':
        return <VelocityReportView {...sharedProps} />;
      case 'predictability':
        return <PredictabilityReport {...sharedProps} />;
      case 'capacity':
        return <CapacityReport {...sharedProps} />;
      case 'workload':
        return <WorkloadReport {...sharedProps} />;
      case 'blockers':
        return <BlockersReport {...sharedProps} />;
      case 'forecast':
        return <ForecastReport {...sharedProps} />;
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
          {showSprintSelector ? (
            <SectionCard
              title="Sprint context"
              description="Switch between the current sprint and completed sprints without leaving reports."
            >
              <SprintSelector
                selectedSprintId={selectedSprintId}
                sprints={selectableSprints}
                onChange={setSelectedSprintId}
              />
            </SectionCard>
          ) : null}
          {content}
        </div>
      </div>
    </div>
  );
}
