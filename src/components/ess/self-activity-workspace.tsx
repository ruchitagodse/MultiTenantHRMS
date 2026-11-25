'use client';

import { useCallback, useState } from 'react';

import { TeamComplianceView } from '@/components/tenant/team-activity-view';
import type { TeamActivityFilters } from '@/hooks/use-team-activity-filters';
import type {
  TeamActivityPayload,
  TeamActivitySummaryPayload
} from '@/modules/work-management/work-management.types';

type SelfActivityWorkspaceProps = {
  initialWorkspace: TeamActivityPayload;
  employeeId: string;
  onLoadTaskDetail: (taskId: string) => Promise<void>;
};

const today = () => new Date().toISOString().slice(0, 10);

const requestJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) {
    throw new Error('Unable to load activity');
  }
  return response.json() as Promise<T>;
};

/** Employee-only activity history. The API ignores employee identifiers and scopes every result to the session owner. */
export function SelfActivityWorkspace({
  initialWorkspace,
  employeeId,
  onLoadTaskDetail
}: SelfActivityWorkspaceProps) {
  const currentDate = today();
  const monthStart = `${currentDate.slice(0, 7)}-01`;
  const [selectedDate, setSelectedDate] = useState(currentDate);
  const [rangeStartDate, setRangeStartDate] = useState(monthStart);
  const [rangeEndDate, setRangeEndDate] = useState(currentDate);
  const [rangeDraftStartDate, setRangeDraftStartDate] = useState(monthStart);
  const [rangeDraftEndDate, setRangeDraftEndDate] = useState(currentDate);
  const [selectedProjects, setSelectedProjects] = useState(() =>
    initialWorkspace.workspaceProjects.map((project) => project.id)
  );
  const [selectedEmployees, setSelectedEmployees] = useState([employeeId]);
  const [pending, setPending] = useState(false);

  const filters: TeamActivityFilters = {
    selectedDate,
    setSelectedDate,
    rangeStartDate,
    setRangeStartDate,
    rangeEndDate,
    setRangeEndDate,
    rangeDraftStartDate,
    setRangeDraftStartDate,
    rangeDraftEndDate,
    setRangeDraftEndDate,
    selectedProjects,
    setSelectedProjects,
    selectedEmployees,
    setSelectedEmployees
  };

  const buildParams = (dates: Record<string, string>, projectIds: string[]) => {
    const params = new URLSearchParams(dates);
    if (projectIds.length > 0) {
      params.set('projectIds', projectIds.join(','));
    }
    return params;
  };

  const loadActivity = useCallback(async (
    workLogStartDate: string,
    _workLogEndDate: string,
    projectIds: string[]
  ) => {
    setPending(true);
    try {
      const params = buildParams({ workLogDate: workLogStartDate }, projectIds);
      return await requestJson<TeamActivityPayload>(`/api/ess/work-management/my-activity?${params}`);
    } finally {
      setPending(false);
    }
  }, []);

  const loadSummary = useCallback(async (
    workLogStartDate: string,
    workLogEndDate: string,
    projectIds: string[],
    includeDetails = true
  ) => {
    setPending(true);
    try {
      const params = buildParams({ workLogStartDate, workLogEndDate }, projectIds);
      params.set('includeDetails', String(includeDetails));
      return await requestJson<TeamActivitySummaryPayload>(
        `/api/ess/work-management/my-activity-summary?${params}`
      );
    } finally {
      setPending(false);
    }
  }, []);

  return (
    <TeamComplianceView
      workspace={initialWorkspace}
      filters={filters}
      onLoadComplianceWorkspace={loadActivity}
      onLoadComplianceSummary={loadSummary}
      isPending={pending}
      onLoadTaskDetail={onLoadTaskDetail}
      mode="self"
    />
  );
}
