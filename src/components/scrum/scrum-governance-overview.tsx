import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type ScrumGovernanceOverviewProps = {
  data: {
    projects: Array<{
      id: string;
      projectKey: string;
      name: string;
      status: string;
      counts: {
        members?: number;
        stories?: number;
        tasks?: number;
        sprints?: number;
      };
    }>;
    summary: {
      totalProjects: number;
      activeProjects: number;
      activeSprints: number;
      blockedTasks: number;
    };
  };
};

export function ScrumGovernanceOverview({ data }: ScrumGovernanceOverviewProps) {
  return (
    <div className="space-y-6">
      <PageHeader
        label="Scrum governance"
        title="Tenant-wide project oversight"
        subtitle="This admin view is for governance, access correction, archive decisions, and high-level risk. Daily Scrum work stays in ESS."
      />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Projects" value={data.summary.totalProjects} hint="All Scrum projects in this tenant" />
        <StatCard label="Active" value={data.summary.activeProjects} hint="Projects currently active" tone="success" />
        <StatCard label="Sprints" value={data.summary.activeSprints} hint="Active sprints running now" />
        <StatCard label="Blocked" value={data.summary.blockedTasks} hint="Blocked tasks across projects" tone="warning" />
      </div>

      <SectionCard
        title="Project health"
        description="Use this list to spot missing ownership, stale projects, and overloaded teams before stepping into a correction flow."
      >
        <div className="space-y-3">
          {data.projects.map((project) => (
            <article key={project.id} className="surface-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">
                    {project.projectKey} / {project.name}
                  </p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {project.counts.members ?? 0} members, {project.counts.stories ?? 0} stories, {project.counts.tasks ?? 0} tasks
                  </p>
                </div>
                <span className="status-pill-neutral">{project.status}</span>
              </div>
            </article>
          ))}
          {!data.projects.length ? (
            <p className="text-sm text-[color:var(--text-muted)]">
              No Scrum projects have been created yet.
            </p>
          ) : null}
        </div>
      </SectionCard>
    </div>
  );
}
