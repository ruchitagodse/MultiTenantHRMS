'use client';

import { TeamComplianceView } from '@/components/tenant/team-activity-view';
import type { TeamActivityFilters } from '@/hooks/use-team-activity-filters';
import type {
  TeamActivityPayload,
  TeamActivitySummaryPayload,
  TenantWorkspacePayload
} from '@/modules/work-management/work-management.types';

export type TeamActivityWorkspaceProps = {
  workspace: TenantWorkspacePayload;
  filters: TeamActivityFilters;
  onLoadComplianceWorkspace: (
    workLogStartDate: string,
    workLogEndDate: string,
    projectIds: string[],
    search?: string
  ) => Promise<TeamActivityPayload>;
  onLoadComplianceSummary: (
    workLogStartDate: string,
    workLogEndDate: string,
    projectIds: string[],
    includeDetails?: boolean,
    employeeId?: string,
    employeeIds?: string[],
    search?: string
  ) => Promise<TeamActivitySummaryPayload>;
  isPending: boolean;
  onLoadTaskDetail: (taskId: string) => Promise<void>;
};

/** Team Activity is kept behind its own feature boundary; filter state is supplied by the parent. */
export function TeamActivityWorkspace(props: TeamActivityWorkspaceProps) {
  return <TeamComplianceView {...props} />;
}
