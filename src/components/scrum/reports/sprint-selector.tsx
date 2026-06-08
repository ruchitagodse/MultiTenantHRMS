'use client';

import { formatDisplayDate } from '@/shared/config/date-display';
import type { Sprint } from '../workspace/scrum-workspace.types';

type SprintSelectorProps = {
  selectedSprintId: string | null;
  sprints: Sprint[];
  onChange: (sprintId: string) => void;
};

const buildSprintLabel = (sprint: Sprint) => {
  if (sprint.status === 'active') {
    return `Sprint ${String(sprint.sprintNumber)} — Active`;
  }

  return `Sprint ${String(sprint.sprintNumber)} — ${formatDisplayDate(sprint.startDate)} to ${formatDisplayDate(sprint.endDate)}`;
};

export function SprintSelector({
  selectedSprintId,
  sprints,
  onChange
}: SprintSelectorProps) {
  if (!sprints.length || !selectedSprintId) {
    return null;
  }

  return (
    <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
      <span>Sprint</span>
      <select
        aria-label="Select sprint for report"
        className="input-field min-w-[22rem]"
        value={selectedSprintId}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {sprints.map((sprint) => (
          <option key={sprint.id} value={sprint.id}>
            {buildSprintLabel(sprint)}
          </option>
        ))}
      </select>
    </label>
  );
}
