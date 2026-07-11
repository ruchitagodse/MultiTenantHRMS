export type WorkspaceClientStatus = 'prospect' | 'active' | 'inactive' | 'archived';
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

export type WorkspaceProjectMember = {
  id: string;
  employee: { id: string; displayName: string; email: string; jobTitle: string | null };
  note: string | null;
  addedBy: WorkspacePersonReference;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceProjectActivity = {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  status: 'planned' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled';
  note: string | null;
  executionSummary: {
    memberCount: number;
    taskCount: number;
    completedTaskCount: number;
    completedTaskTimeMinutes: number;
    openIssueCount: number;
    latestWorkUpdateAt: string | null;
  };
  createdBy: WorkspacePersonReference;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceProjectActivityDetailResponse = {
  data: WorkspaceProjectActivity & {
    project: { id: string; projectCode: string; name: string };
    members: Array<{
      employee: { id: string; displayName: string; email: string };
      assignedWorkItemCount: number;
      completedWorkItemCount: number;
      totalTimeSpentMinutes: number;
    }>;
    workItems: Array<{
      id: string;
      title: string;
      type: 'task' | 'bug' | 'error' | 'issue' | 'change_request';
      status: 'pending' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled';
      assignee: { id: string; displayName: string } | null;
      totalTimeSpentMinutes: number;
      updatedAt: string;
    }>;
  };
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
    summary: { activeClients: number; activeProjects: number; plannedProjects: number; teamMembers: number };
    projects: WorkspaceProjectSummary[];
    recentActivity: WorkspaceActivityEvent[];
  };
};

export type WorkspaceClientsResponse = { data: WorkspaceClientSummary[]; meta: { total: number } };
export type WorkspaceProjectsResponse = { data: WorkspaceProjectSummary[]; meta: { total: number } };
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
    members: WorkspaceProjectMember[];
    activities: WorkspaceProjectActivity[];
    history: WorkspaceActivityEvent[];
    activity: WorkspaceActivityEvent[];
  };
};
