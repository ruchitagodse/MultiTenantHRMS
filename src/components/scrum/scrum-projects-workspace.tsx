'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormLabel, PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type ScrumProjectSummary = {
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

type ProjectMember = {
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

type Epic = {
  id: string;
  name: string;
  description: string | null;
  startDate: string | null;
  targetDate: string | null;
  status: string;
};

type Story = {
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
  taskCount: number;
};

type Task = {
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

type TimeLogEntry = {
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

type ActivityEntry = {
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

type TaskDetail = {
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

type VelocityReport = {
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

type BurndownReport = {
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

type Sprint = {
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

type ProjectWorkspace = {
  project: ScrumProjectSummary;
  currentMember: ProjectMember | null;
  permissions: {
    canManageBacklog: boolean;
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

type EmployeeOption = {
  id: string;
  membershipId: string | null;
  displayName: string;
  email: string;
  designation: string | null;
};

type ScrumProjectsWorkspaceProps = {
  initialProjectId?: string;
  initialTaskId?: string;
  mode?: 'list' | 'new' | 'detail' | 'settings' | 'members' | 'backlog' | 'sprints' | 'board' | 'reports' | 'task';
};
type WorkspaceMode = NonNullable<ScrumProjectsWorkspaceProps['mode']>;

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const roleOptions = ['product_owner', 'scrum_master', 'developer', 'qa', 'designer'];
const storyTypeOptions = ['user_story', 'technical_story', 'bug', 'spike'];
const priorityOptions = ['critical', 'high', 'medium', 'low'];
const taskStatusOptions = ['to_do', 'in_progress', 'in_review', 'done', 'blocked'];
const workingDayOptions = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const definitionOfDoneHelpItems = [
  'Development completed',
  'Code reviewed and approved',
  'Unit & QA testing passed',
  'No critical bugs open',
  'Documentation updated',
  'Successfully deployed on UAT',
  'Accepted by Product Owner'
];
const projectSettingsHelpCopy = {
  sprint_duration: {
    title: 'Sprint duration',
    whatIsThis:
      'This is the default sprint length used when your team creates new sprints for the project.',
    howItWorks:
      'If this is set to 2 weeks, new sprint windows and planning cadence follow that rhythm. Teams can estimate backlog slices, set realistic goals, and review progress in predictable cycles.'
  },
  story_point_scale: {
    title: 'Story point scale',
    whatIsThis:
      'This defines the estimation method your project uses for story effort.',
    howItWorks:
      'Fibonacci is better for uncertainty and complexity spread, while Linear works for simpler, more uniform work. The selected scale guides planning conversations, sprint commitment, and velocity trends throughout execution.'
  },
  hours_per_day: {
    title: 'Hours per day',
    whatIsThis:
      'This sets the default daily capacity per person for sprint planning.',
    howItWorks:
      'The project uses this value to calculate available effort and help balance workload. For example, 6 hours/day leaves room for meetings and interruptions, which makes sprint commitments more realistic during delivery.'
  }
} as const;
const projectTabs = [
  ['detail', 'Overview'],
  ['settings', 'Settings'],
  ['members', 'Members'],
  ['backlog', 'Backlog'],
  ['sprints', 'Sprints'],
  ['board', 'Board'],
  ['reports', 'Reports']
] as const;

const pageCopy: Record<ScrumProjectsWorkspaceProps['mode'] & string, { title: string; subtitle: string }> = {
  list: {
    title: 'Projects',
    subtitle: 'Choose a Scrum project, then open the focused workspace you need.'
  },
  new: {
    title: 'Create Scrum project',
    subtitle: 'Start a project with its identity, rich description, and sprint defaults.'
  },
  detail: {
    title: 'Project overview',
    subtitle: 'Review project health, active sprint progress, blockers, and quick links.'
  },
  settings: {
    title: 'Project settings',
    subtitle: 'Manage project defaults, planning rules, and archive actions.'
  },
  members: {
    title: 'Team and roles',
    subtitle: 'Manage project membership, Scrum roles, allocation, and access.'
  },
  backlog: {
    title: 'Backlog planning',
    subtitle: 'Create, estimate, prioritize, and prepare stories for sprint work.'
  },
  sprints: {
    title: 'Sprint planning',
    subtitle: 'Create, start, complete, and review sprint commitments.'
  },
  board: {
    title: 'Sprint board',
    subtitle: 'Run daily execution: tasks, status updates, blockers, and time logs.'
  },
  reports: {
    title: 'Project reports',
    subtitle: 'Review delivery health, velocity, blockers, workload, and sprint progress.'
  },
  task: {
    title: 'Task detail',
    subtitle: 'Update assignment, status, time logs, and blocker context in one place.'
  }
};

const labelize = (value?: string | null) =>
  (value ?? '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .trim() || 'Unknown';

const priorityPillClassName = (priority: string) => {
  if (priority === 'critical') {
    return 'status-pill-danger';
  }
  if (priority === 'high') {
    return 'status-pill-warning';
  }
  if (priority === 'low') {
    return 'status-pill-neutral';
  }
  return 'status-pill-brand';
};

const stripHtml = (value?: string | null) =>
  value
    ? value
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : '';

const richTextToLines = (value: string) => {
  if (!value) {
    return [];
  }

  return value
    .replace(/<\/(li|p|div|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 10);
};

const richTextToPlainText = (value: string) => {
  if (!value) {
    return '';
  }

  return value
    .replace(/<\/(li|p|div|h[1-6])>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
};

const plainTextToRichText = (value: string) => {
  const normalized = value.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '';
  }

  if (normalized.includes('<') && normalized.includes('>')) {
    return normalized;
  }

  const escapeHtml = (input: string) =>
    input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  return normalized
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');
};

type RichTextEditorProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  minHeightClassName?: string;
  disabled?: boolean;
  errorText?: string | null;
  characterCount?: number;
  maxCharacters?: number;
};

function RichTextEditor({
  label,
  value,
  onChange,
  placeholder,
  helperText = 'Add the project goal, scope, and important delivery notes. Formatting is saved with the project.',
  minHeightClassName = 'min-h-[11rem]',
  disabled = false,
  errorText = null,
  characterCount,
  maxCharacters
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const plainValue = stripHtml(value);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  const runCommand = (command: string) => {
    if (disabled) {
      return;
    }
    editorRef.current?.focus();
    document.execCommand(command, false);
    onChange(editorRef.current?.innerHTML ?? '');
  };

  const clearEditor = () => {
    if (disabled) {
      return;
    }
    if (editorRef.current) {
      editorRef.current.innerHTML = '';
    }
    onChange('');
  };

  return (
    <div className="space-y-2">
      <FormLabel>{label}</FormLabel>
      <div
        className="overflow-hidden rounded-[1.35rem] border bg-white"
        style={{ borderColor: errorText ? 'var(--danger)' : 'var(--border-strong)' }}
      >
        <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 px-3 py-2" style={{ borderColor: 'var(--border)' }}>
          {[
            ['bold', 'Bold'],
            ['italic', 'Italic'],
            ['insertUnorderedList', 'Bullets'],
            ['insertOrderedList', 'Numbered']
          ].map(([command, text]) => (
            <button
              key={command}
              className="rounded-xl border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[color:var(--brand-soft)] disabled:cursor-not-allowed disabled:opacity-50"
              type="button"
              disabled={disabled}
              onMouseDown={(event) => {
                event.preventDefault();
                runCommand(command);
              }}
            >
              {text}
            </button>
          ))}
          <button
            className="ml-auto rounded-xl px-3 py-1.5 text-xs font-semibold text-[color:var(--text-muted)] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            type="button"
            disabled={disabled}
            onMouseDown={(event) => {
              event.preventDefault();
              clearEditor();
            }}
          >
            Clear
          </button>
        </div>
        <div className="relative">
          {!plainValue ? (
            <span className="pointer-events-none absolute left-4 top-4 text-sm text-slate-400">
              {placeholder}
            </span>
          ) : null}
          <div
            ref={editorRef}
            aria-label={label}
            className={`rich-text-editor ${minHeightClassName} px-4 py-4 text-sm leading-7 text-slate-900 outline-none`}
            contentEditable={!disabled}
            onInput={(event) => onChange(event.currentTarget.innerHTML)}
            suppressContentEditableWarning
          />
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className={`text-xs leading-5 ${errorText ? 'text-[color:var(--danger)]' : 'text-[color:var(--text-muted)]'}`}>
          {errorText ?? helperText}
        </p>
        {typeof characterCount === 'number' && typeof maxCharacters === 'number' ? (
          <p className={`text-xs leading-5 ${characterCount > maxCharacters ? 'text-[color:var(--danger)]' : 'text-[color:var(--text-muted)]'}`}>
            {characterCount}/{maxCharacters}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function ScrumProjectsWorkspaceView({
  initialProjectId,
  initialTaskId,
  mode = 'list'
}: ScrumProjectsWorkspaceProps) {
  const [activeViewMode, setActiveViewMode] = useState<WorkspaceMode>(mode);
  const [activeViewTaskId, setActiveViewTaskId] = useState(initialTaskId ?? '');
  const [projects, setProjects] = useState<ScrumProjectSummary[]>([]);
  const [workspace, setWorkspace] = useState<ProjectWorkspace | null>(null);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [taskDetail, setTaskDetail] = useState<TaskDetail | null>(null);
  const [velocityReport, setVelocityReport] = useState<VelocityReport | null>(null);
  const [burndownReport, setBurndownReport] = useState<BurndownReport | null>(null);
  const [canCreateProject, setCanCreateProject] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [settingsInlineError, setSettingsInlineError] = useState<string | null>(null);
  const [storyInlineError, setStoryInlineError] = useState<string | null>(null);
  const [memberFormMessage, setMemberFormMessage] = useState<string | null>(null);
  const [memberFormMessageTone, setMemberFormMessageTone] = useState<'success' | 'warning'>('success');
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
  const [storyForm, setStoryForm] = useState({
    epicId: '',
    title: '',
    storyType: 'user_story',
    priority: 'medium',
    storyPoints: '',
    labels: '',
    assignedProjectMemberId: '',
    acceptanceCriteria: ''
  });
  const [backlogQuery, setBacklogQuery] = useState('');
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
  const [boardFilters, setBoardFilters] = useState({
    search: '',
    ownership: 'all',
    assigneeProjectMemberId: '',
    priority: 'all',
    blocked: 'all',
    due: 'all'
  });
  const memberEmployeePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveViewMode(mode);
    setActiveViewTaskId(initialTaskId ?? '');
  }, [initialProjectId, initialTaskId, mode]);

  const openProjectTab = useCallback((nextMode: Exclude<WorkspaceMode, 'list' | 'new' | 'task'>) => {
    setActiveViewMode(nextMode);
    setActiveViewTaskId('');
  }, []);

  const openTaskDetailView = useCallback((taskId: string) => {
    setActiveViewTaskId(taskId);
    setActiveViewMode('task');
  }, []);

  const effectiveMode: WorkspaceMode = mode === 'list' || mode === 'new' ? mode : activeViewMode;
  const taskDetailId = effectiveMode === 'task' ? activeViewTaskId : '';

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
  const filteredBoardTasks = useMemo(() => {
    if (!workspace) {
      return [];
    }

    const query = boardFilters.search.trim().toLowerCase();
    return workspace.tasks.filter((task) => {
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

    const query = backlogQuery.trim().toLowerCase();
    if (!query) {
      return workspace.stories;
    }

    return workspace.stories.filter((story) =>
      [
        story.storyKey,
        story.title,
        story.priority,
        story.storyType,
        ...story.labels,
        story.assignee?.displayName ?? ''
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [backlogQuery, workspace]);
  const filteredEmployees = useMemo(() => {
    const query = memberSearchQuery.trim().toLowerCase();
    if (!query) {
      return employees;
    }

    return employees.filter((employee) =>
      [employee.displayName, employee.email].join(' ').toLowerCase().includes(query)
    );
  }, [employees, memberSearchQuery]);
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
        ['to_do', 'backlog', 'sprint_ready', 'planned'].includes((story.status ?? '').toLowerCase())
      ).length;
      const inProgressCount = stories.filter((story) =>
        ['in_progress', 'in_review', 'blocked'].includes((story.status ?? '').toLowerCase())
      ).length;
      const doneCount = stories.filter((story) =>
        ['done', 'completed', 'closed'].includes((story.status ?? '').toLowerCase())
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
  const normalizedMode = effectiveMode === 'list' ? 'detail' : effectiveMode;
  const activeTabMode = normalizedMode === 'task' ? 'board' : normalizedMode;
  const currentPageCopy = pageCopy[effectiveMode];
  const settingsDescriptionCount = stripHtml(settingsForm.description).length;
  const storyDescriptionCount = richTextToPlainText(storyForm.acceptanceCriteria).length;
  const shouldShowCreateForm = effectiveMode === 'new' || (!projects.length && canCreateProject);
  const shouldShowProjectLanding = effectiveMode === 'list';
  const shouldShowProjectWorkspace = effectiveMode !== 'list' && effectiveMode !== 'new';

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
      return;
    }

    runAsync(async () => {
      setError(null);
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
        const response = await requestJson<TaskDetail>(`/api/v1/scrum/tasks/${taskId}`);
        setTaskDetail(response);
        setTaskEditForm({
          title: response.task.title,
          description: response.task.description ?? '',
          taskType: response.task.taskType ?? 'development',
          assigneeProjectMemberId: response.task.assigneeProjectMemberId ?? '',
          originalEstimateHours: String(response.task.originalEstimateHours ?? 0),
          remainingEstimateHours: String(response.task.remainingEstimateHours ?? 0),
          priority: response.task.priority,
          dueDate: response.task.dueDate?.slice(0, 10) ?? ''
        });
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load task detail');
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
    return () => window.clearTimeout(timeoutId);
  }, [loadProjects]);

  useEffect(() => {
    if (activeProjectId) {
      const timeoutId = window.setTimeout(() => {
        loadWorkspace(activeProjectId);
      }, 0);
      return () => window.clearTimeout(timeoutId);
    }
  }, [activeProjectId, loadWorkspace]);

  useEffect(() => {
    if (effectiveMode === 'task' && taskDetailId) {
      const timeoutId = window.setTimeout(() => {
        loadTaskDetail(taskDetailId);
      }, 0);
      return () => window.clearTimeout(timeoutId);
    }
  }, [effectiveMode, loadTaskDetail, taskDetailId]);

  useEffect(() => {
    if (!workspace) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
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

    return () => window.clearTimeout(timeoutId);
  }, [workspace]);

  useEffect(() => {
    if ((effectiveMode === 'reports' || effectiveMode === 'sprints') && activeProjectId && workspace) {
      const timeoutId = window.setTimeout(() => {
        loadReports(activeProjectId, workspace.activeSprint?.id ?? planningSprint?.id ?? null);
      }, 0);
      return () => window.clearTimeout(timeoutId);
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

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      setSettingsInlineError(null);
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
      }
    });
  };

  const archiveProject = () => {
    if (!activeProjectId) {
      return;
    }

    const reason = window.prompt('Why are you archiving this project?')?.trim() ?? '';
    if (!reason) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/projects/${activeProjectId}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason })
        });
        setStatusMessage('Project archived.');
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
        setMemberFormMessageTone('warning');
        setMemberFormMessage(submitError instanceof Error ? submitError.message : 'Unable to save project member');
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

    const reason = window.prompt('Why are you removing this member?')?.trim() ?? '';
    if (!reason) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/project-members/${memberId}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason })
        });
        setStatusMessage('Project member removed.');
        if (editingMemberId === memberId) {
          cancelEditMember();
        }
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
          description: storyForm.acceptanceCriteria,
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
        setStoryComposerMode('create');
        setStoryInlineError(null);
        setStoryForm({
          epicId: '',
          title: '',
          storyType: 'user_story',
          priority: 'medium',
          storyPoints: '',
          labels: '',
          assignedProjectMemberId: '',
          acceptanceCriteria: ''
        });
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
    setStoryComposerMode('edit');
    setIsStoryComposerOpen(true);
    setStoryInlineError(null);
    setEditingStoryId(story.id);
    setStoryForm({
      epicId: story.epicId ?? '',
      title: story.title,
      storyType: story.storyType,
      priority: story.priority,
      storyPoints: story.storyPoints ? String(story.storyPoints) : '',
      labels: story.labels.join(', '),
      assignedProjectMemberId: story.assignedProjectMemberId ?? '',
      acceptanceCriteria:
        (story.description ? plainTextToRichText(story.description) : '') ||
        story.acceptanceCriteria.map((criteria) => `<p>${criteria}</p>`).join('')
    });
    setStatusMessage(null);
    setError(null);
  };

  const cancelStoryEdit = () => {
    setEditingStoryId(null);
    setIsStoryComposerOpen(false);
    setStoryComposerMode('create');
    setStoryInlineError(null);
    setStoryForm({
      epicId: '',
      title: '',
      storyType: 'user_story',
      priority: 'medium',
      storyPoints: '',
      labels: '',
      assignedProjectMemberId: '',
      acceptanceCriteria: ''
    });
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

  const estimateStory = (story: Story) => {
    setStoryComposerMode('estimate');
    setIsStoryComposerOpen(true);
    setStoryInlineError(null);
    setEditingStoryId(story.id);
    setStoryForm({
      epicId: story.epicId ?? '',
      title: story.title,
      storyType: story.storyType,
      priority: story.priority,
      storyPoints: story.storyPoints ? String(story.storyPoints) : '',
      labels: story.labels.join(', '),
      assignedProjectMemberId: story.assignedProjectMemberId ?? '',
      acceptanceCriteria:
        (story.description ? plainTextToRichText(story.description) : '') ||
        story.acceptanceCriteria.map((criteria) => `<p>${criteria}</p>`).join('')
    });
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
    if (!planningSprint) {
      setError('Create a sprint before moving stories.');
      return;
    }

    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/stories/${storyId}/move-to-sprint`, {
          method: 'POST',
          body: JSON.stringify({ sprintId: planningSprint.id })
        });
        loadWorkspace(activeProjectId);
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to move story');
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

  const updateTaskStatus = (taskId: string, status: string) => {
    const blockerDescription =
      status === 'blocked'
        ? window.prompt('What is blocking this task?') ?? ''
        : null;

    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskId}/status`, {
          method: 'POST',
          body: JSON.stringify({ status, blockerDescription })
        });
        setStatusMessage('Task status updated.');
        loadWorkspace(activeProjectId);
        if (effectiveMode === 'task' && taskDetailId === taskId) {
          loadTaskDetail(taskId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to update task');
      }
    });
  };

  const submitTimeLog = (taskIdOverride?: string) => {
    const taskId = taskIdOverride ?? timeLogForm.taskId;
    if (!taskId) {
      setError('Choose a task before logging time.');
      return;
    }

    runAsync(async () => {
      setError(null);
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
        if (effectiveMode === 'task' && taskDetailId) {
          loadTaskDetail(taskDetailId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to log time');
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

  const completeSprint = (sprintId?: string) => {
    const targetSprintId = sprintId ?? workspace?.activeSprint?.id ?? null;
    if (!targetSprintId) {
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
    if (targetSprint.status !== 'active') {
      setError('Only active sprints can be completed.');
      return;
    }
    const sprintStories = workspace.stories.filter((story) => story.sprintId === targetSprintId);
    const unfinishedStories = sprintStories.filter(
      (story) => !['done', 'completed', 'closed'].includes((story.status ?? '').toLowerCase())
    );
    if (
      unfinishedStories.length > 0 &&
      sprintCompletionForm.incompleteAction === 'move_to_sprint' &&
      !sprintCompletionForm.targetSprintId
    ) {
      setError('Choose a target sprint for unfinished stories before completing this sprint.');
      return;
    }
    if (sprintCompletionForm.targetSprintId === targetSprintId) {
      setError('Target sprint for unfinished stories cannot be the same sprint.');
      return;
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
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to complete sprint');
      }
    });
  };

  const saveTaskDetail = () => {
    if (!taskDetail || !taskDetailId || !activeProjectId) {
      return;
    }

    runAsync(async () => {
      setError(null);
      setStatusMessage(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskDetailId}`, {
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
        loadTaskDetail(taskDetailId);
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
        if (effectiveMode === 'task' && taskDetailId === taskId) {
          loadTaskDetail(taskId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to assign task');
      }
    });
  };

  const blockTask = (taskId: string) => {
    const blockerDescription = window.prompt('What is blocking this task?')?.trim() ?? '';
    if (!blockerDescription) {
      return;
    }

    runAsync(async () => {
      setError(null);
      try {
        await requestJson(`/api/v1/scrum/tasks/${taskId}/block`, {
          method: 'POST',
          body: JSON.stringify({ blockerDescription })
        });
        setStatusMessage('Task marked blocked.');
        loadWorkspace(activeProjectId);
        if (effectiveMode === 'task' && taskDetailId === taskId) {
          loadTaskDetail(taskId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to block task');
      }
    });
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
        if (effectiveMode === 'task' && taskDetailId === taskId) {
          loadTaskDetail(taskId);
        }
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : 'Unable to unblock task');
      }
    });
  };

  return (
    <div className="space-y-6">
      {!shouldShowProjectWorkspace ? (
        <PageHeader
          label="Scrum"
          title={currentPageCopy.title}
          subtitle={currentPageCopy.subtitle}
          actions={
            canCreateProject && mode !== 'new' ? (
              <Link className="btn-primary" href="/ess/projects/new">
                New project
              </Link>
            ) : null
          }
        />
      ) : null}

      {error ? <div className="status-pill-warning">{error}</div> : null}
      {statusMessage ? <div className="status-pill-success">{statusMessage}</div> : null}

      {shouldShowCreateForm ? (
        <SectionCard
          title="Create Scrum project"
          description="Reporting managers and tenant admins can start v1 projects. The creator is added as Scrum Master when they have an employee record."
        >
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="space-y-5 rounded-[1.5rem] border bg-slate-50/70 p-5" style={{ borderColor: 'var(--border)' }}>
              <div>
                <p className="section-label">Project identity</p>
                <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                  Keep the key short because it becomes the prefix for stories and tasks.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
                <label className="space-y-2 text-sm font-medium">
                  <FormLabel required>Project key</FormLabel>
                  <input
                    className="input-field uppercase tracking-[0.16em]"
                    value={projectForm.projectKey}
                    onChange={(event) =>
                      setProjectForm((current) => ({
                        ...current,
                        projectKey: event.target.value.toUpperCase()
                      }))
                    }
                    placeholder="HRMS"
                  />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  <FormLabel required>Name</FormLabel>
                  <input
                    className="input-field"
                    value={projectForm.name}
                    onChange={(event) =>
                      setProjectForm((current) => ({ ...current, name: event.target.value }))
                    }
                    placeholder="HRMS mobile app"
                  />
                </label>
              </div>
              <RichTextEditor
                label="Description"
                value={projectForm.description}
                onChange={(description) =>
                  setProjectForm((current) => ({ ...current, description }))
                }
                placeholder="Example: Build the HRMS mobile experience for attendance, leave, payroll slips, and employee self-service."
              />
            </div>

            <aside className="space-y-5 rounded-[1.5rem] border bg-white p-5" style={{ borderColor: 'var(--border)' }}>
              <div>
                <p className="section-label">Sprint defaults</p>
                <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                  These values become the project planning defaults. We can tune them later from project settings.
                </p>
              </div>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel>Sprint duration</FormLabel>
                <select
                  className="input-field"
                  value={projectForm.sprintDurationWeeks}
                  onChange={(event) =>
                    setProjectForm((current) => ({
                      ...current,
                      sprintDurationWeeks: Number(event.target.value)
                    }))
                  }
                >
                  {[1, 2, 3, 4].map((weeks) => (
                    <option key={weeks} value={weeks}>
                      {weeks} week{weeks === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel>Story point scale</FormLabel>
                <select
                  className="input-field"
                  value={projectForm.storyPointScale}
                  onChange={(event) =>
                    setProjectForm((current) => ({
                      ...current,
                      storyPointScale: event.target.value
                    }))
                  }
                >
                  <option value="fibonacci">Fibonacci</option>
                  <option value="linear">Linear</option>
                  <option value="tshirt">T-shirt size</option>
                </select>
              </label>
              <label className="space-y-2 text-sm font-medium">
                <FormLabel>Hours per day</FormLabel>
                <input
                  className="input-field"
                  min={1}
                  max={24}
                  type="number"
                  value={projectForm.defaultHoursPerDay}
                  onChange={(event) =>
                    setProjectForm((current) => ({
                      ...current,
                      defaultHoursPerDay: Number(event.target.value)
                    }))
                  }
                />
              </label>
              <div className="rounded-2xl bg-[color:var(--brand-soft)] p-4 text-sm leading-6 text-[color:var(--brand-deep)]">
                Creator will be added as Scrum Master when their employee record is available.
              </div>
              <button
                className="btn-primary w-full"
                type="button"
                disabled={pending}
                onClick={submitProject}
              >
                {pending ? 'Saving...' : 'Create project'}
              </button>
            </aside>
          </div>
        </SectionCard>
      ) : null}

      {shouldShowProjectLanding ? (
        <SectionCard
          title="My projects"
          description="Pick a project first. Each card opens a dedicated project workspace with its own left-side tabs."
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <Link
                key={project.id}
                className="group rounded-[1.5rem] border bg-white p-5 transition hover:-translate-y-0.5 hover:border-[color:var(--brand)] hover:shadow-[var(--shadow-md)]"
                href={`/ess/projects/${project.id}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="section-label">{project.projectKey}</p>
                    <h3 className="mt-2 text-lg font-semibold text-slate-900 group-hover:text-[color:var(--brand-deep)]">
                      {project.name}
                    </h3>
                  </div>
                  <span className="status-pill-brand">{labelize(project.status)}</span>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-xl font-semibold text-slate-900">{project.counts.members ?? 0}</p>
                    <p className="text-xs text-[color:var(--text-muted)]">Members</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-xl font-semibold text-slate-900">{project.counts.stories ?? 0}</p>
                    <p className="text-xs text-[color:var(--text-muted)]">Stories</p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-xl font-semibold text-slate-900">{project.counts.tasks ?? 0}</p>
                    <p className="text-xs text-[color:var(--text-muted)]">Tasks</p>
                  </div>
                </div>
                <p className="mt-5 text-sm font-semibold text-[color:var(--brand-deep)]">
                  Open workspace
                </p>
              </Link>
            ))}
            {!projects.length ? (
              <p className="text-sm text-[color:var(--text-muted)] md:col-span-2 xl:col-span-3">
                No Scrum projects are assigned yet.
              </p>
            ) : null}
          </div>
        </SectionCard>
      ) : null}

      {shouldShowProjectWorkspace ? (
        workspace ? (
          <div className="space-y-6">
            <div className="surface-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-3xl">
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                    {workspace.project.projectKey} / {workspace.project.name}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link className="btn-secondary" href="/ess/projects">
                    Back to projects
                  </Link>
                </div>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[18rem_minmax(0,1fr)]">
              <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
                <div className="surface-card p-6">
                  <div className="space-y-2">
                    {projectTabs.map(([tabMode, label]) => (
                      <button
                        key={tabMode}
                        className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
                          activeTabMode === tabMode
                            ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                            : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:bg-slate-50'
                        }`}
                        type="button"
                        onClick={() =>
                          openProjectTab(tabMode as Exclude<WorkspaceMode, 'list' | 'new' | 'task'>)
                        }
                      >
                        <span className="pr-3">{label}</span>
                        <span aria-hidden="true" className="ml-3 shrink-0">&gt;</span>
                      </button>
                    ))}
                  </div>
                </div>
              </aside>

              <div className="space-y-6">
              {normalizedMode === 'detail' ? (
                <>
                  <div className="grid gap-4 md:grid-cols-4">
                    <StatCard label="Stories" value={workspace.dashboard.totalStories} hint="Total project stories" />
                    <StatCard label="Tasks" value={workspace.dashboard.totalTasks} hint="Total project tasks" />
                    <StatCard label="Blocked" value={workspace.dashboard.blockedTasks} hint="Tasks needing help" tone="warning" />
                    <StatCard label="Points" value={`${workspace.dashboard.completedPoints}/${workspace.dashboard.committedPoints}`} hint="Completed vs committed" tone="success" />
                  </div>
                  <div className="grid gap-6 lg:grid-cols-3">
                    <SectionCard title="Active sprint" description="Current sprint health and commitment.">
                      {workspace.activeSprint ? (
                        <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
                          <p className="text-base font-semibold text-slate-900">{workspace.activeSprint.name}</p>
                          <p>{workspace.activeSprint.goal || 'No sprint goal recorded yet.'}</p>
                          <p>
                            {workspace.activeSprint.startDate.slice(0, 10)} to {workspace.activeSprint.endDate.slice(0, 10)}
                          </p>
                          <p>
                            {workspace.activeSprint.completedPoints}/{workspace.activeSprint.committedPoints} points completed
                          </p>
                        </div>
                      ) : (
                        <p className="text-sm text-[color:var(--text-muted)]">
                          No active sprint yet. Open Sprints to create one.
                        </p>
                      )}
                    </SectionCard>
                    <SectionCard title="Attention needed" description="Fast signals for managers and team leads.">
                      <div className="space-y-3">
                        <p className="text-3xl font-semibold text-slate-900">{workspace.dashboard.blockedTasks}</p>
                        <p className="text-sm text-[color:var(--text-muted)]">Blocked tasks need review.</p>
                        <button className="btn-secondary w-full" type="button" onClick={() => openProjectTab('board')}>
                          Open board
                        </button>
                      </div>
                    </SectionCard>
                    <SectionCard title="Team setup" description="Project roles and access summary.">
                      <div className="space-y-3">
                        <p className="text-3xl font-semibold text-slate-900">{workspace.members.length}</p>
                        <p className="text-sm text-[color:var(--text-muted)]">Members assigned to this project.</p>
                        <button className="btn-secondary w-full" type="button" onClick={() => openProjectTab('members')}>
                          Open members
                        </button>
                      </div>
                    </SectionCard>
                  </div>
                </>
              ) : null}

            {normalizedMode === 'settings' && workspace.permissions.canManageSettings ? (
              <SectionCard title="Project settings" description="Update planning defaults and governance-friendly project details.">
                <div className="space-y-5 rounded-[1.5rem] border bg-slate-50/70 p-5" style={{ borderColor: 'var(--border)' }}>
                  <div className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
                    <label className="space-y-2 text-sm font-medium">
                      <FormLabel>Project key</FormLabel>
                      <input className="input-field bg-slate-100" value={workspace.project.projectKey} disabled />
                    </label>
                    <label className="space-y-2 text-sm font-medium">
                      <FormLabel required>Name</FormLabel>
                      <input
                        className="input-field"
                        value={settingsForm.name}
                        onChange={(event) =>
                          setSettingsForm((current) => ({ ...current, name: event.target.value }))
                        }
                        placeholder="Project name"
                      />
                    </label>
                  </div>
                  <RichTextEditor
                    label="Description"
                    value={settingsForm.description}
                    onChange={(description) => {
                      setSettingsInlineError(null);
                      setSettingsForm((current) => ({ ...current, description }));
                    }}
                    placeholder="Describe the product scope, team mission, and planning notes."
                    helperText="Saved with the project for internal context."
                    errorText={settingsInlineError}
                    characterCount={settingsDescriptionCount}
                    maxCharacters={2000}
                  />
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="space-y-2 text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <FormLabel>Sprint duration</FormLabel>
                        <button
                          type="button"
                          title="Sprint duration"
                          aria-label="Open Sprint duration help"
                          onClick={() => setActiveProjectSettingHelp('sprint_duration')}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)] focus:ring-offset-2"
                        >
                          ?
                        </button>
                      </div>
                      <select
                        className="input-field"
                        value={settingsForm.sprintDurationWeeks}
                        onChange={(event) =>
                          setSettingsForm((current) => ({
                            ...current,
                            sprintDurationWeeks: Number(event.target.value)
                          }))
                        }
                      >
                        {[1, 2, 3, 4].map((weeks) => (
                          <option key={weeks} value={weeks}>
                            {weeks} week{weeks === 1 ? '' : 's'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2 text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <FormLabel>Story point scale</FormLabel>
                        <button
                          type="button"
                          title="Story point scale"
                          aria-label="Open Story point scale help"
                          onClick={() => setActiveProjectSettingHelp('story_point_scale')}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)] focus:ring-offset-2"
                        >
                          ?
                        </button>
                      </div>
                      <select
                        className="input-field"
                        value={settingsForm.storyPointScale}
                        onChange={(event) =>
                          setSettingsForm((current) => ({
                            ...current,
                            storyPointScale: event.target.value
                          }))
                        }
                      >
                        <option value="fibonacci">Fibonacci</option>
                        <option value="linear">Linear</option>
                      </select>
                    </div>
                    <div className="space-y-2 text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <FormLabel>Hours per day</FormLabel>
                        <button
                          type="button"
                          title="Hours per day"
                          aria-label="Open Hours per day help"
                          onClick={() => setActiveProjectSettingHelp('hours_per_day')}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)] focus:ring-offset-2"
                        >
                          ?
                        </button>
                      </div>
                      <input
                        className="input-field"
                        type="number"
                        min={1}
                        max={24}
                        value={settingsForm.defaultHoursPerDay}
                        onChange={(event) =>
                          setSettingsForm((current) => ({
                            ...current,
                            defaultHoursPerDay: Number(event.target.value)
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="space-y-2 text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <FormLabel>Definition of done</FormLabel>
                        <button
                          type="button"
                          title="Definition of done"
                          aria-label="Open Definition of done help"
                          onClick={() => setShowDefinitionOfDoneHelp(true)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)] focus:ring-offset-2"
                        >
                          ?
                        </button>
                      </div>
                      <textarea
                        aria-label="Definition of done"
                        className="input-field min-h-40"
                        value={settingsForm.definitionOfDone}
                        onChange={(event) =>
                          setSettingsForm((current) => ({
                            ...current,
                            definitionOfDone: event.target.value
                          }))
                        }
                        placeholder="One item per line"
                      />
                    </div>
                    <div className="space-y-2 text-sm font-medium">
                      <FormLabel>Working days</FormLabel>
                      <div className="grid gap-3 rounded-[1.35rem] border bg-white p-4 sm:grid-cols-2" style={{ borderColor: 'var(--border-strong)' }}>
                        {workingDayOptions.map((day) => {
                          const checked = settingsForm.workingDays.includes(day);
                          return (
                            <label key={day} className="flex items-center gap-3 rounded-xl px-2 py-2 text-sm text-slate-700">
                              <input
                                checked={checked}
                                type="checkbox"
                                onChange={(event) =>
                                  setSettingsForm((current) => ({
                                    ...current,
                                    workingDays: event.target.checked
                                      ? [...current.workingDays, day]
                                      : current.workingDays.filter((value) => value !== day)
                                  }))
                                }
                              />
                              <span>{labelize(day)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-sm leading-6 text-[color:var(--text-muted)]">
                      Project settings apply to future sprint planning and backlog work.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {workspace.permissions.canArchive ? (
                        <button className="btn-secondary" type="button" onClick={archiveProject}>
                          Archive project
                        </button>
                      ) : null}
                      <button className="btn-primary min-w-40" type="button" disabled={pending} onClick={submitProjectSettings}>
                        {pending ? 'Saving...' : 'Save settings'}
                      </button>
                    </div>
                  </div>
                </div>
              </SectionCard>
            ) : null}

            {normalizedMode === 'settings' && !workspace.permissions.canManageSettings ? (
              <SectionCard title="Project settings" description="You can view project defaults, but cannot change them.">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="surface-panel p-4">
                    <p className="section-label">Planning defaults</p>
                    <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                      {workspace.project.sprintDurationWeeks} week sprint / {labelize(workspace.project.storyPointScale ?? 'fibonacci')} points / {workspace.project.defaultHoursPerDay} hours per day
                    </p>
                  </div>
                  <div className="surface-panel p-4">
                    <p className="section-label">Working days</p>
                    <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                      {(workspace.project.workingDays ?? []).map(labelize).join(', ') || 'Not configured'}
                    </p>
                  </div>
                </div>
              </SectionCard>
            ) : null}

            {normalizedMode === 'members' && workspace.permissions.canManageMembers ? (
              <SectionCard title="Team and roles" description="Add employees, adjust Scrum roles, and remove access when needed.">
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_12rem_auto]">
                  <div className="relative" ref={memberEmployeePickerRef}>
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={isMemberEmployeePickerOpen}
                      onClick={() => setIsMemberEmployeePickerOpen((current) => !current)}
                      className="input-field flex w-full items-center justify-between text-left"
                    >
                      <span className="truncate">{selectedMemberEmployeeLabel}</span>
                      <span aria-hidden="true" className="ml-3 shrink-0 text-xs text-[color:var(--text-muted)]">
                        {isMemberEmployeePickerOpen ? '▲' : '▼'}
                      </span>
                    </button>
                    {isMemberEmployeePickerOpen ? (
                      <div className="absolute z-40 mt-2 w-full rounded-[1.1rem] border bg-white p-3 shadow-[0_16px_40px_rgba(15,23,42,0.12)]" style={{ borderColor: 'var(--border)' }}>
                        <input
                          autoFocus
                          className="input-field"
                          value={memberSearchQuery}
                          onChange={(event) => setMemberSearchQuery(event.target.value)}
                          placeholder="Search employee by name or email"
                          aria-label="Search employee in dropdown"
                        />
                        <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border" style={{ borderColor: 'var(--border)' }}>
                          {filteredEmployees.length ? (
                            filteredEmployees.map((employee) => (
                              <button
                                key={employee.id}
                                type="button"
                                onClick={() => {
                                  setMemberForm((current) => ({ ...current, employeeId: employee.id }));
                                  setMemberFormMessage(null);
                                  setIsMemberEmployeePickerOpen(false);
                                }}
                                className={`block w-full px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                                  memberForm.employeeId === employee.id ? 'bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]' : 'text-slate-700'
                                }`}
                              >
                                {employee.displayName} / {employee.email}
                              </button>
                            ))
                          ) : (
                            <p className="px-3 py-3 text-sm text-[color:var(--text-muted)]">No employees found.</p>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                  <select
                    className="input-field"
                    value={memberForm.role}
                    onChange={(event) => {
                      setMemberFormMessage(null);
                      setMemberForm((current) => ({ ...current, role: event.target.value }));
                    }}
                  >
                    {roleOptions.map((role) => (
                      <option key={role} value={role}>
                        {labelize(role)}
                      </option>
                    ))}
                  </select>
                  <button className="btn-primary" type="button" onClick={submitMember}>
                    Add member
                  </button>
                </div>
                {memberFormMessage ? (
                  <div className={memberFormMessageTone === 'success' ? 'status-pill-success mt-3' : 'status-pill-warning mt-3'}>
                    {memberFormMessage}
                  </div>
                ) : null}
                <div className="mt-5 grid gap-3 md:grid-cols-2">
                  {workspace.members.map((member) => (
                    <div key={member.id} className="surface-panel p-4">
                      {editingMemberId === member.id ? (
                        <div className="space-y-3">
                          <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                          <select
                            className="input-field"
                            value={memberEditForm.role}
                            onChange={(event) =>
                              setMemberEditForm((current) => ({ ...current, role: event.target.value }))
                            }
                          >
                            {roleOptions.map((role) => (
                              <option key={role} value={role}>
                                {labelize(role)}
                              </option>
                            ))}
                          </select>
                          <div className="grid gap-3 md:grid-cols-2">
                            <input
                              className="input-field"
                              type="number"
                              min={1}
                              max={100}
                              value={memberEditForm.allocationPercent}
                              onChange={(event) =>
                                setMemberEditForm((current) => ({
                                  ...current,
                                  allocationPercent: Number(event.target.value)
                                }))
                              }
                            />
                            <input
                              className="input-field"
                              type="number"
                              min={1}
                              max={24}
                              value={memberEditForm.hoursPerDay}
                              onChange={(event) =>
                                setMemberEditForm((current) => ({
                                  ...current,
                                  hoursPerDay: Number(event.target.value)
                                }))
                              }
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button className="btn-primary" type="button" onClick={submitMemberEdit}>
                              Save
                            </button>
                            <button className="btn-secondary" type="button" onClick={cancelEditMember}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                            <p className="text-sm text-[color:var(--text-muted)]">
                              {labelize(member.role)} / {member.allocationPercent}% allocation / {member.hoursPerDay}h per day
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button className="btn-secondary" type="button" onClick={() => startEditMember(member)}>
                              Edit
                            </button>
                            <button className="btn-secondary" type="button" onClick={() => removeMember(member.id)}>
                              Remove
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </SectionCard>
            ) : null}

            {normalizedMode === 'members' && !workspace.permissions.canManageMembers ? (
              <SectionCard title="Team and roles" description="You can view project members, but cannot change access.">
                <div className="grid gap-3 md:grid-cols-2">
                  {workspace.members.map((member) => (
                    <div key={member.id} className="surface-panel p-4">
                      <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {labelize(member.role)} / {member.allocationPercent}% allocation
                      </p>
                    </div>
                  ))}
                </div>
              </SectionCard>
            ) : null}

            {normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
              <SectionCard
                title="Backlog"
                description="Create stories and epics only when needed, while keeping backlog review compact."
              >
                <></>
              </SectionCard>
            ) : null}

            {normalizedMode === 'backlog' && !workspace.permissions.canManageBacklog ? (
              <SectionCard title="Backlog" description="You can view stories, but cannot change backlog planning.">
                <p className="text-sm text-[color:var(--text-muted)]">
                  Ask the Product Owner or Scrum Master if a story needs to be added or reprioritized.
                </p>
              </SectionCard>
            ) : null}

            {normalizedMode === 'backlog' &&
            workspace.permissions.canManageBacklog &&
            (isStoryComposerOpen || isEpicComposerOpen) ? (
              <>
                <button
                  type="button"
                  aria-label="Close backlog drawer"
                  className="app-drawer-backdrop"
                  onClick={() => {
                    if (isStoryComposerOpen) {
                      cancelStoryEdit();
                    } else {
                      cancelEpicEdit();
                    }
                  }}
                />
                <aside className="app-drawer-panel">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                        {isStoryComposerOpen
                          ? storyComposerMode === 'estimate'
                            ? 'Update story points'
                            : editingStoryId
                              ? 'Edit story'
                              : 'Add story'
                          : editingEpicId
                            ? 'Edit epic'
                            : 'Add epic'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary !px-4 !py-2"
                      onClick={() => {
                        if (isStoryComposerOpen) {
                          cancelStoryEdit();
                        } else {
                          cancelEpicEdit();
                        }
                      }}
                    >
                      Close
                    </button>
                  </div>

                  {isEpicComposerOpen ? (
                    <div className="mt-8 space-y-5">
                      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_11rem_11rem]">
                        <input
                          className="input-field"
                          value={epicForm.name}
                          onChange={(event) =>
                            setEpicForm((current) => ({ ...current, name: event.target.value }))
                          }
                          placeholder="Epic name"
                        />
                        <input
                          className="input-field"
                          value={epicForm.description}
                          onChange={(event) =>
                            setEpicForm((current) => ({ ...current, description: event.target.value }))
                          }
                          placeholder="Epic description"
                        />
                        <input
                          className="input-field"
                          type="date"
                          value={epicForm.startDate}
                          onChange={(event) =>
                            setEpicForm((current) => ({ ...current, startDate: event.target.value }))
                          }
                        />
                        <input
                          className="input-field"
                          type="date"
                          value={epicForm.targetDate}
                          onChange={(event) =>
                            setEpicForm((current) => ({ ...current, targetDate: event.target.value }))
                          }
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <button className="btn-primary" type="button" disabled={pending} onClick={submitEpic}>
                          {pending ? 'Saving...' : editingEpicId ? 'Update epic' : 'Add epic'}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {isStoryComposerOpen ? (
                    <div className="mt-8 space-y-5">
                      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_12rem_11rem_8rem]">
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Epic</FormLabel>
                          <select
                            className="input-field"
                            value={storyForm.epicId}
                            onChange={(event) =>
                              setStoryForm((current) => ({ ...current, epicId: event.target.value }))
                            }
                          >
                            <option value="">No epic</option>
                            {workspace.epics.map((epic) => (
                              <option key={epic.id} value={epic.id}>
                                {epic.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Story type</FormLabel>
                          <select
                            className="input-field"
                            value={storyForm.storyType}
                            onChange={(event) =>
                              setStoryForm((current) => ({ ...current, storyType: event.target.value }))
                            }
                          >
                            {storyTypeOptions.map((storyType) => (
                              <option key={storyType} value={storyType}>
                                {labelize(storyType)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Assignee</FormLabel>
                          <select
                            className="input-field"
                            value={storyForm.assignedProjectMemberId}
                            onChange={(event) =>
                              setStoryForm((current) => ({
                                ...current,
                                assignedProjectMemberId: event.target.value
                              }))
                            }
                          >
                            <option value="">Unassigned</option>
                            {workspace.members.map((member) => (
                              <option key={member.id} value={member.id}>
                                {member.employee.displayName}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Points</FormLabel>
                          <input
                            className="input-field"
                            value={storyForm.storyPoints}
                            onChange={(event) =>
                              setStoryForm((current) => ({ ...current, storyPoints: event.target.value }))
                            }
                            placeholder="3"
                          />
                        </label>
                      </div>
                      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_11rem]">
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel required>Story title</FormLabel>
                          <input
                            className="input-field"
                            value={storyForm.title}
                            onChange={(event) =>
                              setStoryForm((current) => ({ ...current, title: event.target.value }))
                            }
                            placeholder="As an employee, I can apply for leave from mobile"
                          />
                        </label>
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Priority</FormLabel>
                          <select
                            className="input-field"
                            value={storyForm.priority}
                            onChange={(event) =>
                              setStoryForm((current) => ({ ...current, priority: event.target.value }))
                            }
                          >
                            {priorityOptions.map((priority) => (
                              <option key={priority} value={priority}>
                                {labelize(priority)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Labels</FormLabel>
                          <input
                            className="input-field"
                            value={storyForm.labels}
                            onChange={(event) =>
                              setStoryForm((current) => ({ ...current, labels: event.target.value }))
                            }
                            placeholder="mobile, leave, approval"
                          />
                        </label>
                      </div>
                      <RichTextEditor
                        label="Acceptance criteria / story details"
                        value={storyForm.acceptanceCriteria}
                        onChange={(acceptanceCriteria) => {
                          setStoryInlineError(null);
                          setStoryForm((current) => ({ ...current, acceptanceCriteria }));
                        }}
                        placeholder="Example: Employee can select leave type, dates are validated, manager receives request, and balance is shown before submit."
                        helperText="Use bullets or numbered points. The first 10 clear lines become acceptance criteria for sprint readiness."
                        minHeightClassName="min-h-[12rem]"
                        errorText={storyInlineError}
                        characterCount={storyDescriptionCount}
                        maxCharacters={5000}
                      />
                      <div className="flex justify-end">
                        <button className="btn-primary min-w-40" type="button" disabled={pending} onClick={submitStory}>
                          {pending
                            ? 'Saving...'
                            : storyComposerMode === 'estimate'
                              ? 'Update story points'
                              : editingStoryId
                                ? 'Update story'
                                : 'Add story'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </aside>
              </>
            ) : null}

            {normalizedMode === 'sprints' && workspace.permissions.canManageSprints ? (
              <SectionCard
                title="Sprint planning"
                description="Plan sprints and commit ready backlog items."
                actions={
                  <button
                    className="btn-primary"
                    type="button"
                    onClick={() => {
                      setEditingSprintId('__new__');
                      setSprintForm({ goal: '', startDate: '', endDate: '' });
                    }}
                  >
                    Add sprint
                  </button>
                }
              >
                {planningSprint ? (
                  <div className="mt-5 rounded-[1.5rem] border bg-white p-5" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="section-label">
                          {planningSprint.status === 'active' ? 'Active sprint' : 'Next planned sprint'}
                        </p>
                        <h3 className="mt-2 text-lg font-semibold text-slate-900">
                          {planningSprint.name}
                        </h3>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          {stripHtml(planningSprint.goal) || 'No goal recorded.'}
                        </p>
                        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                          {planningSprint.startDate.slice(0, 10)} to {planningSprint.endDate.slice(0, 10)} / {labelize(planningSprint.status)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {planningSprint.status === 'planned' ? (
                          <>
                            <button className="btn-secondary" type="button" onClick={() => startEditSprint(planningSprint)}>
                              Edit sprint
                            </button>
                            <button className="btn-secondary" type="button" onClick={() => startSprint()}>
                              Start sprint
                            </button>
                          </>
                        ) : null}
                        {planningSprint.status === 'active' ? (
                          <>
                            <button className="btn-secondary" type="button" onClick={() => startEditSprint(planningSprint)}>
                              Edit sprint
                            </button>
                            <button className="btn-secondary" type="button" onClick={() => completeSprint()}>
                              Complete sprint
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                    {planningSprint.status === 'active' ? (
                      <div className="mt-5 grid gap-4 rounded-[1.25rem] border bg-slate-50/80 p-4 lg:grid-cols-[minmax(0,1fr)_16rem_auto]" style={{ borderColor: 'var(--border)' }}>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">When this sprint completes</p>
                          <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                            Choose what should happen to unfinished stories before you close the sprint.
                          </p>
                        </div>
                        <div className="grid gap-3">
                          <select
                            className="input-field"
                            value={sprintCompletionForm.incompleteAction}
                            onChange={(event) =>
                              setSprintCompletionForm((current) => ({
                                ...current,
                                incompleteAction: event.target.value
                              }))
                            }
                          >
                            <option value="move_to_backlog">Move unfinished work to backlog</option>
                            <option value="move_to_sprint">Move unfinished work to another sprint</option>
                          </select>
                          {sprintCompletionForm.incompleteAction === 'move_to_sprint' ? (
                            <select
                              className="input-field"
                              value={sprintCompletionForm.targetSprintId}
                              onChange={(event) =>
                                setSprintCompletionForm((current) => ({
                                  ...current,
                                  targetSprintId: event.target.value
                                }))
                              }
                            >
                              <option value="">Choose target sprint</option>
                              {workspace.sprints
                                .filter((sprint) => sprint.id !== planningSprint.id && sprint.status !== 'completed')
                                .map((sprint) => (
                                  <option key={sprint.id} value={sprint.id}>
                                    {sprint.name} / {labelize(sprint.status)}
                                  </option>
                                ))}
                            </select>
                          ) : null}
                        </div>
                        <button className="btn-primary self-start" type="button" onClick={() => completeSprint()}>
                          Complete sprint
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {burndownReport ? (
                  <div className="mt-5 grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
                    <div className="surface-panel p-4">
                      <p className="section-label">Sprint forecast</p>
                      <div className="mt-4 space-y-3 text-sm text-[color:var(--text-muted)]">
                        <p>
                          Committed: <span className="font-semibold text-slate-900">{burndownReport.burndown.committedPoints}</span>
                        </p>
                        <p>
                          Burned: <span className="font-semibold text-slate-900">{burndownReport.burndown.completedPoints}</span>
                        </p>
                        <p>
                          Remaining: <span className="font-semibold text-slate-900">
                            {Math.max(0, burndownReport.burndown.committedPoints - burndownReport.burndown.completedPoints)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="surface-panel overflow-x-auto p-4">
                      <p className="section-label">Burndown trend</p>
                      <div className="mt-4 min-w-[32rem] space-y-2">
                        {burndownReport.burndown.points.map((point) => (
                          <div key={point.date} className="grid grid-cols-[8rem_1fr_1fr] items-center gap-3 text-sm">
                            <span className="text-[color:var(--text-muted)]">{point.date}</span>
                            <div className="rounded-full bg-slate-100 px-3 py-2 text-slate-700">
                              Ideal: {point.idealRemaining}
                            </div>
                            <div className="rounded-full bg-[color:var(--brand-soft)] px-3 py-2 text-[color:var(--brand-deep)]">
                              Actual: {point.actualRemaining}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
                {workspace.sprints.length ? (
                  <div className="mt-5 space-y-3">
                    <p className="section-label">Sprint board view</p>
                    {sprintStoriesBySprint.map(({ sprint, stories, toDoCount, inProgressCount, doneCount }) => (
                      <div
                        key={sprint.id}
                        className="surface-panel space-y-3 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {sprint.name} ({stories.length} work items)
                            </p>
                            <p className="text-sm text-[color:var(--text-muted)]">
                              Start: {sprint.startDate.slice(0, 10)} / End: {sprint.endDate.slice(0, 10)} / {labelize(sprint.status)}
                            </p>
                            <p className="text-sm text-[color:var(--text-muted)]">
                              {stripHtml(sprint.goal) || 'No goal'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="status-pill-neutral !rounded-md !px-2 !py-1 !tracking-[0.08em]">To do {toDoCount}</span>
                            <span className="status-pill-brand !rounded-md !px-2 !py-1 !tracking-[0.08em]">In progress {inProgressCount}</span>
                            <span className="status-pill-success !rounded-md !px-2 !py-1 !tracking-[0.08em]">Done {doneCount}</span>
                            {workspace.permissions.canManageSprints && sprint.status === 'planned' ? (
                              <button className="btn-secondary" type="button" onClick={() => startSprint(sprint.id)}>
                                Start sprint
                              </button>
                            ) : null}
                            {workspace.permissions.canManageSprints && sprint.status === 'active' ? (
                              <button className="btn-secondary" type="button" onClick={() => completeSprint(sprint.id)}>
                                Complete sprint
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {stories.length ? (
                          <div className="overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--border)' }}>
                            {stories.map((story) => (
                              <div
                                key={story.id}
                                className="grid items-center gap-3 border-b p-3 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_10rem_auto]"
                                style={{ borderColor: 'var(--border)' }}
                              >
                                <div>
                                  <p className="font-medium text-slate-900">
                                    {story.storyKey} / {story.title}
                                  </p>
                                  <p className="text-xs text-[color:var(--text-muted)]">
                                    {labelize(story.storyType)} / {labelize(story.status)} / {story.storyPoints ?? 'Unestimated'} points
                                  </p>
                                </div>
                                <div>
                                  <span className={priorityPillClassName(story.priority)}>{labelize(story.priority)}</span>
                                </div>
                                <div className="flex flex-wrap justify-start gap-2 lg:justify-end">
                                  {workspace.permissions.canManageBacklog ? (
                                    <button className="btn-secondary" type="button" onClick={() => editStory(story)}>
                                      Edit
                                    </button>
                                  ) : null}
                                  {workspace.permissions.canManageBacklog ? (
                                    <button className="btn-secondary" type="button" onClick={() => estimateStory(story)}>
                                      Estimate
                                    </button>
                                  ) : null}
                                  {workspace.permissions.canManageBacklog && story.sprintId ? (
                                    <button className="btn-secondary" type="button" onClick={() => removeStoryFromSprintAction(story.id)}>
                                      Remove
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-[color:var(--text-muted)]">No stories in this sprint yet.</p>
                        )}

                        <div className="text-right text-sm text-[color:var(--text-muted)]">
                          <p>{sprint.completedPoints}/{sprint.committedPoints} points</p>
                          <p>{Math.round(sprint.capacityHours)} capacity hours</p>
                        </div>
                        {workspace.permissions.canManageSprints && sprint.status !== 'completed' ? (
                          <button className="btn-secondary" type="button" onClick={() => startEditSprint(sprint)}>
                            Edit
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-5 text-sm text-[color:var(--text-muted)]">
                    No sprints have been planned yet.
                  </p>
                )}
              </SectionCard>
            ) : null}

            {normalizedMode === 'sprints' &&
            workspace.permissions.canManageSprints &&
            editingSprintId ? (
              <>
                <button
                  type="button"
                  aria-label="Close sprint drawer"
                  className="app-drawer-backdrop"
                  onClick={cancelSprintEdit}
                />
                <aside className="app-drawer-panel">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                        {editingSprintId === '__new__' ? 'Add sprint' : 'Edit sprint'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary !px-4 !py-2"
                      onClick={cancelSprintEdit}
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-8 space-y-5">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <label className="space-y-2 text-sm font-medium">
                        <FormLabel required>Start date</FormLabel>
                        <input
                          className="input-field"
                          type="date"
                          value={sprintForm.startDate}
                          onChange={(event) =>
                            setSprintForm((current) => ({ ...current, startDate: event.target.value }))
                          }
                        />
                      </label>
                      <label className="space-y-2 text-sm font-medium">
                        <FormLabel required>End date</FormLabel>
                        <input
                          className="input-field"
                          type="date"
                          value={sprintForm.endDate}
                          onChange={(event) =>
                            setSprintForm((current) => ({ ...current, endDate: event.target.value }))
                          }
                        />
                      </label>
                    </div>
                    <RichTextEditor
                      label="Sprint goal / planning notes"
                      value={sprintForm.goal}
                      onChange={(goal) =>
                        setSprintForm((current) => ({ ...current, goal }))
                      }
                      placeholder="Example: Complete leave request workflow, manager approval, notifications, and acceptance testing."
                      helperText="Use this to capture the sprint goal, scope notes, risks, or planning decisions."
                      minHeightClassName="min-h-[10rem]"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <button
                        className="btn-primary min-w-40"
                        type="button"
                        disabled={pending}
                        onClick={editingSprintId === '__new__' ? submitSprint : saveSprintEdit}
                      >
                        {pending ? 'Saving...' : editingSprintId === '__new__' ? 'Create sprint' : 'Save sprint'}
                      </button>
                    </div>
                  </div>
                </aside>
              </>
            ) : null}

            {normalizedMode === 'sprints' && !workspace.permissions.canManageSprints ? (
              <SectionCard title="Sprint planning" description="You can view sprint status, but cannot start or complete sprints.">
                <div className="space-y-3">
                  {workspace.sprints.map((sprint) => (
                    <div key={sprint.id} className="surface-panel p-4">
                      <p className="font-semibold text-slate-900">
                        {sprint.name} / {labelize(sprint.status)}
                      </p>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {sprint.startDate.slice(0, 10)} to {sprint.endDate.slice(0, 10)}
                      </p>
                    </div>
                  ))}
                  {!workspace.sprints.length ? (
                    <p className="text-sm text-[color:var(--text-muted)]">
                      No sprints have been planned yet.
                    </p>
                  ) : null}
                  <p className="text-sm text-[color:var(--text-muted)]">
                    Scrum Master permissions are required for sprint lifecycle actions.
                  </p>
                </div>
              </SectionCard>
            ) : null}

            {normalizedMode === 'backlog' ? (
            <SectionCard
              title="Epics"
              actions={
                workspace.permissions.canManageBacklog ? (
                  <button
                    className="btn-primary"
                    type="button"
                    onClick={() => {
                      setIsEpicComposerOpen(true);
                      setEditingEpicId(null);
                      setEpicForm({
                        name: '',
                        description: '',
                        startDate: '',
                        targetDate: ''
                      });
                    }}
                  >
                    Add epic
                  </button>
                ) : null
              }
            >
              <div className="space-y-3">
                {workspace.epics.length ? (
                  workspace.epics.map((epic) => (
                    <div key={epic.id} className="surface-panel flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-semibold text-slate-900">{epic.name}</p>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          {(epic.startDate ? epic.startDate.slice(0, 10) : 'No start date')} / {(epic.targetDate ? epic.targetDate.slice(0, 10) : 'No target date')}
                        </p>
                        <p className="text-xs text-[color:var(--text-muted)]">{epic.description || 'No description'}</p>
                      </div>
                      {workspace.permissions.canManageBacklog ? (
                        <button className="btn-secondary" type="button" onClick={() => editEpic(epic)}>
                          Edit
                        </button>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-[color:var(--text-muted)]">No epics added yet.</p>
                )}
              </div>
            </SectionCard>
            ) : null}

            {normalizedMode === 'backlog' || normalizedMode === 'sprints' ? (
            <SectionCard
              title={normalizedMode === 'sprints' ? 'Sprint stories' : 'Stories'}
              description={normalizedMode === 'sprints' ? 'Stories committed to the active sprint.' : 'Backlog and sprint stories.'}
              actions={
                normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                  <button
                    className="btn-primary"
                    type="button"
                    onClick={() => {
                      setIsStoryComposerOpen(true);
                      setStoryComposerMode('create');
                      setEditingStoryId(null);
                      setStoryForm({
                        epicId: '',
                        title: '',
                        storyType: 'user_story',
                        priority: 'medium',
                        storyPoints: '',
                        labels: '',
                        assignedProjectMemberId: '',
                        acceptanceCriteria: ''
                      });
                    }}
                  >
                    Add story
                  </button>
                ) : null
              }
            >
              {normalizedMode === 'backlog' ? (
                <div className="mb-4">
                  <input
                    className="input-field"
                    value={backlogQuery}
                    onChange={(event) => setBacklogQuery(event.target.value)}
                    placeholder="Search by key, title, type, label, priority, or assignee"
                  />
                </div>
              ) : null}
              <div className="space-y-3">
                {(normalizedMode === 'sprints'
                  ? (activeSprintStories.length ? activeSprintStories : workspace.stories)
                  : filteredBacklogStories
                ).map((story) => (
                  <div key={story.id} className="surface-panel flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">
                          {story.storyKey} / {story.title}
                        </p>
                        <span className={priorityPillClassName(story.priority)}>
                          {labelize(story.priority)}
                        </span>
                      </div>
                      <p className="text-sm text-[color:var(--text-muted)]">
                        {labelize(story.storyType)} / {labelize(story.status)} / {story.storyPoints ?? 'Unestimated'} points / {story.taskCount} tasks
                      </p>
                      <p className="text-xs text-[color:var(--text-muted)]">
                        {(workspace.epics.find((epic) => epic.id === story.epicId)?.name ?? 'No epic')} / {story.assignee?.displayName ?? 'Unassigned'} / {(story.labels.length ? story.labels.join(', ') : 'No labels')}
                      </p>
                    </div>
                    {workspace.permissions.canManageSprints && !story.sprintId ? (
                      <div className="flex flex-wrap gap-2">
                        {normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                          <button className="btn-secondary" type="button" onClick={() => editStory(story)}>
                            Edit
                          </button>
                        ) : null}
                        {normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                          <button className="btn-secondary" type="button" onClick={() => estimateStory(story)}>
                            Estimate
                          </button>
                        ) : null}
                        <button className="btn-secondary" type="button" onClick={() => moveStoryToSprint(story.id)}>
                          Move to sprint
                        </button>
                      </div>
                    ) : normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                      <div className="flex flex-wrap gap-2">
                        <button className="btn-secondary" type="button" onClick={() => editStory(story)}>
                          Edit
                        </button>
                        <button className="btn-secondary" type="button" onClick={() => estimateStory(story)}>
                          Estimate
                        </button>
                        {story.sprintId ? (
                          <button className="btn-secondary" type="button" onClick={() => removeStoryFromSprintAction(story.id)}>
                            Remove from sprint
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </SectionCard>
            ) : null}

            {normalizedMode === 'board' ? (
            <SectionCard title="Create task" description="Break sprint stories into assigned tasks.">
              <div className="space-y-4">
                <div className="grid gap-4 lg:grid-cols-2">
                  <select
                    className="input-field"
                    value={taskForm.storyId}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, storyId: event.target.value }))
                    }
                  >
                    <option value="">Choose story</option>
                    {(activeSprintStories.length ? activeSprintStories : workspace.stories).map((story) => (
                      <option key={story.id} value={story.id}>
                        {story.storyKey} / {story.title}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input-field"
                    value={taskForm.title}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, title: event.target.value }))
                    }
                    placeholder="Task title"
                  />
                </div>
                <RichTextEditor
                  label="Task description"
                  value={taskForm.description}
                  onChange={(description) => setTaskForm((current) => ({ ...current, description }))}
                  placeholder="Describe the delivery step, acceptance note, or dependency."
                  helperText="Keep task instructions clear so assignees can move quickly."
                  minHeightClassName="min-h-[8rem]"
                />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <select
                    className="input-field"
                    value={taskForm.assigneeProjectMemberId}
                    onChange={(event) =>
                      setTaskForm((current) => ({
                        ...current,
                        assigneeProjectMemberId: event.target.value
                      }))
                    }
                  >
                    <option value="">Unassigned</option>
                    {workspace.members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.employee.displayName}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input-field"
                    value={taskForm.priority}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, priority: event.target.value }))
                    }
                  >
                    {priorityOptions.map((priority) => (
                      <option key={priority} value={priority}>
                        {labelize(priority)}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input-field"
                    value={taskForm.originalEstimateHours}
                    onChange={(event) =>
                      setTaskForm((current) => ({
                        ...current,
                        originalEstimateHours: event.target.value
                      }))
                    }
                    placeholder="Estimate hours"
                  />
                  <input
                    className="input-field"
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, dueDate: event.target.value }))
                    }
                  />
                </div>
                <div className="flex justify-end">
                  <button className="btn-primary min-w-40" type="button" onClick={submitTask}>
                    Add task
                  </button>
                </div>
              </div>
            </SectionCard>
            ) : null}

            {normalizedMode === 'board' ? (
            <SectionCard title="Sprint board" description="Move work through the default Scrum board columns.">
              <div className="mb-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-[minmax(0,1.3fr)_repeat(5,minmax(0,11rem))]">
                <input
                  className="input-field min-w-0"
                  value={boardFilters.search}
                  onChange={(event) =>
                    setBoardFilters((current) => ({ ...current, search: event.target.value }))
                  }
                  placeholder="Search task, story, assignee, or priority"
                />
                <select
                  className="input-field min-w-0"
                  value={boardFilters.ownership}
                  onChange={(event) =>
                    setBoardFilters((current) => ({ ...current, ownership: event.target.value }))
                  }
                >
                  <option value="all">All ownership</option>
                  <option value="mine">My tasks</option>
                  <option value="unassigned">Unassigned</option>
                </select>
                <select
                  className="input-field min-w-0"
                  value={boardFilters.assigneeProjectMemberId}
                  onChange={(event) =>
                    setBoardFilters((current) => ({
                      ...current,
                      assigneeProjectMemberId: event.target.value
                    }))
                  }
                >
                  <option value="">All assignees</option>
                  {workspace.members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.employee.displayName}
                    </option>
                  ))}
                </select>
                <select
                  className="input-field min-w-0"
                  value={boardFilters.priority}
                  onChange={(event) =>
                    setBoardFilters((current) => ({ ...current, priority: event.target.value }))
                  }
                >
                  <option value="all">All priorities</option>
                  {priorityOptions.map((priority) => (
                    <option key={priority} value={priority}>
                      {labelize(priority)}
                    </option>
                  ))}
                </select>
                <select
                  className="input-field min-w-0"
                  value={boardFilters.blocked}
                  onChange={(event) =>
                    setBoardFilters((current) => ({ ...current, blocked: event.target.value }))
                  }
                >
                  <option value="all">All blockers</option>
                  <option value="blocked">Blocked only</option>
                  <option value="unblocked">Unblocked only</option>
                </select>
                <select
                  className="input-field min-w-0"
                  value={boardFilters.due}
                  onChange={(event) =>
                    setBoardFilters((current) => ({ ...current, due: event.target.value }))
                  }
                >
                  <option value="all">All due dates</option>
                  <option value="today">Due today</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
              <div className="grid gap-4 xl:grid-cols-5">
                {taskStatusOptions.map((status) => (
                  <div key={status} className="surface-panel min-h-40 min-w-0 p-4">
                    <p className="section-label">{labelize(status)}</p>
                    <div className="mt-4 space-y-3">
                      {filteredBoardTasks
                        .filter((task) => task.status === status)
                        .map((task) => (
                          <div key={task.id} className="rounded-2xl border border-[color:var(--border)] bg-white p-3">
                            <button
                              className="break-words text-left text-sm font-semibold text-slate-900 hover:text-[color:var(--brand-deep)]"
                              type="button"
                              onClick={() => openTaskDetailView(task.id)}
                            >
                              {task.taskKey} / {task.title}
                            </button>
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              {task.story?.storyKey ?? 'No story'} / {task.assignee?.displayName ?? 'Unassigned'}
                            </p>
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              {labelize(task.priority)} / {task.timeLoggedHours}h logged / {task.remainingEstimateHours}h left
                            </p>
                            {task.isBlocked ? (
                              <p className="mt-2 text-xs font-semibold text-red-600">
                                Blocked: {task.blockerDescription}
                              </p>
                            ) : null}
                            <div className="mt-3 flex flex-wrap gap-2">
                              {workspace.permissions.canManageSprints ? (
                                <select
                                  className="input-field text-xs"
                                  value={task.assigneeProjectMemberId ?? ''}
                                  onChange={(event) => assignTask(task.id, event.target.value)}
                                >
                                  <option value="">Unassigned</option>
                                  {workspace.members.map((member) => (
                                    <option key={member.id} value={member.id}>
                                      {member.employee.displayName}
                                    </option>
                                  ))}
                                </select>
                              ) : null}
                              {task.isBlocked || task.status === 'blocked' ? (
                                <button className="btn-secondary" type="button" onClick={() => unblockTask(task.id)}>
                                  Unblock
                                </button>
                              ) : (
                                <button className="btn-secondary" type="button" onClick={() => blockTask(task.id)}>
                                  Block
                                </button>
                              )}
                            </div>
                            <select
                              className="input-field mt-3 text-xs"
                              value={task.status}
                              onChange={(event) => updateTaskStatus(task.id, event.target.value)}
                            >
                              {taskStatusOptions.map((nextStatus) => (
                                <option key={nextStatus} value={nextStatus}>
                                  {labelize(nextStatus)}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
            ) : null}

            {normalizedMode === 'board' ? (
            <SectionCard title="Log time" description="Team members can log their own task time.">
              <div className="grid gap-4 md:grid-cols-[1fr_8rem_1fr_auto]">
                <select
                  className="input-field"
                  value={timeLogForm.taskId}
                  onChange={(event) =>
                    setTimeLogForm((current) => ({ ...current, taskId: event.target.value }))
                  }
                >
                  <option value="">Choose task</option>
                  {workspace.tasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.taskKey} / {task.title}
                    </option>
                  ))}
                </select>
                <input
                  className="input-field"
                  value={timeLogForm.hours}
                  onChange={(event) =>
                    setTimeLogForm((current) => ({ ...current, hours: event.target.value }))
                  }
                />
                <input
                  className="input-field"
                  value={timeLogForm.description}
                  onChange={(event) =>
                    setTimeLogForm((current) => ({ ...current, description: event.target.value }))
                  }
                  placeholder="What did you work on?"
                />
                <button className="btn-primary" type="button" onClick={() => submitTimeLog()}>
                  Log time
                </button>
              </div>
            </SectionCard>
            ) : null}

            {normalizedMode === 'reports' ? (
              <SectionCard title="Reports" description="Project-level health without mixing in edit actions.">
                <div className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <StatCard label="Backlog" value={workspace.dashboard.backlogStories} hint="Stories not yet completed" tone="neutral" />
                    <StatCard label="Done stories" value={workspace.dashboard.doneStories} hint="Completed project stories" tone="success" />
                    <StatCard label="Blocked tasks" value={workspace.dashboard.blockedTasks} hint="Current blocker count" tone="warning" />
                    <StatCard
                      label="Predictability"
                      value={velocityReport ? `${velocityReport.velocity.predictability}%` : '0%'}
                      hint="Completed points vs committed points"
                      tone="brand"
                    />
                  </div>
                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                    <div className="surface-panel p-4">
                      <p className="section-label">Velocity history</p>
                      {velocityReport?.velocity.history.length ? (
                        <div className="mt-4 space-y-3">
                          {velocityReport.velocity.history.map((entry) => (
                            <div key={entry.sprintId} className="rounded-2xl bg-slate-50 p-3 text-sm">
                              <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-slate-900">{entry.name}</p>
                                <p className="text-[color:var(--text-muted)]">{entry.completionRate}% delivered</p>
                              </div>
                              <p className="mt-2 text-[color:var(--text-muted)]">
                                {entry.completedPoints}/{entry.committedPoints} points
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-4 text-sm text-[color:var(--text-muted)]">
                          Velocity appears after completed sprints are available.
                        </p>
                      )}
                    </div>
                    <div className="surface-panel p-4">
                      <p className="section-label">Workload snapshot</p>
                      <div className="mt-4 space-y-3">
                        {workspace.members.map((member) => {
                          const memberTasks = workspace.tasks.filter((task) => task.assigneeProjectMemberId === member.id);
                          const remaining = memberTasks.reduce((total, task) => total + task.remainingEstimateHours, 0);
                          const blocked = memberTasks.filter((task) => task.isBlocked || task.status === 'blocked').length;
                          return (
                            <div key={member.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                              <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-slate-900">{member.employee.displayName}</p>
                                <p className="text-[color:var(--text-muted)]">{remaining}h left</p>
                              </div>
                              <p className="mt-2 text-[color:var(--text-muted)]">
                                {memberTasks.length} tasks / {blocked} blocked
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  {burndownReport ? (
                    <div className="surface-panel p-4">
                      <p className="section-label">Active sprint burndown</p>
                      <div className="mt-4 grid gap-3">
                        {burndownReport.burndown.points.map((point) => (
                          <div key={point.date} className="grid grid-cols-[8rem_1fr_1fr] gap-3 text-sm">
                            <span className="text-[color:var(--text-muted)]">{point.date}</span>
                            <div className="rounded-full bg-slate-100 px-3 py-2">Ideal: {point.idealRemaining}</div>
                            <div className="rounded-full bg-[color:var(--brand-soft)] px-3 py-2 text-[color:var(--brand-deep)]">
                              Actual: {point.actualRemaining}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </SectionCard>
            ) : null}

            {normalizedMode === 'task' && taskDetail ? (
              <SectionCard title={`${taskDetail.task.taskKey} / ${taskDetail.task.title}`} description="Use one screen for assignment, status, estimate, blockers, and time tracking.">
                <div className="space-y-6">
                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_22rem]">
                    <div className="space-y-5 rounded-[1.5rem] border bg-slate-50/70 p-5" style={{ borderColor: 'var(--border)' }}>
                      <div className="grid gap-4 md:grid-cols-2">
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel required>Task title</FormLabel>
                          <input
                            className="input-field"
                            value={taskEditForm.title}
                            onChange={(event) => setTaskEditForm((current) => ({ ...current, title: event.target.value }))}
                            disabled={!taskDetail.permissions.canEdit}
                          />
                        </label>
                        <label className="space-y-2 text-sm font-medium">
                          <FormLabel>Story</FormLabel>
                          <input
                            className="input-field bg-slate-100"
                            value={`${taskDetail.task.story?.storyKey ?? 'No story'} / ${taskDetail.task.story?.title ?? ''}`}
                            disabled
                          />
                        </label>
                      </div>
                      <RichTextEditor
                        label="Task description"
                        value={taskEditForm.description}
                        onChange={(description) => setTaskEditForm((current) => ({ ...current, description }))}
                        placeholder="Clarify the task scope, dependencies, or handoff notes."
                        helperText="Keep this practical so the assignee can act without extra back-and-forth."
                        minHeightClassName="min-h-[10rem]"
                        disabled={!taskDetail.permissions.canEdit}
                      />
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        <select
                          className="input-field"
                          value={taskEditForm.assigneeProjectMemberId}
                          onChange={(event) => {
                            setTaskEditForm((current) => ({ ...current, assigneeProjectMemberId: event.target.value }));
                            if (taskDetail.permissions.canAssign) {
                              assignTask(taskDetail.task.id, event.target.value);
                            }
                          }}
                          disabled={!taskDetail.permissions.canAssign}
                        >
                          <option value="">Unassigned</option>
                          {workspace.members.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.employee.displayName}
                            </option>
                          ))}
                        </select>
                        <select
                          className="input-field"
                          value={taskDetail.task.status}
                          onChange={(event) => updateTaskStatus(taskDetail.task.id, event.target.value)}
                        >
                          {taskStatusOptions.map((status) => (
                            <option key={status} value={status}>
                              {labelize(status)}
                            </option>
                          ))}
                        </select>
                        <select
                          className="input-field"
                          value={taskEditForm.priority}
                          onChange={(event) => setTaskEditForm((current) => ({ ...current, priority: event.target.value }))}
                          disabled={!taskDetail.permissions.canEdit}
                        >
                          {priorityOptions.map((priority) => (
                            <option key={priority} value={priority}>
                              {labelize(priority)}
                            </option>
                          ))}
                        </select>
                        <input
                          className="input-field"
                          type="date"
                          value={taskEditForm.dueDate}
                          onChange={(event) => setTaskEditForm((current) => ({ ...current, dueDate: event.target.value }))}
                          disabled={!taskDetail.permissions.canEdit}
                        />
                      </div>
                      <div className="grid gap-4 md:grid-cols-2">
                        <input
                          className="input-field"
                          value={taskEditForm.originalEstimateHours}
                          onChange={(event) => setTaskEditForm((current) => ({ ...current, originalEstimateHours: event.target.value }))}
                          disabled={!taskDetail.permissions.canEdit}
                          placeholder="Original estimate hours"
                        />
                        <input
                          className="input-field"
                          value={taskEditForm.remainingEstimateHours}
                          onChange={(event) => setTaskEditForm((current) => ({ ...current, remainingEstimateHours: event.target.value }))}
                          disabled={!taskDetail.permissions.canEdit}
                          placeholder="Remaining hours"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5" style={{ borderColor: 'var(--border)' }}>
                        <div className="flex flex-wrap gap-3">
                          {taskDetail.task.isBlocked || taskDetail.task.status === 'blocked' ? (
                            <button className="btn-secondary" type="button" onClick={() => unblockTask(taskDetail.task.id)}>
                              Unblock task
                            </button>
                          ) : (
                            <button className="btn-secondary" type="button" onClick={() => blockTask(taskDetail.task.id)}>
                              Mark blocked
                            </button>
                          )}
                        </div>
                        <button className="btn-primary min-w-40" type="button" onClick={saveTaskDetail} disabled={!taskDetail.permissions.canEdit}>
                          Save task
                        </button>
                      </div>
                    </div>
                    <div className="space-y-4">
                      <div className="surface-panel p-4">
                        <p className="section-label">Task health</p>
                        <div className="mt-4 space-y-3 text-sm text-[color:var(--text-muted)]">
                          <p>Status: <span className="font-semibold text-slate-900">{labelize(taskDetail.task.status)}</span></p>
                          <p>Logged: <span className="font-semibold text-slate-900">{taskDetail.task.timeLoggedHours}h</span></p>
                          <p>Remaining: <span className="font-semibold text-slate-900">{taskDetail.task.remainingEstimateHours}h</span></p>
                          <p>Assignee: <span className="font-semibold text-slate-900">{taskDetail.task.assignee?.displayName ?? 'Unassigned'}</span></p>
                          {taskDetail.task.blockerDescription ? (
                            <p>Blocker: <span className="font-semibold text-red-600">{taskDetail.task.blockerDescription}</span></p>
                          ) : null}
                        </div>
                      </div>
                      <div className="surface-panel p-4">
                        <p className="section-label">Log time</p>
                        <div className="mt-4 grid gap-3">
                          <input
                            className="input-field"
                            value={timeLogForm.taskId || taskDetail.task.id}
                            readOnly
                          />
                          <input
                            className="input-field"
                            value={timeLogForm.hours}
                            onChange={(event) => setTimeLogForm((current) => ({ ...current, taskId: taskDetail.task.id, hours: event.target.value }))}
                            placeholder="Hours"
                          />
                          <input
                            className="input-field"
                            value={timeLogForm.description}
                            onChange={(event) => setTimeLogForm((current) => ({ ...current, taskId: taskDetail.task.id, description: event.target.value }))}
                            placeholder="What did you work on?"
                          />
                          <button className="btn-primary" type="button" onClick={() => {
                            submitTimeLog(taskDetail.task.id);
                          }}>
                            Log time
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-4 xl:grid-cols-2">
                    <div className="surface-panel p-4">
                      <p className="section-label">Time history</p>
                      <div className="mt-4 space-y-3">
                        {taskDetail.timeLogs.length ? taskDetail.timeLogs.map((entry) => (
                          <div key={entry.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                            <div className="flex items-center justify-between gap-3">
                              <p className="font-semibold text-slate-900">{entry.employee.displayName}</p>
                              <p className="text-[color:var(--text-muted)]">{entry.hours}h / {entry.logDate.slice(0, 10)}</p>
                            </div>
                            <p className="mt-2 text-[color:var(--text-muted)]">{entry.description || 'No note added.'}</p>
                          </div>
                        )) : (
                          <p className="text-sm text-[color:var(--text-muted)]">No time logged yet.</p>
                        )}
                      </div>
                    </div>
                    <div className="surface-panel p-4">
                      <p className="section-label">Activity</p>
                      <div className="mt-4 space-y-3">
                        {taskDetail.activity.length ? taskDetail.activity.map((entry) => (
                          <div key={entry.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                            <div className="flex items-center justify-between gap-3">
                              <p className="font-semibold text-slate-900">{entry.actor.displayName}</p>
                              <p className="text-[color:var(--text-muted)]">{entry.createdAt.slice(0, 16).replace('T', ' ')}</p>
                            </div>
                            <p className="mt-2 text-[color:var(--text-muted)]">{labelize(entry.eventType.replace('scrum_', ''))}</p>
                          </div>
                        )) : (
                          <p className="text-sm text-[color:var(--text-muted)]">No activity recorded yet.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </SectionCard>
            ) : null}
            </div>
          </div>
        </div>
        ) : (
          <SectionCard title="Choose a project" description="Select a project to open its backlog, sprint board, and reports.">
            <p className="text-sm text-[color:var(--text-muted)]">
              {pending ? 'Loading projects...' : 'No project selected.'}
            </p>
          </SectionCard>
        )
      ) : null}
      {showDefinitionOfDoneHelp ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="definition-of-done-title"
        >
          <div className="relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-white/60 bg-white shadow-[0_32px_80px_rgba(15,23,42,0.18)]">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,var(--brand),#14b8a6)]" />
            <div className="p-7 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Help</p>
                  <h3 id="definition-of-done-title" className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                    Definition of done
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close Definition of done help"
                  onClick={() => setShowDefinitionOfDoneHelp(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                    <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <div className="mt-6 rounded-3xl border border-[color:var(--border)] bg-slate-50/80 p-5">
                <p className="text-sm leading-7 text-slate-700">
                  A story is considered Done when:
                </p>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-[color:var(--text-muted)]">
                  {definitionOfDoneHelpItems.map((item) => (
                    <li key={item} className="flex gap-3">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--brand)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Definition of done help"
            onClick={() => setShowDefinitionOfDoneHelp(false)}
            className="absolute inset-0 -z-10"
          />
        </div>
      ) : null}
      {activeProjectSettingHelp ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-settings-help-title"
        >
          <div className="relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-white/60 bg-white shadow-[0_32px_80px_rgba(15,23,42,0.18)]">
            <div className="absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,var(--brand),#14b8a6)]" />
            <div className="p-7 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="section-label">Help</p>
                  <h3 id="project-settings-help-title" className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
                    {projectSettingsHelpCopy[activeProjectSettingHelp].title}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close project setting help"
                  onClick={() => setActiveProjectSettingHelp(null)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-500 transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                >
                  <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 stroke-current">
                    <path d="M5 5l10 10M15 5L5 15" strokeWidth="1.75" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <div className="mt-6 space-y-4">
                <div className="rounded-3xl border border-[color:var(--border)] bg-slate-50/80 p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--brand-deep)]">
                    What this is
                  </p>
                  <p className="mt-3 text-sm leading-7 text-slate-700">
                    {projectSettingsHelpCopy[activeProjectSettingHelp].whatIsThis}
                  </p>
                </div>
                <div className="rounded-3xl border border-[color:var(--border)] bg-white p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--brand-deep)]">
                    How this works during project execution
                  </p>
                  <p className="mt-3 text-sm leading-7 text-slate-700">
                    {projectSettingsHelpCopy[activeProjectSettingHelp].howItWorks}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close project setting help"
            onClick={() => setActiveProjectSettingHelp(null)}
            className="absolute inset-0 -z-10"
          />
        </div>
      ) : null}
    </div>
  );
}
