'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent
} from 'react';
import {
  labelize,
  mapBoardColumnToStoryStatus,
  mapStoryStatusToBoardColumn,
  pageCopy,
  projectSettingsHelpCopy,
  requestJson,
  richTextToLines,
  richTextToPlainText,
  sanitizeStoryComposerContent,
  stripHtml
} from './scrum-workspace.utils';
import type {
  BacklogFilters,
  BurndownReport,
  EmployeeOption,
  Epic,
  PendingRemoveMemberDialog,
  PendingTaskBlockDialog,
  ProjectMember,
  ProjectWorkspace,
  ScrumProjectSummary,
  ScrumProjectsWorkspaceProps,
  SettingsSaveState,
  Sprint,
  Story,
  StoryBoardColumn,
  StoryDetail,
  Task,
  TaskComment,
  TaskDetail,
  VelocityReport,
  WorkspaceMode
} from './scrum-workspace.types';

const validateTimeLogHours = (rawHours: string) => {
  const trimmedHours = rawHours.trim();
  if (!trimmedHours) {
    return 'Enter the time worked in hours.';
  }

  const hours = Number(trimmedHours);
  if (!Number.isFinite(hours)) {
    return 'Enter time as decimal hours. Example: 30 minutes = 0.5.';
  }

  if (hours <= 0) {
    return 'Enter a time value greater than 0.';
  }

  if (hours > 24) {
    return 'Enter time in hours, not minutes. Example: 30 minutes = 0.5, 45 minutes = 0.75.';
  }

  return null;
};

// All state, derived selectors, data loaders, and mutation handlers for the ESS Scrum project
// workspace. Extracted verbatim from ScrumProjectsWorkspaceView so the container only composes
// presentation. The returned object exposes every binding the view consumes.
export function useScrumWorkspace({
  initialProjectId,
  mode = 'list'
}: ScrumProjectsWorkspaceProps) {
  const effectiveMode: WorkspaceMode = mode;
  const [projects, setProjects] = useState<ScrumProjectSummary[]>([]);
  const [workspace, setWorkspace] = useState<ProjectWorkspace | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [storyDetail, setStoryDetail] = useState<StoryDetail | null>(null);
  const [velocityReport, setVelocityReport] = useState<VelocityReport | null>(null);
  const [burndownReport, setBurndownReport] = useState<BurndownReport | null>(null);
  const [canCreateProject, setCanCreateProject] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [settingsInlineError, setSettingsInlineError] = useState<string | null>(null);
  const [settingsSaveState, setSettingsSaveState] = useState<SettingsSaveState>('idle');
  const [storyInlineError, setStoryInlineError] = useState<string | null>(null);
  const [memberFormMessage, setMemberFormMessage] = useState<string | null>(null);
  const [memberFormMessageTone, setMemberFormMessageTone] = useState<'success' | 'warning'>('success');
  const [archiveReason, setArchiveReason] = useState('');
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [pendingRemoveMemberDialog, setPendingRemoveMemberDialog] = useState<PendingRemoveMemberDialog | null>(null);
  const [pendingTaskBlockDialog, setPendingTaskBlockDialog] = useState<PendingTaskBlockDialog | null>(null);
  const [isComposerDiscardModalOpen, setIsComposerDiscardModalOpen] = useState(false);
  const [activeProjectSettingHelp, setActiveProjectSettingHelp] = useState<keyof typeof projectSettingsHelpCopy | null>(null);
  const [showDefinitionOfDoneHelp, setShowDefinitionOfDoneHelp] = useState(false);
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingEpicId, setEditingEpicId] = useState<string | null>(null);
  const [isStoryComposerOpen, setIsStoryComposerOpen] = useState(false);
  const [isEpicComposerOpen, setIsEpicComposerOpen] = useState(false);
  const [storyComposerMode, setStoryComposerMode] = useState<'create' | 'edit' | 'estimate'>('create');
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const runAsync = useCallback((task: () => Promise<void>) => {
    setPending(true);
    void task().finally(() => {
      setPending(false);
    });
  }, []);

  const [projectForm, setProjectForm] = useState({
    projectKey: '',
    name: '',
    description: '',
    sprintDurationWeeks: 2,
    storyPointScale: 'fibonacci',
    defaultHoursPerDay: 8
  });
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    description: '',
    sprintDurationWeeks: 2,
    storyPointScale: 'fibonacci',
    definitionOfDone: '',
    workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
    defaultHoursPerDay: 8
  });
  const [memberForm, setMemberForm] = useState({
    employeeId: '',
    role: 'developer'
  });
  const [memberEditForm, setMemberEditForm] = useState({
    role: 'developer',
    allocationPercent: 100,
    hoursPerDay: 8
  });
  const [epicForm, setEpicForm] = useState({
    name: '',
    description: '',
    startDate: '',
    targetDate: ''
  });
  const [backlogFilters, setBacklogFilters] = useState<BacklogFilters>({
    search: '',
    epicId: 'all',
    assigneeProjectMemberId: 'all',
    status: 'all'
  });
  const [storyForm, setStoryForm] = useState({
    epicId: '',
    title: '',
    storyType: 'user_story',
    priority: 'medium',
    storyPoints: '',
    labels: '',
    assignedProjectMemberId: '',
    description: '',
    acceptanceCriteria: ''
  });
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isMemberEmployeePickerOpen, setIsMemberEmployeePickerOpen] = useState(false);
  const [sprintForm, setSprintForm] = useState({
    goal: '',
    startDate: '',
    endDate: ''
  });
  const [sprintCompletionForm, setSprintCompletionForm] = useState({
    incompleteAction: 'move_to_backlog',
    targetSprintId: ''
  });
  const [isSprintCompletionModalOpen, setIsSprintCompletionModalOpen] = useState(false);
  const [sprintToCompleteId, setSprintToCompleteId] = useState<string | null>(null);
  const [isMoveStorySprintPickerOpen, setIsMoveStorySprintPickerOpen] = useState(false);
  const [movingStoryId, setMovingStoryId] = useState<string | null>(null);
  const [moveStorySprintId, setMoveStorySprintId] = useState('');
  const [taskForm, setTaskForm] = useState({
    storyId: '',
    title: '',
    description: '',
    assigneeProjectMemberId: '',
    originalEstimateHours: '0',
    priority: 'medium',
    dueDate: ''
  });
  const [taskEditForm, setTaskEditForm] = useState({
    title: '',
    description: '',
    taskType: 'development',
    assigneeProjectMemberId: '',
    originalEstimateHours: '0',
    remainingEstimateHours: '0',
    priority: 'medium',
    dueDate: ''
  });
  const [timeLogForm, setTimeLogForm] = useState({
    taskId: '',
    hours: '1',
    description: ''
  });
  const [timeLogInlineError, setTimeLogInlineError] = useState<string | null>(null);
  const [isTaskDetailDrawerOpen, setIsTaskDetailDrawerOpen] = useState(false);
  const [isStoryComposerTaskQuickAddOpen, setIsStoryComposerTaskQuickAddOpen] = useState(false);
  const [storyComposerActivityTab, setStoryComposerActivityTab] = useState<'all' | 'comments' | 'history' | 'work_log'>('all');
  const [taskDrawerActivityTab, setTaskDrawerActivityTab] = useState<'comments' | 'history' | 'work_log'>('comments');
  const [storyDrawerError, setStoryDrawerError] = useState<string | null>(null);
  const [storyAttachmentUploading, setStoryAttachmentUploading] = useState(false);
  const [storyAttachmentRemovingId, setStoryAttachmentRemovingId] = useState<string | null>(null);
  const [storyCommentDraft, setStoryCommentDraft] = useState('');
  const [editingStoryCommentId, setEditingStoryCommentId] = useState<string | null>(null);
  const [editingStoryCommentBody, setEditingStoryCommentBody] = useState('');
  const [selectedTaskForCommentsId, setSelectedTaskForCommentsId] = useState<string | null>(null);
  const [taskComments, setTaskComments] = useState<TaskComment[]>([]);
  const [taskCommentDraft, setTaskCommentDraft] = useState('');
  const [editingTaskCommentId, setEditingTaskCommentId] = useState<string | null>(null);
  const [editingTaskCommentBody, setEditingTaskCommentBody] = useState('');
  const [draggingStoryId, setDraggingStoryId] = useState<string | null>(null);
  const [boardFilters, setBoardFilters] = useState({
    search: '',
    ownership: 'all',
    assigneeProjectMemberId: '',
    priority: 'all',
    status: 'all',
    blocked: 'all',
    due: 'all'
  });
  const [openBoardColumnHelpId, setOpenBoardColumnHelpId] = useState<StoryBoardColumn | null>(null);
  const memberEmployeePickerRef = useRef<HTMLDivElement>(null);
  const storyAttachmentInputRef = useRef<HTMLInputElement>(null);

  const activeProjectId =
    effectiveMode === 'list' || effectiveMode === 'new'
      ? initialProjectId ?? ''
      : selectedProjectId || initialProjectId || workspace?.project.id || '';
  const activeSprintStories = useMemo(
    () =>
      workspace?.activeSprint
        ? workspace.stories.filter((story) => story.sprintId === workspace.activeSprint?.id)
        : [],
    [workspace]
  );
  const activeSprintBoardStories = useMemo(
    () =>
      activeSprintStories.filter((story) =>
        ['backlog', 'sprint_ready', 'in_sprint', 'done'].includes(story.status.toLowerCase())
      ),
    [activeSprintStories]
  );
  const activeSprintTasksByStoryKey = useMemo(() => {
    const tasksByStoryKey = new Map<string, Task[]>();
    const activeSprintStoryKeys = new Set(activeSprintBoardStories.map((story) => story.storyKey));

    for (const task of workspace?.tasks ?? []) {
      const storyKey = task.story?.storyKey ?? '';
      if (!storyKey || !activeSprintStoryKeys.has(storyKey)) {
        continue;
      }
      const existing = tasksByStoryKey.get(storyKey);
      if (existing) {
        existing.push(task);
      } else {
        tasksByStoryKey.set(storyKey, [task]);
      }
    }

    return tasksByStoryKey;
  }, [activeSprintBoardStories, workspace?.tasks]);
  const resolveStoryBoardColumn = useCallback(
    (story: Story): StoryBoardColumn => {
      const mappedColumn = mapStoryStatusToBoardColumn(story.status);
      if (mappedColumn !== 'in_progress') {
        return mappedColumn;
      }
      if (story.boardColumnHint === 'in_review') {
        return 'in_review';
      }
      if (story.boardColumnHint === 'in_progress') {
        return 'in_progress';
      }
      const storyTasks = activeSprintTasksByStoryKey.get(story.storyKey) ?? [];
      if (!storyTasks.length) {
        return 'in_progress';
      }
      const hasInReview = storyTasks.some((task) => task.status === 'in_review');
      const allReviewOrDone = storyTasks.every(
        (task) => task.status === 'in_review' || task.status === 'done'
      );
      if (hasInReview || allReviewOrDone) {
        return 'in_review';
      }
      return 'in_progress';
    },
    [activeSprintTasksByStoryKey]
  );
  const boardStoriesByColumn = useMemo(
    () =>
      activeSprintBoardStories.reduce<Record<StoryBoardColumn, Story[]>>(
        (result, story) => {
          const column = resolveStoryBoardColumn(story);
          result[column].push(story);
          return result;
        },
        {
          to_do: [],
          in_progress: [],
          in_review: [],
          done: []
        }
      ),
    [activeSprintBoardStories, resolveStoryBoardColumn]
  );
  const canMoveBoardStories = Boolean(workspace && (workspace.currentMember || workspace.permissions.canManageSprints));
  const filteredBoardTasks = useMemo(() => {
    if (!workspace) {
      return [];
    }

    const activeSprintStoryKeys = new Set(
      workspace.stories
        .filter((story) => story.sprintId === workspace.activeSprint?.id)
        .map((story) => story.storyKey)
    );
    const query = boardFilters.search.trim().toLowerCase();
    return workspace.tasks.filter((task) => {
      if (workspace.activeSprint) {
        const storyKey = task.story?.storyKey ?? '';
        if (!storyKey || !activeSprintStoryKeys.has(storyKey)) {
          return false;
        }
      }
      if (query) {
        const haystack = [
          task.taskKey,
          task.title,
          task.story?.storyKey ?? '',
          task.story?.title ?? '',
          task.assignee?.displayName ?? '',
          task.priority
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }

      if (boardFilters.priority !== 'all' && task.priority !== boardFilters.priority) {
        return false;
      }

      if (boardFilters.status !== 'all' && task.status !== boardFilters.status) {
        return false;
      }

      if (boardFilters.blocked === 'blocked' && !task.isBlocked && task.status !== 'blocked') {
        return false;
      }

      if (boardFilters.blocked === 'unblocked' && (task.isBlocked || task.status === 'blocked')) {
        return false;
      }

      if (boardFilters.due === 'today') {
        if (!task.dueDate || task.dueDate.slice(0, 10) !== new Date().toISOString().slice(0, 10)) {
          return false;
        }
      }

      if (boardFilters.due === 'overdue') {
        if (!task.dueDate || task.dueDate.slice(0, 10) >= new Date().toISOString().slice(0, 10)) {
          return false;
        }
      }

      if (
        boardFilters.assigneeProjectMemberId &&
        task.assigneeProjectMemberId !== boardFilters.assigneeProjectMemberId
      ) {
        return false;
      }

      if (boardFilters.ownership === 'mine') {
        if (!workspace.currentMember || task.assigneeProjectMemberId !== workspace.currentMember.id) {
          return false;
        }
      }

      if (boardFilters.ownership === 'unassigned' && task.assigneeProjectMemberId) {
        return false;
      }

      return true;
    });
  }, [boardFilters, workspace]);
  const filteredBacklogStories = useMemo(() => {
    if (!workspace) {
      return [];
    }

    const query = backlogFilters.search.trim().toLowerCase();
    return workspace.stories.filter((story) => {
      if (query) {
        const haystack = [
          story.storyKey,
          story.title,
          story.priority,
          story.storyType,
          ...story.labels,
          story.assignee?.displayName ?? ''
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      if (backlogFilters.epicId !== 'all' && story.epicId !== backlogFilters.epicId) {
        return false;
      }
      if (
        backlogFilters.assigneeProjectMemberId !== 'all' &&
        (story.assignedProjectMemberId ?? '') !== backlogFilters.assigneeProjectMemberId
      ) {
        return false;
      }
      if (backlogFilters.status !== 'all' && story.status !== backlogFilters.status) {
        return false;
      }
      return true;
    });
  }, [backlogFilters, workspace]);
  const filteredEmployees = useMemo(() => {
    const query = memberSearchQuery.trim().toLowerCase();
    if (!query) {
      return employees;
    }

    return employees.filter((employee) =>
      [employee.displayName, employee.email].join(' ').toLowerCase().includes(query)
    );
  }, [employees, memberSearchQuery]);
  const backlogStatusOptions = useMemo(
    () => Array.from(new Set((workspace?.stories ?? []).map((story) => story.status))).sort(),
    [workspace]
  );
  const selectedMemberEmployeeLabel = useMemo(() => {
    const selected = employees.find((employee) => employee.id === memberForm.employeeId);
    return selected ? `${selected.displayName} / ${selected.email}` : 'Choose employee';
  }, [employees, memberForm.employeeId]);
  const sprintStoriesBySprint = useMemo(() => {
    if (!workspace) {
      return [];
    }

    return workspace.sprints.map((sprint) => {
      const stories = workspace.stories.filter((story) => story.sprintId === sprint.id);
      const toDoCount = stories.filter((story) =>
        ['to_do', 'backlog', 'sprint_ready', 'planned'].includes(story.status.toLowerCase())
      ).length;
      const inProgressCount = stories.filter((story) =>
        ['in_progress', 'in_review', 'blocked'].includes(story.status.toLowerCase())
      ).length;
      const doneCount = stories.filter((story) =>
        ['done', 'completed', 'closed'].includes(story.status.toLowerCase())
      ).length;

      return {
        sprint,
        stories,
        toDoCount,
        inProgressCount,
        doneCount
      };
    });
  }, [workspace]);
  const planningSprint =
    workspace?.activeSprint ??
    workspace?.sprints.find((sprint) => sprint.status === 'planned') ??
    null;
  const nextPlannedSprint =
    workspace?.sprints.find((sprint) => sprint.status === 'planned' && sprint.id !== workspace.activeSprint?.id) ??
    null;
  const moveToSprintCandidates = useMemo(() => {
    if (!workspace) {
      return [];
    }

    return [...workspace.sprints]
      .filter((sprint) => sprint.status === 'active' || sprint.status === 'planned')
      .sort((left, right) => {
        if (left.status === right.status) {
          return new Date(left.startDate).getTime() - new Date(right.startDate).getTime();
        }
        return left.status === 'active' ? -1 : 1;
      });
  }, [workspace]);
  const movingStory = useMemo(
    () => workspace?.stories.find((story) => story.id === movingStoryId) ?? null,
    [movingStoryId, workspace]
  );
  const editingStoryForComposer = useMemo(
    () => workspace?.stories.find((story) => story.id === editingStoryId) ?? null,
    [editingStoryId, workspace]
  );
  const activeStoryInteractionId = editingStoryId || null;
  const composerStoryDetail =
    editingStoryId && storyDetail?.story.id === editingStoryId ? storyDetail : null;
  const isStoryComposerEditMode = Boolean(editingStoryId);
  const storyComposerSectionsEnabled = isStoryComposerEditMode;
  const isComposerStoryDetailLoading =
    isStoryComposerOpen && isStoryComposerEditMode && !composerStoryDetail && pending;
  const composerTasks = useMemo(
    () =>
      composerStoryDetail?.tasks ??
      (workspace && editingStoryForComposer
        ? workspace.tasks.filter((task) => task.story?.storyKey === editingStoryForComposer.storyKey)
        : []),
    [composerStoryDetail, editingStoryForComposer, workspace]
  );
  const composerAttachments = composerStoryDetail?.attachments ?? [];
  const composerActivity = composerStoryDetail?.activity ?? [];
  const composerTimeLogs = composerStoryDetail?.timeLogs ?? [];
  const composerWorkLogSummary = useMemo(() => {
    const entries = composerStoryDetail?.timeLogs ?? [];
    const contributorMap = new Map<string, { displayName: string; email: string; hours: number }>();
    const totalHours = entries.reduce((total, entry) => {
      const key = `${entry.employee.email}:${entry.employee.displayName}`;
      const existing = contributorMap.get(key);
      if (existing) {
        existing.hours += entry.hours;
      } else {
        contributorMap.set(key, {
          displayName: entry.employee.displayName,
          email: entry.employee.email,
          hours: entry.hours
        });
      }
      return total + entry.hours;
    }, 0);

    return {
      entryCount: entries.length,
      totalHours,
      contributors: Array.from(contributorMap.values()).sort((left, right) => right.hours - left.hours)
    };
  }, [composerStoryDetail?.timeLogs]);
  const composerCanCreateTasks =
    storyComposerSectionsEnabled &&
    (composerStoryDetail?.permissions.canCreateTask ??
      Boolean(workspace?.permissions.canManageBacklog));
  const composerCanManageAttachments =
    storyComposerSectionsEnabled &&
    (composerStoryDetail?.permissions.canManageAttachments ??
      Boolean(workspace?.permissions.canManageBacklog));
  const composerStatusLabel = editingStoryForComposer ? labelize(editingStoryForComposer.status) : 'Backlog';
  const composerSprintLabel =
    editingStoryForComposer?.sprintId
      ? workspace?.sprints.find((sprint) => sprint.id === editingStoryForComposer.sprintId)?.name ?? 'Assigned sprint'
      : 'Backlog';
  const normalizedMode = effectiveMode === 'list' ? 'detail' : effectiveMode;
  const activeTabMode = normalizedMode;
  const currentPageCopy = pageCopy[effectiveMode];
  const headerLabel = effectiveMode === 'list' ? 'Scrum Projects' : 'Scrum';
  const headerTitle = effectiveMode === 'list' ? '' : currentPageCopy.title;
  const headerSubtitle = effectiveMode === 'list' ? '' : currentPageCopy.subtitle;
  const settingsDescriptionCount = stripHtml(settingsForm.description).length;
  const storyDescriptionCount = richTextToPlainText(storyForm.description).length;
  const acceptanceCriteriaLines = useMemo(
    () => richTextToLines(storyForm.acceptanceCriteria),
    [storyForm.acceptanceCriteria]
  );
  const acceptanceCriteriaInputLineCount = useMemo(
    () =>
      richTextToPlainText(storyForm.acceptanceCriteria)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean).length,
    [storyForm.acceptanceCriteria]
  );
  const shouldShowCreateForm = effectiveMode === 'new' || (!projects.length && canCreateProject);
  const shouldShowProjectLanding = effectiveMode === 'list';
  const shouldShowProjectWorkspace = effectiveMode !== 'list' && effectiveMode !== 'new';
  const showProjectWorkspaceLoading = shouldShowProjectWorkspace && workspaceLoading;

  const loadProjects = useCallback(() => {
    if (effectiveMode !== 'list' && effectiveMode !== 'new') {
      return;
    }
    runAsync(async () => {
      setError(null);
      try {
        const response = await requestJson<{
          projects: ScrumProjectSummary[];
          canCreateProject: boolean;
        }>('/api/v1/scrum/projects');
        setProjects(response.projects);
        setCanCreateProject(response.canCreateProject);
        const nextProjectId =
          selectedProjectId ||
          initialProjectId ||
          response.projects[0]?.id ||
          '';
        setSelectedProjectId(nextProjectId);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load Scrum projects');
      }
    });
  }, [effectiveMode, initialProjectId, runAsync, selectedProjectId]);

  const loadWorkspace = useCallback((projectId: string) => {
    if (!projectId) {
      setWorkspace(null);
      setWorkspaceLoading(false);
      return;
    }

    runAsync(async () => {
      setError(null);
      setWorkspaceLoading(true);
      try {
        const response = await requestJson<ProjectWorkspace>(`/api/v1/scrum/projects/${projectId}`);
        setWorkspace(response);
        if (response.permissions.canManageMembers) {
          const employeeResponse = await requestJson<{ employees: EmployeeOption[] }>(
            `/api/v1/scrum/projects/${projectId}/employees`
          );
          setEmployees(employeeResponse.employees);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load project workspace');
      } finally {
        setWorkspaceLoading(false);
      }
    });
  }, [runAsync]);

  const loadTaskDetail = useCallback((taskId: string) => {
    if (!taskId) {
      setTaskDetail(null);
      return;
    }

    runAsync(async () => {
      setError(null);
      try {
        const response = await requestJson<TaskDetail>(
          `/api/v1/scrum/tasks/${taskId}?refresh=${String(Date.now())}`
        );
        setTaskDetail(response);
        setTaskEditForm({
          title: response.task.title,
          description: response.task.description ?? '',
          taskType: response.task.taskType ?? 'development',
          assigneeProjectMemberId: response.task.assigneeProjectMemberId ?? '',
          originalEstimateHours: String(response.task.originalEstimateHours),
          remainingEstimateHours: String(response.task.remainingEstimateHours),
          priority: response.task.priority,
          dueDate: response.task.dueDate?.slice(0, 10) ?? ''
        });
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load task detail');
      }
    });
  }, [runAsync]);

  const loadStoryDetail = useCallback((storyId: string) => {
    if (!storyId) {
      setStoryDetail(null);
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      try {
        const response = await requestJson<StoryDetail>(
          `/api/v1/scrum/stories/${storyId}?refresh=${String(Date.now())}`
        );
        setStoryDetail(response);
        if (!selectedTaskForCommentsId || !response.tasks.some((task) => task.id === selectedTaskForCommentsId)) {
          setSelectedTaskForCommentsId(response.tasks[0]?.id ?? null);
        }
      } catch (loadError) {
        setStoryDrawerError(loadError instanceof Error ? loadError.message : 'Unable to load story drawer');
      }
    });
  }, [runAsync, selectedTaskForCommentsId]);

  const loadTaskComments = useCallback((taskId: string | null) => {
    if (!taskId) {
      setTaskComments([]);
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      try {
        const response = await requestJson<{ comments: TaskComment[] }>(`/api/v1/scrum/tasks/${taskId}/comments`);
        setTaskComments(response.comments);
      } catch (loadError) {
        setStoryDrawerError(loadError instanceof Error ? loadError.message : 'Unable to load task comments');
      }
    });
  }, [runAsync]);

  const loadReports = useCallback((projectId: string, sprintId?: string | null) => {
    if (!projectId) {
      setVelocityReport(null);
      setBurndownReport(null);
      return;
    }

    runAsync(async () => {
      setError(null);
      try {
        const velocity = await requestJson<VelocityReport>(`/api/v1/scrum/projects/${projectId}/velocity`);
        setVelocityReport(velocity);
        if (sprintId) {
          const burndown = await requestJson<BurndownReport>(`/api/v1/scrum/sprints/${sprintId}/burndown`);
          setBurndownReport(burndown);
        } else {
          setBurndownReport(null);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load Scrum reports');
      }
    });
  }, [runAsync]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      loadProjects();
    }, 0);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [loadProjects]);

  useEffect(() => {
    if (activeProjectId) {
      const timeoutId = window.setTimeout(() => {
        loadWorkspace(activeProjectId);
      }, 0);
      return () => {
        window.clearTimeout(timeoutId);
      };
    }
  }, [activeProjectId, loadWorkspace]);

  useEffect(() => {
    if (!workspace) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setSettingsSaveState('idle');
      setSettingsForm({
        name: workspace.project.name,
        description: workspace.project.description ?? '',
        sprintDurationWeeks: workspace.project.sprintDurationWeeks ?? 2,
        storyPointScale: workspace.project.storyPointScale ?? 'fibonacci',
        definitionOfDone: (workspace.project.definitionOfDone ?? []).join('\n'),
        workingDays:
          workspace.project.workingDays?.length
            ? workspace.project.workingDays
            : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        defaultHoursPerDay: workspace.project.defaultHoursPerDay ?? 8
      });
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [workspace]);

  useEffect(() => {
    if ((effectiveMode === 'reports' || effectiveMode === 'sprints') && activeProjectId && workspace) {
      const timeoutId = window.setTimeout(() => {
        loadReports(activeProjectId, workspace.activeSprint?.id ?? planningSprint?.id ?? null);
      }, 0);
      return () => {
        window.clearTimeout(timeoutId);
      };
    }
  }, [activeProjectId, effectiveMode, loadReports, planningSprint?.id, workspace]);

  useEffect(() => {
    if (!isMemberEmployeePickerOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (
        memberEmployeePickerRef.current &&
        !memberEmployeePickerRef.current.contains(event.target as Node)
      ) {
        setIsMemberEmployeePickerOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMemberEmployeePickerOpen]);

  const submitProject = () => {
    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        const response = await requestJson<{ project: ScrumProjectSummary }>('/api/v1/scrum/projects', {
          method: 'POST',
          body: JSON.stringify({
            ...projectForm,
            projectKey: projectForm.projectKey.toUpperCase(),
            definitionOfDone: [],
            workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
          })
        });
        setStatusMessage('Scrum project created.');
        setSelectedProjectId(response.project.id);
        setProjectForm({
          projectKey: '',
          name: '',
          description: '',
          sprintDurationWeeks: 2,
          storyPointScale: 'fibonacci',
          defaultHoursPerDay: 8
        });
        loadProjects();
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to create project');
      }
    });
  };

  const submitProjectSettings = () => {
    if (!activeProjectId) {
      return;
    }
    if (settingsSaveState === 'saving') {
      return;
    }
    if (!settingsForm.name.trim()) {
      setSettingsInlineError('Project name is required.');
      setSettingsSaveState('error');
      return;
    }
    if (stripHtml(settingsForm.description).length > 2000) {
      setSettingsInlineError('Description must be 2000 characters or fewer.');
      setSettingsSaveState('error');
      return;
    }
    if (!settingsForm.workingDays.length) {
      setError('Choose at least one working day.');
      setSettingsSaveState('error');
      return;
    }
    if (settingsForm.defaultHoursPerDay < 1 || settingsForm.defaultHoursPerDay > 24) {
      setError('Hours per day must be between 1 and 24.');
      setSettingsSaveState('error');
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      setSettingsInlineError(null);
      setSettingsSaveState('saving');
      try {
        await requestJson(`/api/v1/scrum/projects/${activeProjectId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: settingsForm.name,
            description: settingsForm.description,
            sprintDurationWeeks: settingsForm.sprintDurationWeeks,
            storyPointScale: settingsForm.storyPointScale,
            definitionOfDone: settingsForm.definitionOfDone
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
            workingDays: settingsForm.workingDays,
            defaultHoursPerDay: settingsForm.defaultHoursPerDay
          })
        });
        setStatusMessage('Project settings updated.');
        setSettingsSaveState('success');
        loadWorkspace(activeProjectId);
        loadProjects();
      } catch (submitError) {
        const message =
          submitError instanceof Error ? submitError.message : 'Unable to update project settings';
        if (message.toLowerCase().includes('description')) {
          setSettingsInlineError(message);
        } else {
          setError(message);
        }
        setSettingsSaveState('error');
      }
    });
  };

  const archiveProject = () => {
    if (!activeProjectId) {
      return;
    }
    setArchiveReason('');
    setIsArchiveModalOpen(true);
  };

  const confirmArchiveProject = () => {
    if (!activeProjectId || !archiveReason.trim()) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/projects/${activeProjectId}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason: archiveReason.trim() })
        });
        setStatusMessage('Project archived.');
        setArchiveReason('');
        setIsArchiveModalOpen(false);
        loadWorkspace(activeProjectId);
        loadProjects();
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to archive project');
      }
    });
  };

  const submitMember = () => {
    if (!activeProjectId) {
      return;
    }

    if (!memberForm.employeeId) {
      setMemberFormMessageTone('warning');
      setMemberFormMessage('Choose an employee before adding a member.');
      return;
    }

    if (workspace?.members.some((member) => member.employee.id === memberForm.employeeId)) {
      setMemberFormMessageTone('warning');
      setMemberFormMessage('This employee is already added to the project.');
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      setMemberFormMessage(null);
      try {
        await requestJson(`/api/v1/scrum/projects/${activeProjectId}/members`, {
          method: 'POST',
          body: JSON.stringify(memberForm)
        });
        setMemberFormMessageTone('success');
        setMemberFormMessage('Project member saved.');
        setMemberForm({ employeeId: '', role: 'developer' });
        setMemberSearchQuery('');
        setIsMemberEmployeePickerOpen(false);
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        const message =
          submitError instanceof Error ? submitError.message : 'Unable to save project member';
        const normalized = message.toLowerCase();
        setMemberFormMessageTone('warning');
        if (normalized.includes('already')) {
          setMemberFormMessage('This employee is already part of the project.');
        } else if (normalized.includes('employee') && normalized.includes('not found')) {
          setMemberFormMessage('Selected employee could not be found. Refresh the list and try again.');
        } else if (normalized.includes('active employee')) {
          setMemberFormMessage('Only active employees with login access can be added.');
        } else if (normalized.includes('role')) {
          setMemberFormMessage('Choose a valid Scrum role before saving.');
        } else if (normalized.includes('permission') || normalized.includes('forbidden')) {
          setMemberFormMessage('You do not have permission to add members to this project.');
        } else {
          setMemberFormMessage(message);
        }
      }
    });
  };

  const startEditMember = (member: ProjectMember) => {
    setEditingMemberId(member.id);
    setMemberEditForm({
      role: member.role,
      allocationPercent: member.allocationPercent,
      hoursPerDay: member.hoursPerDay
    });
    setStatusMessage(null);
    setError(null);
  };

  const cancelEditMember = () => {
    setEditingMemberId(null);
    setMemberEditForm({
      role: 'developer',
      allocationPercent: 100,
      hoursPerDay: 8
    });
  };

  const submitMemberEdit = () => {
    if (!editingMemberId || !activeProjectId) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/project-members/${editingMemberId}`, {
          method: 'PATCH',
          body: JSON.stringify(memberEditForm)
        });
        setStatusMessage('Project member updated.');
        cancelEditMember();
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update project member');
      }
    });
  };

  const removeMember = (memberId: string) => {
    if (!activeProjectId) {
      return;
    }
    setPendingRemoveMemberDialog({ memberId, reason: '' });
  };

  const confirmRemoveMember = () => {
    if (!activeProjectId || !pendingRemoveMemberDialog || !pendingRemoveMemberDialog.reason.trim()) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/project-members/${pendingRemoveMemberDialog.memberId}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason: pendingRemoveMemberDialog.reason.trim() })
        });
        setStatusMessage('Project member removed.');
        if (editingMemberId === pendingRemoveMemberDialog.memberId) {
          cancelEditMember();
        }
        setPendingRemoveMemberDialog(null);
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to remove project member');
      }
    });
  };

  const submitStory = () => {
    if (!activeProjectId) {
      return;
    }

    if (storyDescriptionCount > 5000) {
      setStoryInlineError('Description must be 5000 characters or fewer.');
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      setStoryInlineError(null);
      try {
        const storyPayload = {
          epicId: storyForm.epicId || null,
          title: storyForm.title,
          storyType: storyForm.storyType,
          priority: storyForm.priority,
          storyPoints: storyForm.storyPoints ? Number(storyForm.storyPoints) : null,
          labels: storyForm.labels
            .split(',')
            .map((label) => label.trim())
            .filter(Boolean),
          assignedProjectMemberId: storyForm.assignedProjectMemberId || null,
          description: storyForm.description,
          acceptanceCriteria: richTextToLines(storyForm.acceptanceCriteria)
        };
        await requestJson(
          editingStoryId
            ? `/api/v1/scrum/stories/${editingStoryId}`
            : `/api/v1/scrum/projects/${activeProjectId}/stories`,
          {
            method: editingStoryId ? 'PATCH' : 'POST',
            body: JSON.stringify(storyPayload)
          }
        );
        setStatusMessage(editingStoryId ? 'Story updated.' : 'Story added to backlog.');
        setEditingStoryId(null);
        setIsStoryComposerOpen(false);
        setIsStoryComposerTaskQuickAddOpen(false);
        setStoryComposerActivityTab('all');
        setStoryComposerMode('create');
        setStoryInlineError(null);
        setStoryCommentDraft('');
        setEditingStoryCommentId(null);
        setEditingStoryCommentBody('');
        setStoryAttachmentUploading(false);
        setStoryAttachmentRemovingId(null);
        setStoryForm({
          epicId: '',
          title: '',
          storyType: 'user_story',
          priority: 'medium',
          storyPoints: '',
          labels: '',
          assignedProjectMemberId: '',
          description: '',
          acceptanceCriteria: ''
        });
        setTaskForm((current) => ({
          ...current,
          storyId: '',
          title: '',
          description: '',
          assigneeProjectMemberId: '',
          originalEstimateHours: '0',
          priority: 'medium',
          dueDate: ''
        }));
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Unable to save story';
        if (message.toLowerCase().includes('description')) {
          setStoryInlineError(message);
        } else {
          setError(message);
        }
      }
    });
  };

  const editStory = (story: Story) => {
    const sanitizedContent = sanitizeStoryComposerContent(story);
    setStoryComposerMode('edit');
    setIsStoryComposerOpen(true);
    setIsStoryComposerTaskQuickAddOpen(false);
    setStoryComposerActivityTab('all');
    setStoryDrawerError(null);
    setStoryInlineError(null);
    setEditingStoryId(story.id);
    setStoryCommentDraft('');
    setEditingStoryCommentId(null);
    setEditingStoryCommentBody('');
    setStoryAttachmentUploading(false);
    setStoryAttachmentRemovingId(null);
    setStoryForm({
      epicId: story.epicId ?? '',
      title: story.title,
      storyType: story.storyType,
      priority: story.priority,
      storyPoints: story.storyPoints ? String(story.storyPoints) : '',
      labels: story.labels.join(', '),
      assignedProjectMemberId: story.assignedProjectMemberId ?? '',
      description: sanitizedContent.description,
      acceptanceCriteria: sanitizedContent.acceptanceCriteria
    });
    setTaskForm((current) => ({
      ...current,
      storyId: story.id,
      title: '',
      description: '',
      assigneeProjectMemberId: '',
      originalEstimateHours: '0',
      priority: 'medium',
      dueDate: ''
    }));
    loadStoryDetail(story.id);
    setStatusMessage(null);
    setError(null);
  };

  const cancelStoryEdit = () => {
    setEditingStoryId(null);
    setIsStoryComposerOpen(false);
    setIsStoryComposerTaskQuickAddOpen(false);
    setStoryComposerActivityTab('all');
    setStoryDrawerError(null);
    setStoryComposerMode('create');
    setStoryInlineError(null);
    setStoryCommentDraft('');
    setEditingStoryCommentId(null);
    setEditingStoryCommentBody('');
    setStoryAttachmentUploading(false);
    setStoryAttachmentRemovingId(null);
    setStoryForm({
      epicId: '',
      title: '',
      storyType: 'user_story',
      priority: 'medium',
      storyPoints: '',
      labels: '',
      assignedProjectMemberId: '',
      description: '',
      acceptanceCriteria: ''
    });
    setTaskForm((current) => ({
      ...current,
      storyId: '',
      title: '',
      description: '',
      assigneeProjectMemberId: '',
      originalEstimateHours: '0',
      priority: 'medium',
      dueDate: ''
    }));
  };

  const submitEpic = () => {
    if (!activeProjectId) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(
          editingEpicId
            ? `/api/v1/scrum/epics/${editingEpicId}`
            : `/api/v1/scrum/projects/${activeProjectId}/epics`,
          {
            method: editingEpicId ? 'PATCH' : 'POST',
            body: JSON.stringify({
              name: epicForm.name,
              description: epicForm.description,
              startDate: epicForm.startDate || null,
              targetDate: epicForm.targetDate || null
            })
          }
        );
        setStatusMessage(editingEpicId ? 'Epic updated.' : 'Epic created.');
        setEditingEpicId(null);
        setIsEpicComposerOpen(false);
        setEpicForm({
          name: '',
          description: '',
          startDate: '',
          targetDate: ''
        });
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to save epic');
      }
    });
  };

  const editEpic = (epic: Epic) => {
    setIsEpicComposerOpen(true);
    setEditingEpicId(epic.id);
    setEpicForm({
      name: epic.name,
      description: epic.description ?? '',
      startDate: epic.startDate?.slice(0, 10) ?? '',
      targetDate: epic.targetDate?.slice(0, 10) ?? ''
    });
    setStatusMessage(null);
    setError(null);
  };

  const cancelEpicEdit = () => {
    setEditingEpicId(null);
    setIsEpicComposerOpen(false);
    setEpicForm({
      name: '',
      description: '',
      startDate: '',
      targetDate: ''
    });
  };

  const closeComposerDrawer = () => {
    const hasNewStoryDraft =
      isStoryComposerOpen &&
      !editingStoryId &&
      [
        storyForm.title.trim(),
        storyForm.epicId,
        storyForm.storyPoints,
        storyForm.labels.trim(),
        storyForm.assignedProjectMemberId,
        stripHtml(storyForm.description),
        richTextToPlainText(storyForm.acceptanceCriteria)
      ].some(Boolean);
    const hasNewEpicDraft =
      isEpicComposerOpen &&
      !editingEpicId &&
      [epicForm.name.trim(), epicForm.description.trim(), epicForm.startDate, epicForm.targetDate].some(Boolean);
    if (hasNewStoryDraft || hasNewEpicDraft) {
      setIsComposerDiscardModalOpen(true);
      return;
    }
    if (isStoryComposerOpen) {
      cancelStoryEdit();
      return;
    }
    cancelEpicEdit();
  };

  const confirmDiscardComposer = () => {
    setIsComposerDiscardModalOpen(false);
    if (isStoryComposerOpen) {
      cancelStoryEdit();
      return;
    }
    cancelEpicEdit();
  };

  const estimateStory = (story: Story) => {
    const sanitizedContent = sanitizeStoryComposerContent(story);
    setStoryComposerMode('estimate');
    setIsStoryComposerOpen(true);
    setIsStoryComposerTaskQuickAddOpen(false);
    setStoryComposerActivityTab('all');
    setStoryDrawerError(null);
    setStoryInlineError(null);
    setEditingStoryId(story.id);
    setStoryCommentDraft('');
    setEditingStoryCommentId(null);
    setEditingStoryCommentBody('');
    setStoryAttachmentUploading(false);
    setStoryAttachmentRemovingId(null);
    setStoryForm({
      epicId: story.epicId ?? '',
      title: story.title,
      storyType: story.storyType,
      priority: story.priority,
      storyPoints: story.storyPoints ? String(story.storyPoints) : '',
      labels: story.labels.join(', '),
      assignedProjectMemberId: story.assignedProjectMemberId ?? '',
      description: sanitizedContent.description,
      acceptanceCriteria: sanitizedContent.acceptanceCriteria
    });
    setTaskForm((current) => ({
      ...current,
      storyId: story.id,
      title: '',
      description: '',
      assigneeProjectMemberId: '',
      originalEstimateHours: '0',
      priority: 'medium',
      dueDate: ''
    }));
    loadStoryDetail(story.id);
    setStatusMessage(null);
    setError(null);
  };

  const removeStoryFromSprintAction = (storyId: string) => {
    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/remove-from-sprint`, {
          method: 'POST'
        });
        setStatusMessage('Story returned to backlog.');
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to remove story from sprint');
      }
    });
  };

  const submitSprint = () => {
    if (!activeProjectId) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/projects/${activeProjectId}/sprints`, {
          method: 'POST',
          body: JSON.stringify(sprintForm)
        });
        setStatusMessage('Sprint planned.');
        setSprintForm({ goal: '', startDate: '', endDate: '' });
        setEditingSprintId(null);
        loadWorkspace(activeProjectId);
      } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to create sprint');
      }
    });
  };

  const startEditSprint = (sprint: Sprint) => {
    setEditingSprintId(sprint.id);
    setSprintForm({
      goal: sprint.goal,
      startDate: sprint.startDate.slice(0, 10),
      endDate: sprint.endDate.slice(0, 10)
    });
  };

  const cancelSprintEdit = () => {
    setEditingSprintId(null);
    setSprintForm({ goal: '', startDate: '', endDate: '' });
  };

  const saveSprintEdit = () => {
    if (!editingSprintId || editingSprintId === '__new__' || !activeProjectId) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/sprints/${editingSprintId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: workspace?.sprints.find((sprint) => sprint.id === editingSprintId)?.name,
            goal: sprintForm.goal,
            startDate: sprintForm.startDate,
            endDate: sprintForm.endDate
          })
        });
        setStatusMessage('Sprint updated.');
        cancelSprintEdit();
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update sprint');
      }
    });
  };

  const moveStoryToSprint = (storyId: string) => {
    if (!moveToSprintCandidates.length) {
      setError('Create an active or planned sprint before moving stories.');
      return;
    }

    const preferredSprintId =
      planningSprint && moveToSprintCandidates.some((sprint) => sprint.id === planningSprint.id)
        ? planningSprint.id
        : moveToSprintCandidates[0]?.id ?? '';

    setMovingStoryId(storyId);
    setMoveStorySprintId(preferredSprintId);
    setIsMoveStorySprintPickerOpen(true);
    setStatusMessage(null);
    setError(null);
  };

  const closeMoveStorySprintPicker = () => {
    setIsMoveStorySprintPickerOpen(false);
    setMovingStoryId(null);
    setMoveStorySprintId('');
  };

  const confirmMoveStoryToSprint = () => {
    if (!movingStoryId || !moveStorySprintId) {
      setError('Choose a sprint before moving this story.');
      return;
    }

    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${movingStoryId}/move-to-sprint`, {
          method: 'POST',
          body: JSON.stringify({ sprintId: moveStorySprintId })
        });
        setStatusMessage('Story moved to sprint.');
        closeMoveStorySprintPicker();
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to move story');
      }
    });
  };

  const openTaskDetailDrawer = (taskId: string) => {
    setIsTaskDetailDrawerOpen(true);
    setTaskDrawerActivityTab('comments');
    setSelectedTaskForCommentsId(taskId);
    setTaskCommentDraft('');
    setEditingTaskCommentId(null);
    setEditingTaskCommentBody('');
    loadTaskDetail(taskId);
    loadTaskComments(taskId);
  };

  const closeTaskDetailDrawer = () => {
    setIsTaskDetailDrawerOpen(false);
    setTaskDrawerActivityTab('comments');
    setTaskDetail(null);
  };

  const updateStoryBoardStatus = (storyId: string, column: StoryBoardColumn) => {
    runAsync(async () => {
      setError(null);
      setStoryDrawerError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/status`, {
          method: 'POST',
          body: JSON.stringify({
            status: mapBoardColumnToStoryStatus(column),
            boardColumn: column
          })
        });
        setStatusMessage('Story status updated.');
        loadWorkspace(activeProjectId);
        if (activeStoryInteractionId === storyId) {
          loadStoryDetail(storyId);
        }
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Unable to update story status';
        setError(message);
        setStoryDrawerError(message);
      }
    });
  };

  const onStoryCardDrop = (column: StoryBoardColumn, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!canMoveBoardStories) {
      setDraggingStoryId(null);
      return;
    }
    const droppedStoryId = event.dataTransfer.getData('text/plain') || draggingStoryId;
    setDraggingStoryId(null);
    if (!droppedStoryId) {
      return;
    }
    const sourceStory = activeSprintBoardStories.find((story) => story.id === droppedStoryId);
    if (!sourceStory) {
      return;
    }
    if (resolveStoryBoardColumn(sourceStory) === column) {
      return;
    }
    updateStoryBoardStatus(droppedStoryId, column);
  };

  const reorderBacklogStories = (sourceStoryId: string, targetStoryId: string) => {
    if (!workspace || !activeProjectId || sourceStoryId === targetStoryId) {
      return;
    }
    const orderedStoryIds = workspace.stories.map((story) => story.id);
    const sourceIndex = orderedStoryIds.indexOf(sourceStoryId);
    const targetIndex = orderedStoryIds.indexOf(targetStoryId);
    if (sourceIndex < 0 || targetIndex < 0) {
      return;
    }
    const [movedId] = orderedStoryIds.splice(sourceIndex, 1);
    orderedStoryIds.splice(targetIndex, 0, movedId);
    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/projects/${activeProjectId}/stories/reorder`, {
          method: 'POST',
          body: JSON.stringify({ storyIds: orderedStoryIds })
        });
        setStatusMessage('Story rank updated.');
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to reorder stories');
      }
    });
  };

  const onBacklogStoryDrop = (targetStoryId: string, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const sourceStoryId = event.dataTransfer.getData('text/plain') || draggingStoryId;
    setDraggingStoryId(null);
    if (!sourceStoryId || sourceStoryId === targetStoryId) {
      return;
    }
    reorderBacklogStories(sourceStoryId, targetStoryId);
  };

  const submitTaskForActiveStory = () => {
    const storyId = activeStoryInteractionId;
    if (!storyId) {
      setStoryDrawerError('Choose a story before creating a task.');
      return;
    }

    if (!taskForm.title.trim()) {
      setStoryDrawerError('Task title is required.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: taskForm.title,
            description: taskForm.description,
            assigneeProjectMemberId: taskForm.assigneeProjectMemberId || null,
            originalEstimateHours: Number(taskForm.originalEstimateHours || 0),
            priority: taskForm.priority,
            dueDate: taskForm.dueDate || null
          })
        });
        setStatusMessage('Task created.');
        setTaskForm((current) => ({
          ...current,
          storyId,
          title: '',
          description: '',
          assigneeProjectMemberId: '',
          originalEstimateHours: '0',
          priority: 'medium',
          dueDate: ''
        }));
        loadWorkspace(activeProjectId);
        loadStoryDetail(storyId);
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Unable to create task';
        setError(message);
        setStoryDrawerError(message);
      }
    });
  };

  const uploadStoryAttachment = (file: File) => {
    const storyId = activeStoryInteractionId;
    if (!storyId) {
      setStoryDrawerError('Save story first to enable attachments.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      setError(null);
      setStoryAttachmentUploading(true);
      try {
        const formData = new FormData();
        formData.append('attachment', file);

        const response = await fetch(`/api/v1/scrum/stories/${storyId}/attachments`, {
          method: 'POST',
          credentials: 'include',
          body: formData
        });
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;

        if (!response.ok) {
          throw new Error(payload?.error?.message ?? 'Unable to upload story attachment');
        }

        setStatusMessage('Attachment uploaded.');
        loadStoryDetail(storyId);
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Unable to upload story attachment';
        setError(message);
        setStoryDrawerError(message);
      } finally {
        setStoryAttachmentUploading(false);
      }
    });
  };

  const onStoryAttachmentFileSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) {
      return;
    }
    uploadStoryAttachment(file);
  };

  const removeStoryAttachment = (attachmentId: string) => {
    const storyId = activeStoryInteractionId;
    if (!storyId) {
      setStoryDrawerError('Story context is missing for this attachment action.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      setError(null);
      setStoryAttachmentRemovingId(attachmentId);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/attachments/${attachmentId}`, {
          method: 'DELETE'
        });
        setStatusMessage('Attachment removed.');
        loadStoryDetail(storyId);
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Unable to remove story attachment';
        setError(message);
        setStoryDrawerError(message);
      } finally {
        setStoryAttachmentRemovingId(null);
      }
    });
  };

  const submitStoryComment = () => {
    const storyId = activeStoryInteractionId;
    if (!storyId) {
      return;
    }
    const body = storyCommentDraft.trim();
    if (!body) {
      setStoryDrawerError('Comment cannot be empty.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/comments`, {
          method: 'POST',
          body: JSON.stringify({ body })
        });
        setStoryCommentDraft('');
        loadStoryDetail(storyId);
      } catch (submitError) {
        setStoryDrawerError(submitError instanceof Error ? submitError.message : 'Unable to add story comment');
      }
    });
  };

  const saveStoryCommentEdit = () => {
    const storyId = activeStoryInteractionId;
    if (!storyId || !editingStoryCommentId) {
      return;
    }
    const body = editingStoryCommentBody.trim();
    if (!body) {
      setStoryDrawerError('Comment cannot be empty.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/comments/${editingStoryCommentId}`, {
          method: 'PATCH',
          body: JSON.stringify({ body })
        });
        setEditingStoryCommentId(null);
        setEditingStoryCommentBody('');
        loadStoryDetail(storyId);
      } catch (submitError) {
        setStoryDrawerError(submitError instanceof Error ? submitError.message : 'Unable to update story comment');
      }
    });
  };

  const submitTaskComment = () => {
    if (!selectedTaskForCommentsId) {
      setStoryDrawerError('Choose a task before adding a comment.');
      return;
    }
    const body = taskCommentDraft.trim();
    if (!body) {
      setStoryDrawerError('Comment cannot be empty.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${selectedTaskForCommentsId}/comments`, {
          method: 'POST',
          body: JSON.stringify({ body })
        });
        setTaskCommentDraft('');
        loadTaskComments(selectedTaskForCommentsId);
      } catch (submitError) {
        setStoryDrawerError(submitError instanceof Error ? submitError.message : 'Unable to add task comment');
      }
    });
  };

  const saveTaskCommentEdit = () => {
    if (!selectedTaskForCommentsId || !editingTaskCommentId) {
      return;
    }
    const body = editingTaskCommentBody.trim();
    if (!body) {
      setStoryDrawerError('Comment cannot be empty.');
      return;
    }

    runAsync(async () => {
      setStoryDrawerError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${selectedTaskForCommentsId}/comments/${editingTaskCommentId}`, {
          method: 'PATCH',
          body: JSON.stringify({ body })
        });
        setEditingTaskCommentId(null);
        setEditingTaskCommentBody('');
        loadTaskComments(selectedTaskForCommentsId);
      } catch (submitError) {
        setStoryDrawerError(submitError instanceof Error ? submitError.message : 'Unable to update task comment');
      }
    });
  };

  const submitTask = () => {
    if (!taskForm.storyId) {
      setError('Choose a story before creating a task.');
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${taskForm.storyId}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: taskForm.title,
            description: taskForm.description,
            assigneeProjectMemberId: taskForm.assigneeProjectMemberId || null,
            originalEstimateHours: Number(taskForm.originalEstimateHours || 0),
            priority: taskForm.priority,
            dueDate: taskForm.dueDate || null
          })
        });
        setStatusMessage('Task created.');
        setTaskForm({
          storyId: '',
          title: '',
          description: '',
          assigneeProjectMemberId: '',
          originalEstimateHours: '0',
          priority: 'medium',
          dueDate: ''
        });
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to create task');
      }
    });
  };

  const performTaskStatusUpdate = (taskId: string, status: string, blockerDescription: string | null = null) => {
    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskId}/status`, {
          method: 'POST',
          body: JSON.stringify({ status, blockerDescription })
        });
        setStatusMessage('Task status updated.');
        loadWorkspace(activeProjectId);
        if (taskDetail?.task.id === taskId) {
          loadTaskDetail(taskId);
        }
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
        }
        if (selectedTaskForCommentsId === taskId) {
          loadTaskComments(taskId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update task');
      }
    });
  };

  const updateTaskStatus = (taskId: string, status: string) => {
    if (status === 'blocked') {
      setPendingTaskBlockDialog({ taskId, reason: '', source: 'status' });
      return;
    }
    performTaskStatusUpdate(taskId, status, null);
  };

  const confirmTaskBlock = () => {
    if (!pendingTaskBlockDialog || !pendingTaskBlockDialog.reason.trim()) {
      return;
    }
    if (pendingTaskBlockDialog.source === 'status') {
      performTaskStatusUpdate(pendingTaskBlockDialog.taskId, 'blocked', pendingTaskBlockDialog.reason.trim());
    } else {
      runAsync(async () => {
        setError(null);
        try {
          await requestJson(`/api/v1/scrum/tasks/${pendingTaskBlockDialog.taskId}/block`, {
            method: 'POST',
            body: JSON.stringify({ blockerDescription: pendingTaskBlockDialog.reason.trim() })
          });
          setStatusMessage('Task marked blocked.');
          loadWorkspace(activeProjectId);
          if (taskDetail?.task.id === pendingTaskBlockDialog.taskId) {
            loadTaskDetail(pendingTaskBlockDialog.taskId);
          }
          if (activeStoryInteractionId) {
            loadStoryDetail(activeStoryInteractionId);
          }
        } catch (submitError) {
          setError(submitError instanceof Error ? submitError.message : 'Unable to block task');
        }
      });
    }
    setPendingTaskBlockDialog(null);
  };

  const submitTimeLog = (taskIdOverride?: string) => {
    const taskId = taskIdOverride ?? timeLogForm.taskId;
    if (!taskId) {
      setError('Choose a task before logging time.');
      return;
    }

    const hoursError = validateTimeLogHours(timeLogForm.hours);
    if (hoursError) {
      setTimeLogInlineError(hoursError);
      return;
    }

    runAsync(async () => {
      setError(null);
      setTimeLogInlineError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskId}/time-logs`, {
          method: 'POST',
          body: JSON.stringify({
            hours: Number(timeLogForm.hours),
            logDate: new Date().toISOString(),
            description: timeLogForm.description
          })
        });
        setStatusMessage('Time logged.');
        setTimeLogForm({ taskId: '', hours: '1', description: '' });
        loadWorkspace(activeProjectId);
        if (taskDetail?.task.id === taskId) {
          loadTaskDetail(taskId);
        }
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
        }
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Unable to log time';
        setTimeLogInlineError(message);
        setError(message);
      }
    });
  };

  const startSprint = (sprintId?: string) => {
    const targetSprintId = sprintId ?? planningSprint?.id ?? null;
    if (!targetSprintId) {
      setError('Create a sprint and add stories before starting it.');
      return;
    }
    if (!workspace) {
      setError('Project workspace is not ready. Please refresh and try again.');
      return;
    }
    const targetSprint = workspace.sprints.find((sprint) => sprint.id === targetSprintId);
    if (!targetSprint) {
      setError('Sprint not found.');
      return;
    }
    if (targetSprint.status !== 'planned') {
      setError('Only planned sprints can be started.');
      return;
    }
    if (workspace.activeSprint && workspace.activeSprint.id !== targetSprintId) {
      setError('Complete the current active sprint before starting another one.');
      return;
    }
    if (new Date(targetSprint.startDate).getTime() > new Date(targetSprint.endDate).getTime()) {
      setError('Sprint start date cannot be after end date.');
      return;
    }
    const sprintStoryCount = workspace.stories.filter((story) => story.sprintId === targetSprintId).length;
    if (sprintStoryCount === 0) {
      setError('Add at least one story to the sprint before starting it.');
      return;
    }

    runAsync(async () => {
      try {
        await requestJson(`/api/v1/scrum/sprints/${targetSprintId}/start`, {
          method: 'POST'
        });
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to start sprint');
      }
    });
  };

  const openSprintCompletionModal = (sprintId: string) => {
    setSprintToCompleteId(sprintId);
    setSprintCompletionForm({
      incompleteAction: 'move_to_backlog',
      targetSprintId: nextPlannedSprint?.id ?? ''
    });
    setIsSprintCompletionModalOpen(true);
  };

  const closeSprintCompletionModal = () => {
    setIsSprintCompletionModalOpen(false);
    setSprintToCompleteId(null);
    setSprintCompletionForm({ incompleteAction: 'move_to_backlog', targetSprintId: '' });
  };

  const completeSprint = (sprintId?: string) => {
    const targetSprintId = sprintId ?? workspace?.activeSprint?.id ?? null;
    if (!targetSprintId) {
      return false;
    }
    if (!workspace) {
      setError('Project workspace is not ready. Please refresh and try again.');
      return false;
    }
    const targetSprint = workspace.sprints.find((sprint) => sprint.id === targetSprintId);
    if (!targetSprint) {
      setError('Sprint not found.');
      return false;
    }
    if (targetSprint.status !== 'active') {
      setError('Only active sprints can be completed.');
      return false;
    }
    const sprintStories = workspace.stories.filter((story) => story.sprintId === targetSprintId);
    const unfinishedStories = sprintStories.filter(
      (story) => !['done', 'completed', 'closed'].includes(story.status.toLowerCase())
    );
    if (
      unfinishedStories.length > 0 &&
      sprintCompletionForm.incompleteAction === 'move_to_sprint' &&
      !sprintCompletionForm.targetSprintId
    ) {
      setError('Choose a target sprint for unfinished stories before completing this sprint.');
      return false;
    }
    if (sprintCompletionForm.targetSprintId === targetSprintId) {
      setError('Target sprint for unfinished stories cannot be the same sprint.');
      return false;
    }

    runAsync(async () => {
      try {
        await requestJson(`/api/v1/scrum/sprints/${targetSprintId}/complete`, {
          method: 'POST',
          body: JSON.stringify({
            incompleteAction: sprintCompletionForm.incompleteAction,
            targetSprintId:
              sprintCompletionForm.incompleteAction === 'move_to_sprint'
                ? sprintCompletionForm.targetSprintId || null
                : null
          })
        });
        setStatusMessage('Sprint completed.');
        loadWorkspace(activeProjectId);
        closeSprintCompletionModal();
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to complete sprint');
      }
    });
    return true;
  };

  const saveTaskDetail = () => {
    const targetTaskId = taskDetail?.task.id || '';
    if (!taskDetail || !targetTaskId || !activeProjectId) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${targetTaskId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: taskEditForm.title,
            description: taskEditForm.description,
            taskType: taskEditForm.taskType,
            assigneeProjectMemberId: taskEditForm.assigneeProjectMemberId || null,
            originalEstimateHours: Number(taskEditForm.originalEstimateHours || 0),
            remainingEstimateHours: Number(taskEditForm.remainingEstimateHours || 0),
            priority: taskEditForm.priority,
            dueDate: taskEditForm.dueDate || null
          })
        });
        setStatusMessage('Task updated.');
        loadWorkspace(activeProjectId);
        loadTaskDetail(targetTaskId);
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update task');
      }
    });
  };

  const assignTask = (taskId: string, assigneeProjectMemberId: string) => {
    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskId}/assign`, {
          method: 'POST',
          body: JSON.stringify({ assigneeProjectMemberId: assigneeProjectMemberId || null })
        });
        setStatusMessage('Task assignment updated.');
        loadWorkspace(activeProjectId);
        if (taskDetail?.task.id === taskId) {
          loadTaskDetail(taskId);
        }
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to assign task');
      }
    });
  };

  const updateTaskPriority = (task: Task, priority: string) => {
    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${task.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            parentTaskId: task.parentTaskId ?? null,
            title: task.title,
            description: task.description ?? null,
            taskType: task.taskType ?? 'development',
            assigneeProjectMemberId: task.assigneeProjectMemberId ?? null,
            originalEstimateHours: task.originalEstimateHours,
            remainingEstimateHours: task.remainingEstimateHours,
            priority,
            dueDate: task.dueDate ? task.dueDate.slice(0, 10) : null
          })
        });
        setStatusMessage('Task priority updated.');
        loadWorkspace(activeProjectId);
        if (taskDetail?.task.id === task.id) {
          loadTaskDetail(task.id);
        }
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update task priority');
      }
    });
  };

  const blockTask = (taskId: string) => {
    setPendingTaskBlockDialog({ taskId, reason: '', source: 'block' });
  };

  const unblockTask = (taskId: string) => {
    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskId}/unblock`, {
          method: 'POST'
        });
        setStatusMessage('Task unblocked.');
        loadWorkspace(activeProjectId);
        if (taskDetail?.task.id === taskId) {
          loadTaskDetail(taskId);
        }
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to unblock task');
      }
    });
  };


  return {
    acceptanceCriteriaInputLineCount,
    acceptanceCriteriaLines,
    activeProjectId,
    activeProjectSettingHelp,
    activeSprintBoardStories,
    activeSprintStories,
    activeSprintTasksByStoryKey,
    activeStoryInteractionId,
    activeTabMode,
    archiveProject,
    archiveReason,
    assignTask,
    backlogFilters,
    backlogStatusOptions,
    blockTask,
    boardFilters,
    boardStoriesByColumn,
    burndownReport,
    canCreateProject,
    canMoveBoardStories,
    cancelEditMember,
    cancelEpicEdit,
    cancelSprintEdit,
    cancelStoryEdit,
    closeComposerDrawer,
    closeMoveStorySprintPicker,
    closeSprintCompletionModal,
    closeTaskDetailDrawer,
    completeSprint,
    composerActivity,
    composerAttachments,
    composerCanCreateTasks,
    composerCanManageAttachments,
    composerSprintLabel,
    composerStatusLabel,
    composerStoryDetail,
    composerTasks,
    composerTimeLogs,
    composerWorkLogSummary,
    confirmArchiveProject,
    confirmDiscardComposer,
    confirmMoveStoryToSprint,
    confirmRemoveMember,
    confirmTaskBlock,
    currentPageCopy,
    draggingStoryId,
    editEpic,
    editStory,
    editingEpicId,
    editingMemberId,
    editingSprintId,
    editingStoryCommentBody,
    editingStoryCommentId,
    editingStoryForComposer,
    editingStoryId,
    editingTaskCommentBody,
    editingTaskCommentId,
    effectiveMode,
    employees,
    epicForm,
    error,
    estimateStory,
    filteredBacklogStories,
    filteredBoardTasks,
    filteredEmployees,
    headerLabel,
    headerSubtitle,
    headerTitle,
    isArchiveModalOpen,
    isComposerDiscardModalOpen,
    isComposerStoryDetailLoading,
    isEpicComposerOpen,
    isMemberEmployeePickerOpen,
    isMoveStorySprintPickerOpen,
    isSprintCompletionModalOpen,
    isStoryComposerEditMode,
    isStoryComposerOpen,
    isStoryComposerTaskQuickAddOpen,
    isTaskDetailDrawerOpen,
    loadProjects,
    loadReports,
    loadStoryDetail,
    loadTaskComments,
    loadTaskDetail,
    loadWorkspace,
    memberEditForm,
    memberEmployeePickerRef,
    memberForm,
    memberFormMessage,
    memberFormMessageTone,
    memberSearchQuery,
    moveStorySprintId,
    moveStoryToSprint,
    moveToSprintCandidates,
    movingStory,
    movingStoryId,
    nextPlannedSprint,
    normalizedMode,
    onBacklogStoryDrop,
    onStoryAttachmentFileSelected,
    onStoryCardDrop,
    openBoardColumnHelpId,
    openSprintCompletionModal,
    openTaskDetailDrawer,
    pending,
    pendingRemoveMemberDialog,
    pendingTaskBlockDialog,
    performTaskStatusUpdate,
    planningSprint,
    projectForm,
    projects,
    removeMember,
    removeStoryAttachment,
    removeStoryFromSprintAction,
    reorderBacklogStories,
    resolveStoryBoardColumn,
    runAsync,
    saveSprintEdit,
    saveStoryCommentEdit,
    saveTaskCommentEdit,
    saveTaskDetail,
    selectedMemberEmployeeLabel,
    selectedProjectId,
    selectedTaskForCommentsId,
    setActiveProjectSettingHelp,
    setArchiveReason,
    setBacklogFilters,
    setBoardFilters,
    setBurndownReport,
    setCanCreateProject,
    setDraggingStoryId,
    setEditingEpicId,
    setEditingMemberId,
    setEditingSprintId,
    setEditingStoryCommentBody,
    setEditingStoryCommentId,
    setEditingStoryId,
    setEditingTaskCommentBody,
    setEditingTaskCommentId,
    setEmployees,
    setEpicForm,
    setError,
    setIsArchiveModalOpen,
    setIsComposerDiscardModalOpen,
    setIsEpicComposerOpen,
    setIsMemberEmployeePickerOpen,
    setIsMoveStorySprintPickerOpen,
    setIsSprintCompletionModalOpen,
    setIsStoryComposerOpen,
    setIsStoryComposerTaskQuickAddOpen,
    setIsTaskDetailDrawerOpen,
    setMemberEditForm,
    setMemberForm,
    setMemberFormMessage,
    setMemberFormMessageTone,
    setMemberSearchQuery,
    setMoveStorySprintId,
    setMovingStoryId,
    setOpenBoardColumnHelpId,
    setPending,
    setPendingRemoveMemberDialog,
    setPendingTaskBlockDialog,
    setProjectForm,
    setProjects,
    setSelectedProjectId,
    setSelectedTaskForCommentsId,
    setSettingsForm,
    setSettingsInlineError,
    setSettingsSaveState,
    setShowDefinitionOfDoneHelp,
    setSprintCompletionForm,
    setSprintForm,
    setSprintToCompleteId,
    setStatusMessage,
    setStoryAttachmentRemovingId,
    setStoryAttachmentUploading,
    setStoryCommentDraft,
    setStoryComposerActivityTab,
    setStoryComposerMode,
    setStoryDetail,
    setStoryDrawerError,
    setStoryForm,
    setStoryInlineError,
    setTaskCommentDraft,
    setTaskComments,
    setTaskDetail,
    setTaskDrawerActivityTab,
    setTaskEditForm,
    setTaskForm,
    setTimeLogInlineError,
    setTimeLogForm,
    setVelocityReport,
    setWorkspace,
    setWorkspaceLoading,
    settingsDescriptionCount,
    settingsForm,
    settingsInlineError,
    settingsSaveState,
    shouldShowCreateForm,
    shouldShowProjectLanding,
    shouldShowProjectWorkspace,
    showDefinitionOfDoneHelp,
    showProjectWorkspaceLoading,
    sprintCompletionForm,
    sprintForm,
    sprintStoriesBySprint,
    sprintToCompleteId,
    startEditMember,
    startEditSprint,
    startSprint,
    statusMessage,
    storyAttachmentInputRef,
    storyAttachmentRemovingId,
    storyAttachmentUploading,
    storyCommentDraft,
    storyComposerActivityTab,
    storyComposerMode,
    storyComposerSectionsEnabled,
    storyDescriptionCount,
    storyDetail,
    storyDrawerError,
    storyForm,
    storyInlineError,
    submitEpic,
    submitMember,
    submitMemberEdit,
    submitProject,
    submitProjectSettings,
    submitSprint,
    submitStory,
    submitStoryComment,
    submitTask,
    submitTaskComment,
    submitTaskForActiveStory,
    submitTimeLog,
    taskCommentDraft,
    taskComments,
    taskDetail,
    taskDrawerActivityTab,
    taskEditForm,
    taskForm,
    timeLogForm,
    timeLogInlineError,
    unblockTask,
    updateStoryBoardStatus,
    updateTaskPriority,
    updateTaskStatus,
    uploadStoryAttachment,
    velocityReport,
    workspace,
    workspaceLoading
  };
}

// Convenience type for the follow-up panel/overlay extraction: panels can accept the whole
// view-model as a single `vm` prop and destructure what they need, keeping prop-threading trivial.
export type ScrumWorkspaceViewModel = ReturnType<typeof useScrumWorkspace>;
