export type CategorySummary = {
  id: string;
  name: string;
  description: string | null;
  shareWithDirectReports: boolean;
  status: string;
  workspaceProjectId: string | null;
  createdBy: {
    membershipId: string;
    employeeId: string | null;
    displayName: string;
    email: string;
  };
  permissions: {
    canEdit: boolean;
    canArchive: boolean;
    canCreateTask: boolean;
  };
};

export type AssignableEmployee = {
  id: string;
  membershipId: string;
  displayName: string;
  email: string;
};

export type TaskSummary = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  workspaceProjectId: string | null;
  estimatedMinutes: number | null;
  category: { id: string; name: string } | null;
  assignee: {
    membershipId: string;
    employeeId: string;
    displayName: string;
    email: string;
  };
  assignedBy: {
    membershipId: string;
    employeeId: string | null;
    displayName: string;
    email: string;
  };
  createdBy: {
    membershipId: string;
    employeeId: string | null;
    displayName: string;
    email: string;
  };
  workLogEntries: Array<{
    employeeId: string;
    logDate: string;
    minutesSpent: number;
    notes?: string | null;
  }>;
  totalTimeLoggedMinutes: number;
  workedTodayMinutes: number;
  wasReassigned: boolean;
  reviews?: Array<{
    id: string;
    cycleNumber: number;
    status: string;
    reviewerEmployeeId: string;
    reviewerMembershipId: string;
  }>;
  permissions: {
    canEdit: boolean;
    canArchive: boolean;
    canUpdateStatus: boolean;
    canLogTime: boolean;
    canReassign: boolean;
    canViewHistory: boolean;
  };
};

export type TaskDetail = TaskSummary & {
  timeLogs: Array<{
    id: string;
    logDate: string;
    minutesSpent: number;
    notes: string | null;
    employee: { id: string; displayName: string; email: string };
    createdAt: string;
    updatedAt: string;
    permissions: { canEdit: boolean; canDelete: boolean };
  }>;
  activity: Array<{
    id: string;
    eventType: string;
    metadata: Record<string, unknown>;
    createdAt: string;
    actor: {
      membershipId: string;
      employeeId: string | null;
      displayName: string;
      email: string;
    };
  }>;
};

export type WorkspaceProject = {
  id: string;
  projectCode: string;
  name: string;
  managerEmployeeId: string;
  client: { id: string; clientCode: string; displayName: string };
  members?: Array<{ employeeId: string | null }>;
  workCategories: Array<{ id: string; name: string }>;
};

export type TenantWorkspacePayload = {
  categories: CategorySummary[];
  tasks: TaskSummary[];
  employees: AssignableEmployee[];
  filterEmployees: AssignableEmployee[];
  assigneeFilterEmployees: AssignableEmployee[];
  timeLogFilterEmployees: AssignableEmployee[];
  assignableEmployees: AssignableEmployee[];
  taskMeta: { page: number; pageSize: number; total: number; totalPages: number };
  holdTaskCount: number;
  taskKpis: {
    open: number;
    completed: number;
    employees: number;
    timeLoggedMinutes: number;
  };
  workspaceProjects: WorkspaceProject[];
};

export type TeamActivityPayload = Pick<TenantWorkspacePayload, 'employees' | 'workspaceProjects' | 'tasks'>;

export type TeamActivitySummaryPayload = Pick<TenantWorkspacePayload, 'employees' | 'workspaceProjects'> & {
  dailySummaries: Array<{
    employeeId: string;
    date: string;
    totalMinutes: number;
    logCount: number;
    projectMinutes: Record<string, number>;
  }>;
  employeeTotals: Array<{
    employeeId: string;
    totalMinutes: number;
    logCount: number;
    projectMinutes: Record<string, number>;
  }>;
};
