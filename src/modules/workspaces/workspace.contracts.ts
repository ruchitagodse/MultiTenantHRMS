export type WorkspaceClientStatus = 'prospect' | 'active' | 'inactive' | 'archived';
export type WorkspaceClientType = 'prospect' | 'customer';
export type WorkspaceProjectStatus =
  | 'draft'
  | 'planned'
  | 'active'
  | 'on_hold'
  | 'completed'
  | 'cancelled'
  | 'archived';

export type WorkspacePersonReference = {
  membershipId: string;
  employeeId: string | null;
  displayName: string;
  email: string;
};

export type WorkspaceClientSummary = {
  id: string;
  clientCode: string;
  displayName: string;
  clientType: WorkspaceClientType;
  legalName: string | null;
  industry: string | null;
  website: string | null;
  primaryContact: { id: string; name: string; email: string | null; phone: string | null } | null;
  status: WorkspaceClientStatus;
  projectCount: number;
  activeProjectCount: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceClientListOptions = {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: WorkspaceClientStatus | 'all';
  clientType?: WorkspaceClientType | 'all';
  hasActiveProjects?: 'all' | 'yes' | 'no';
  updatedWithin?: 'all' | '7d' | '30d' | '90d';
  kpi?: 'all' | 'customer' | 'prospect' | 'active_customer';
  sort?: 'name_asc' | 'name_desc' | 'updated_desc' | 'updated_asc';
};

export type WorkspacePaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type WorkspaceProjectSummary = {
  id: string;
  projectCode: string;
  name: string;
  description: string | null;
  projectType: string | null;
  deliveryModel: string | null;
  status: WorkspaceProjectStatus;
  priority: 'low' | 'medium' | 'high' | 'critical' | null;
  startDate: string | null;
  targetDate: string | null;
  client: { id: string; clientCode: string; displayName: string };
  memberCount: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceProjectListSummary = WorkspaceProjectSummary & {
  manager: { id: string; displayName: string; email: string; profilePhotoUrl: string | null; employmentStatus: string } | null;
  members: Array<{
    id: string;
    employee: {
      id: string;
      displayName: string;
      email: string;
      profilePhotoUrl: string | null;
      employmentStatus: string;
    };
    canManageCategories: boolean;
    isDefaultMember: boolean;
    note: string | null;
  }>;
};

export type WorkspaceProjectListOptions = {
  page?: number;
  pageSize?: number;
  search?: string;
  memberIds?: string[];
  status?: 'all' | 'planned' | 'active' | 'completed' | 'on_hold';
};

export type WorkspaceProjectMember = {
  id: string;
  removedAt: string | null;
  employee: { id: string; displayName: string; email: string; jobTitle: string | null; employmentStatus: string };
  canManageCategories: boolean;
  isDefaultMember: boolean;
  note: string | null;
  addedBy: WorkspacePersonReference;
  createdAt: string;
  updatedAt: string;
  totalTimeLoggedMinutes?: number;
};

export type WorkspaceActivityEvent = {
  id: string;
  eventType: string;
  entityType: 'client' | 'contact' | 'project' | 'project_member';
  entityId: string;
  summary: string;
  metadata: Record<string, unknown>;
  client: { id: string; displayName: string } | null;
  project: { id: string; projectCode: string; name: string } | null;
  actor: WorkspacePersonReference;
  occurredAt: string;
};

export type WorkspaceDashboardResponse = {
  data: {
    summary: {
      activeCustomers: number;
      teamMembers: number;
      totalProjects: number;
      plannedProjects: number;
      activeProjects: number;
      completedProjects: number;
      onHoldProjects: number;
    };
    projects: WorkspaceProjectSummary[];
    projectMeta: { status: WorkspaceProjectListOptions['status']; totalMatching: number };
    recentActivity: WorkspaceActivityEvent[];
    activityMeta: { page: number; pageSize: number; total: number; totalPages: number; action: 'created' | 'updated' | null };
  };
};

export type WorkspaceClientsResponse = {
  data: WorkspaceClientSummary[];
  meta: WorkspacePaginationMeta;
  summary: {
    total: number;
    customer: number;
    prospect: number;
    activeCustomer: number;
  };
};
export type WorkspaceProjectsResponse = {
  data: WorkspaceProjectListSummary[];
  meta: WorkspacePaginationMeta;
  summary: {
    total: number;
    planned: number;
    active: number;
    completed: number;
    onHold: number;
  };
};
export type WorkspaceActivityResponse = { data: WorkspaceActivityEvent[]; meta: { total: number } };

export type WorkspaceClientDetailResponse = {
  data: WorkspaceClientSummary & {
    description: string | null;
    primaryEmail: string | null;
    primaryPhone: string | null;
    contacts: Array<{ id: string; name: string; designation: string | null; email: string | null; phone: string | null; note: string | null; isPrimary: boolean; status: 'active' | 'inactive' }>;
    projects: WorkspaceProjectSummary[];
    activity: WorkspaceActivityEvent[];
  };
};

export type WorkspaceProjectDetailResponse = {
  data: WorkspaceProjectSummary & {
    manager: { id: string; displayName: string; email: string };
    members: WorkspaceProjectMember[];
    categories: WorkspaceProjectCategory[];
    tasks: WorkspaceProjectTask[];
    history: WorkspaceActivityEvent[];
    activity: WorkspaceActivityEvent[];
  };
};

export type WorkspaceProjectPageResponse = {
  data: WorkspaceProjectSummary & {
    manager: { id: string; displayName: string; email: string };
    members: WorkspaceProjectMember[];
    categories: WorkspaceProjectCategory[];
    taskSummary: {
      totalTasks: number;
      activeTasks: number;
      completedTasks: number;
      bucketTasks: number;
      onHoldTasks: number;
      overdueTasks: number;
      unassignedTasks: number;
      totalEstimatedMinutes: number;
      totalTimeLoggedMinutes: number;
      categoryCount: number;
    };
    tasks: WorkspaceProjectTask[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    history: WorkspaceActivityEvent[];
    activity: WorkspaceActivityEvent[];
  };
};

export type WorkspaceProjectMemberTaskSummary = {
  id: string;
  title: string;
  description: string | null;
  status: WorkspaceProjectTask['status'];
  priority: WorkspaceProjectTask['priority'];
  dueDate: string | null;
  actualEndDate: string | null;
  startDate: string | null;
  estimatedMinutes: number | null;
  completedAt: string | null;
  updatedAt: string;
  category: { id: string; name: string; categoryColor?: string; categoryType?: 'presales' | 'work' };
  assignee: { employeeId: string; displayName: string; email: string };
  totalTimeLoggedMinutes: number;
};

export type WorkspaceProjectMemberTaskDetail = WorkspaceProjectMemberTaskSummary & {
  createdAt: string;
  assignedBy: WorkspacePersonReference;
  createdBy: WorkspacePersonReference;
  timeLogs: Array<{
    id: string;
    logDate: string;
    minutesSpent: number;
    notes: string | null;
    employee: { id: string; displayName: string; email: string };
    createdAt: string;
    updatedAt: string;
  }>;
  activity: Array<{
    id: string;
    eventType: string;
    metadata: Record<string, unknown>;
    createdAt: string;
    actor: WorkspacePersonReference;
  }>;
  reviews: Array<{
    id: string;
    cycleNumber: number;
    status: string;
    submissionNote: string | null;
    decisionNote: string | null;
    submittedAt: string;
    resolvedAt: string | null;
    reviewer: WorkspacePersonReference;
    submittedBy: WorkspacePersonReference;
    comments: Array<{
      id: string;
      body: string;
      createdAt: string;
      updatedAt: string;
      author: WorkspacePersonReference;
    }>;
  }>;
};

export type WorkspaceProjectMemberCategoryRow = {
  id: string;
  name: string;
  tasks: number;
  completed: number;
  minutes: number;
};

export type WorkspaceProjectMemberDetailResponse = {
  data: WorkspaceProjectSummary & {
    manager: { id: string; displayName: string; email: string };
    member: WorkspaceProjectMember;
    taskSummary: {
      totalTasks: number;
      completedTasks: number;
      totalTimeLoggedMinutes: number;
      categoryCount: number;
    };
    categoryRows: WorkspaceProjectMemberCategoryRow[];
    tasks: WorkspaceProjectMemberTaskSummary[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  };
};

export type WorkspaceProjectTask = {
  id: string;
  title: string;
  description: string | null;
  status: 'pending' | 'in_progress' | 'awaiting_review' | 'completed' | 'on_hold' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  taskType: 'normal' | 'bucket';
  startDate: string | null;
  dueDate: string | null;
  estimatedMinutes: number | null;
  completedAt: string | null;
  updatedAt: string;
  category: { id: string; name: string; categoryColor?: string; categoryType?: 'presales' | 'work' };
  assignee: { employeeId: string; displayName: string; email: string };
  totalTimeLoggedMinutes: number;
};

export type WorkspaceProjectCategory = {
  id: string;
  name: string;
  categoryColor: string;
  categoryType: 'presales' | 'work';
  description: string | null;
  archivedAt: string | null;
  taskCount: number;
  completedTaskCount: number;
  completedTaskTimeMinutes: number;
  memberCount: number;
  latestWorkUpdateAt: string | null;
};
