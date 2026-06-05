// Shared types for the ESS Scrum project workspace. Extracted from scrum-projects-workspace.tsx
// as the first step of decomposing that component; no runtime behavior here.

export type ScrumProjectSummary = {
  id: string;
  projectKey: string;
  name: string;
  description: string | null;
  status: string;
  sprintDurationWeeks?: number;
  storyPointScale?: string;
  definitionOfDone?: string[];
  workingDays?: string[];
  defaultHoursPerDay?: number;
  archivedAt?: string | null;
  counts: {
    members?: number;
    stories?: number;
    tasks?: number;
    sprints?: number;
  };
};

export type ProjectMember = {
  id: string;
  role: string;
  allocationPercent: number;
  hoursPerDay: number;
  employee: {
    id: string;
    displayName: string;
    email: string;
    designation: string | null;
  };
};

export type Epic = {
  id: string;
  name: string;
  description: string | null;
  startDate: string | null;
  targetDate: string | null;
  status: string;
};

export type Story = {
  id: string;
  storyKey: string;
  title: string;
  description: string | null;
  storyType: string;
  priority: string;
  status: string;
  storyPoints: number | null;
  sprintId: string | null;
  epicId: string | null;
  acceptanceCriteria: string[];
  labels: string[];
  assignedProjectMemberId?: string | null;
  assignee?: {
    displayName: string;
    email: string;
  } | null;
  boardColumnHint?: string | null;
  taskCount: number;
};

export type Task = {
  id: string;
  taskKey: string;
  title: string;
  description?: string | null;
  taskType?: string;
  status: string;
  priority: string;
  originalEstimateHours?: number;
  remainingEstimateHours: number;
  timeLoggedHours: number;
  isBlocked: boolean;
  blockerDescription: string | null;
  dueDate?: string | null;
  parentTaskId?: string | null;
  assigneeProjectMemberId: string | null;
  assignee: {
    displayName: string;
    email: string;
  } | null;
  story: {
    storyKey: string;
    title: string;
  } | null;
};

export type TimeLogEntry = {
  id: string;
  hours: number;
  logDate: string;
  description: string | null;
  employee: {
    displayName: string;
    email: string;
  };
  createdAt: string;
};

export type ActivityEntry = {
  id: string;
  entityType: string;
  entityId: string;
  eventType: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor: {
    membershipId: string;
    displayName: string;
    email: string;
  };
};

export type TaskDetail = {
  task: Task;
  timeLogs: TimeLogEntry[];
  activity: ActivityEntry[];
  permissions: {
    canEdit: boolean;
    canAssign: boolean;
    canLogTime: boolean;
    canManageBlockers: boolean;
  };
};

export type StoryComment = {
  id: string;
  storyId: string;
  body: string;
  authorMembershipId: string;
  author: {
    membershipId: string;
    displayName: string;
    email: string;
  };
  permissions: {
    canEdit: boolean;
  };
  createdAt: string;
  updatedAt: string;
};

export type StoryAttachment = {
  id: string;
  storyId: string;
  fileName: string;
  fileUrl: string;
  storagePath?: string;
  mimeType: string | null;
  fileSizeBytes: number;
  uploadedByMembershipId: string;
  uploadedBy: {
    membershipId: string;
    displayName: string;
    email: string;
  };
  permissions: {
    canDelete: boolean;
  };
  createdAt: string;
};

export type TaskComment = {
  id: string;
  taskId: string;
  body: string;
  authorMembershipId: string;
  author: {
    membershipId: string;
    displayName: string;
    email: string;
  };
  permissions: {
    canEdit: boolean;
  };
  createdAt: string;
  updatedAt: string;
};

export type StoryDetailTask = Task & {
  permissions: {
    canEdit: boolean;
    canAssign: boolean;
    canManageBlockers: boolean;
    canLogTime: boolean;
  };
};

export type StoryDetail = {
  story: Story;
  tasks: StoryDetailTask[];
  attachments: StoryAttachment[];
  comments: StoryComment[];
  timeLogs: TimeLogEntry[];
  activity: ActivityEntry[];
  permissions: {
    canEditStory: boolean;
    canMoveStatus: boolean;
    canCreateTask: boolean;
    canComment: boolean;
    canManageAttachments: boolean;
  };
};

export type VelocityReport = {
  velocity: {
    averageCommitted: number;
    averageCompleted: number;
    predictability: number;
    history: Array<{
      sprintId: string;
      name: string;
      sprintNumber: number;
      committedPoints: number;
      completedPoints: number;
      completionRate: number;
      completedAt: string | null;
    }>;
  };
};

export type Sprint = {
  id: string;
  sprintNumber: number;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  status: string;
  capacityHours: number;
  committedPoints: number;
  completedPoints: number;
};

export type BurndownReport = {
  sprint: Sprint;
  burndown: {
    committedPoints: number;
    completedPoints: number;
    points: Array<{
      date: string;
      idealRemaining: number;
      actualRemaining: number;
    }>;
  };
};

export type ProjectWorkspace = {
  project: ScrumProjectSummary;
  currentMember: ProjectMember | null;
  permissions: {
    canManageBacklog: boolean;
    canPlanSprintScope: boolean;
    canManageSprints: boolean;
    canManageMembers: boolean;
    canManageSettings: boolean;
    canArchive: boolean;
  };
  members: ProjectMember[];
  sprints: Sprint[];
  epics: Epic[];
  activeSprint: Sprint | null;
  stories: Story[];
  tasks: Task[];
  dashboard: {
    totalStories: number;
    backlogStories: number;
    doneStories: number;
    totalTasks: number;
    blockedTasks: number;
    committedPoints: number;
    completedPoints: number;
  };
};

export type EmployeeOption = {
  id: string;
  membershipId: string | null;
  displayName: string;
  email: string;
  designation: string | null;
};

export type WorkspaceMode =
  | 'list'
  | 'new'
  | 'detail'
  | 'settings'
  | 'members'
  | 'backlog'
  | 'sprints'
  | 'board'
  | 'reports';

export type ScrumProjectsWorkspaceProps = {
  initialProjectId?: string;
  mode?: WorkspaceMode;
};

export type SettingsSaveState = 'idle' | 'saving' | 'success' | 'error';

export type BacklogFilters = {
  search: string;
  epicId: string;
  assigneeProjectMemberId: string;
  status: string;
};

export type PendingRemoveMemberDialog = {
  memberId: string;
  reason: string;
};

export type PendingTaskBlockDialog = {
  taskId: string;
  reason: string;
  source: 'status' | 'block';
};

export type StoryBoardColumn = 'to_do' | 'in_progress' | 'in_review' | 'done';
