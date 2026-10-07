'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';

import type { TenantWorkspacePayload } from '@/modules/work-management/work-management.types';

const today = () => new Date().toISOString().slice(0, 10);

export type TeamActivityFilters = {
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
  rangeStartDate: string;
  setRangeStartDate: Dispatch<SetStateAction<string>>;
  rangeEndDate: string;
  setRangeEndDate: Dispatch<SetStateAction<string>>;
  rangeDraftStartDate: string;
  setRangeDraftStartDate: Dispatch<SetStateAction<string>>;
  rangeDraftEndDate: string;
  setRangeDraftEndDate: Dispatch<SetStateAction<string>>;
  selectedProjects: string[];
  setSelectedProjects: Dispatch<SetStateAction<string[]>>;
  selectedEmployees: string[];
  setSelectedEmployees: Dispatch<SetStateAction<string[]>>;
};

export function useTeamActivityFilters(workspace: TenantWorkspacePayload): TeamActivityFilters {
  const [selectedDate, setSelectedDate] = useState(today);
  const [rangeStartDate, setRangeStartDate] = useState(today);
  const [rangeEndDate, setRangeEndDate] = useState(today);
  const [rangeDraftStartDate, setRangeDraftStartDate] = useState(today);
  const [rangeDraftEndDate, setRangeDraftEndDate] = useState(today);
  const [selectedProjects, setSelectedProjects] = useState(() => workspace.workspaceProjects.map((project) => project.id));
  const [selectedEmployees, setSelectedEmployees] = useState(() => workspace.employees.map((employee) => employee.id));

  return {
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
}
