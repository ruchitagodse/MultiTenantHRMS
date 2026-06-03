'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FormLabel, PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';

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

type StoryComment = {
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

type StoryAttachment = {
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

type TaskComment = {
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

type StoryDetailTask = Task & {
  permissions: {
    canEdit: boolean;
    canAssign: boolean;
    canManageBlockers: boolean;
    canLogTime: boolean;
  };
};

type StoryDetail = {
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
  mode?: 'list' | 'new' | 'detail' | 'settings' | 'members' | 'backlog' | 'sprints' | 'board' | 'reports';
};
type WorkspaceMode = NonNullable<ScrumProjectsWorkspaceProps['mode']>;
type SettingsSaveState = 'idle' | 'saving' | 'success' | 'error';
type BacklogFilters = {
  search: string;
  epicId: string;
  assigneeProjectMemberId: string;
  status: string;
};
type PendingRemoveMemberDialog = {
  memberId: string;
  reason: string;
};
type PendingTaskBlockDialog = {
  taskId: string;
  reason: string;
  source: 'status' | 'block';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (payload: unknown, fallback: string) => {
  if (!isRecord(payload)) {
    return fallback;
  }

  const error = payload.error;
  if (isRecord(error) && typeof error.message === 'string' && error.message.trim()) {
    return error.message;
  }

  if (typeof payload.message === 'string' && payload.message.trim()) {
    return payload.message;
  }

  return fallback;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    cache: 'no-store',
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getRequestErrorMessage(data, 'Request failed'));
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
  ['detail', 'Overview', ''],
  ['settings', 'Settings', '/settings'],
  ['members', 'Members', '/members'],
  ['backlog', 'Backlog', '/backlog'],
  ['sprints', 'Sprints', '/sprints'],
  ['board', 'Board', '/board'],
  ['reports', 'Reports', '/reports']
] as const;

type StoryBoardColumn = 'to_do' | 'in_progress' | 'in_review' | 'done';

const storyBoardColumns: Array<{
  id: StoryBoardColumn;
  title: string;
  description: string;
  help: string;
}> = [
  {
    id: 'to_do',
    title: 'To Do',
    description: 'Ready to be picked in the active sprint',
    help: 'Approved work not started yet. Pull from here when capacity is available.'
  },
  {
    id: 'in_progress',
    title: 'In Progress',
    description: 'Stories actively under execution',
    help: 'Implementation is underway. Development and task execution are currently in progress.'
  },
  {
    id: 'in_review',
    title: 'In Review',
    description: 'Implementation done, awaiting review/validation',
    help: 'Work is ready for quality checks such as peer review, QA, or product validation before closure.'
  },
  {
    id: 'done',
    title: 'Done',
    description: 'Stories completed within the sprint',
    help: 'All acceptance criteria are met and the story is complete for the sprint.'
  }
];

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
    subtitle: 'Track active sprint stories in To Do, In Progress, In Review, and Done.'
  },
  reports: {
    title: 'Project reports',
    subtitle: 'Review delivery health, velocity, blockers, workload, and sprint progress.'
  }
};

const labelize = (value?: string | null) =>
  (value ?? '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .trim() || 'Unknown';

const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
};

const mapStoryStatusToBoardColumn = (status?: string | null): StoryBoardColumn => {
  if (status === 'in_sprint') {
    return 'in_progress';
  }
  if (status === 'done') {
    return 'done';
  }
  return 'to_do';
};

const mapBoardColumnToStoryStatus = (column: StoryBoardColumn): 'sprint_ready' | 'in_sprint' | 'done' => {
  if (column === 'in_progress' || column === 'in_review') {
    return 'in_sprint';
  }
  if (column === 'done') {
    return 'done';
  }
  return 'sprint_ready';
};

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

const escapeHtml = (input: string) =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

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

  return normalized
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');
};

const STORY_NARRATIVE_PATTERNS = [/^as an?\b/i, /^i want\b/i, /^so that\b/i];
const ACCEPTANCE_HEADING_PATTERN = /^acceptance criteria:?$/i;

const normalizeStoryLine = (line: string) =>
  line
    .toLowerCase()
    .replace(/^[\s\-*\d.)]+/, '')
    .replace(/\s+/g, ' ')
    .trim();

const formatLinesAsRichText = (lines: string[]) =>
  lines
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');

const sanitizeStoryComposerContent = (story: Story) => {
  const rawDescriptionRichText = story.description ? plainTextToRichText(story.description) : '';
  const descriptionLines = richTextToPlainText(rawDescriptionRichText)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const acceptanceCriteriaRaw = story.acceptanceCriteria.map((line) => line.trim()).filter(Boolean);
  const acceptanceCriteriaWithoutNarrative = acceptanceCriteriaRaw.filter(
    (line) =>
      !STORY_NARRATIVE_PATTERNS.some((pattern) => pattern.test(line)) &&
      !ACCEPTANCE_HEADING_PATTERN.test(line)
  );
  const acceptanceCriteriaLines = acceptanceCriteriaWithoutNarrative.length
    ? acceptanceCriteriaWithoutNarrative
    : acceptanceCriteriaRaw;

  let cleanedDescriptionLines = descriptionLines;
  if (acceptanceCriteriaLines.length > 0 && descriptionLines.length > 0) {
    const normalizedCriteriaSet = new Set(acceptanceCriteriaLines.map(normalizeStoryLine));
    const headingIndex = descriptionLines.findIndex((line) => ACCEPTANCE_HEADING_PATTERN.test(line));

    if (headingIndex >= 0) {
      const beforeHeading = descriptionLines.slice(0, headingIndex);
      const afterHeading = descriptionLines
        .slice(headingIndex + 1)
        .filter((line) => !normalizedCriteriaSet.has(normalizeStoryLine(line)));
      cleanedDescriptionLines = [...beforeHeading, ...afterHeading];
    } else {
      const overlapCount = descriptionLines.filter((line) =>
        normalizedCriteriaSet.has(normalizeStoryLine(line))
      ).length;
      if (overlapCount >= Math.max(2, Math.ceil(acceptanceCriteriaLines.length * 0.6))) {
        cleanedDescriptionLines = descriptionLines.filter(
          (line) => !normalizedCriteriaSet.has(normalizeStoryLine(line))
        );
      }
    }
  }

  if (!cleanedDescriptionLines.length && descriptionLines.length) {
    const narrativeLines = descriptionLines.filter((line) =>
      STORY_NARRATIVE_PATTERNS.some((pattern) => pattern.test(line))
    );
    if (narrativeLines.length) {
      cleanedDescriptionLines = narrativeLines;
    }
  }

  return {
    description:
      cleanedDescriptionLines.length > 0
        ? formatLinesAsRichText(cleanedDescriptionLines)
        : rawDescriptionRichText,
    acceptanceCriteria:
      acceptanceCriteriaLines.length > 0 ? formatLinesAsRichText(acceptanceCriteriaLines) : ''
  };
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

    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      return;
    }

    const range = selection.getRangeAt(0);
    if (range.collapsed) {
      return;
    }

    editorRef.current?.focus();
    const fragment = range.extractContents();

    if (command === 'bold') {
      const wrapper = document.createElement('strong');
      wrapper.append(fragment);
      range.insertNode(wrapper);
    } else if (command === 'italic') {
      const wrapper = document.createElement('em');
      wrapper.append(fragment);
      range.insertNode(wrapper);
    } else {
      const list = document.createElement(command === 'insertOrderedList' ? 'ol' : 'ul');
      const item = document.createElement('li');
      item.append(fragment);
      list.append(item);
      range.insertNode(list);
    }

    selection.removeAllRanges();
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
            onInput={(event) => { onChange(event.currentTarget.innerHTML); }}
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
  const activeSprintId = workspace?.activeSprint?.id ?? null;
  const activeSprintStories = useMemo(
    () => {
      const workspaceStories = workspace?.stories ?? [];
      return activeSprintId
        ? workspaceStories.filter((story) => story.sprintId === activeSprintId)
        : [];
    },
    [activeSprintId, workspace?.stories]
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
          originalEstimateHours: String(response.task.originalEstimateHours ?? 0),
          remainingEstimateHours: String(response.task.remainingEstimateHours),
          priority: response.task.priority,
          dueDate: response.task.dueDate ? response.task.dueDate.slice(0, 10) : ''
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
          setSelectedTaskForCommentsId(response.tasks[0]?.id || null);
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
    return () => { window.clearTimeout(timeoutId); };
  }, [loadProjects]);

  useEffect(() => {
    if (activeProjectId) {
      const timeoutId = window.setTimeout(() => {
        loadWorkspace(activeProjectId);
      }, 0);
      return () => { window.clearTimeout(timeoutId); };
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

    return () => { window.clearTimeout(timeoutId); };
  }, [workspace]);

  useEffect(() => {
    if ((effectiveMode === 'reports' || effectiveMode === 'sprints') && activeProjectId && workspace) {
      const timeoutId = window.setTimeout(() => {
        loadReports(activeProjectId, workspace.activeSprint?.id ?? planningSprint?.id ?? null);
      }, 0);
      return () => { window.clearTimeout(timeoutId); };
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
            status: mapBoardColumnToStoryStatus(column)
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
        const payload: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(getRequestErrorMessage(payload, 'Unable to upload story attachment'));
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
        if (taskDetail?.task.id === taskId) {
          loadTaskDetail(taskId);
        }
        if (activeStoryInteractionId) {
          loadStoryDetail(activeStoryInteractionId);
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
            originalEstimateHours: task.originalEstimateHours ?? task.remainingEstimateHours,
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

  return (
    <div className="space-y-6">
      {!shouldShowProjectWorkspace && effectiveMode !== 'list' ? (
        <PageHeader
          label={headerLabel}
          title={headerTitle}
          subtitle={headerSubtitle}
          actions={null}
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
                      { setProjectForm((current) => ({
                        ...current,
                        projectKey: event.target.value.toUpperCase()
                      })); }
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
                      { setProjectForm((current) => ({ ...current, name: event.target.value })); }
                    }
                    placeholder="HRMS mobile app"
                  />
                </label>
              </div>
              <RichTextEditor
                label="Description"
                value={projectForm.description}
                onChange={(description) =>
                  { setProjectForm((current) => ({ ...current, description })); }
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
                    { setProjectForm((current) => ({
                      ...current,
                      sprintDurationWeeks: Number(event.target.value)
                    })); }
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
                    { setProjectForm((current) => ({
                      ...current,
                      storyPointScale: event.target.value
                    })); }
                  }
                >
                  <option value="fibonacci">Fibonacci</option>
                  <option value="linear">Linear</option>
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
                    { setProjectForm((current) => ({
                      ...current,
                      defaultHoursPerDay: Number(event.target.value)
                    })); }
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
          actions={
            canCreateProject ? (
              <Link className="btn-primary" href="/ess/projects/new">
                New project
              </Link>
            ) : null
          }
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
                    {projectTabs.map(([tabMode, label, suffix]) => (
                      <Link
                        key={tabMode}
                        className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                          activeTabMode === tabMode
                            ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                            : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:bg-slate-50'
                        }`}
                        href={`/ess/projects/${workspace.project.id}${suffix}`}
                      >
                        <span>{label}</span>
                        <span aria-hidden="true">&gt;</span>
                      </Link>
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
                    <StatCard
                      label="Points"
                      value={`${String(workspace.dashboard.completedPoints)}/${String(workspace.dashboard.committedPoints)}`}
                      hint="Completed vs committed"
                      tone="success"
                    />
                  </div>
                  <div className="grid gap-6 lg:grid-cols-3">
                    <SectionCard title="Active sprint" description="Current sprint health and commitment.">
                      {workspace.activeSprint ? (
                        <div className="space-y-3 text-sm text-[color:var(--text-muted)]">
                          <p className="text-base font-semibold text-slate-900">{workspace.activeSprint.name}</p>
                          <p>{workspace.activeSprint.goal || 'No sprint goal recorded yet.'}</p>
                          <p>
                            {formatDisplayDate(workspace.activeSprint.startDate)} to {formatDisplayDate(workspace.activeSprint.endDate)}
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
                        <Link className="btn-secondary w-full" href={`/ess/projects/${workspace.project.id}/board`}>
                          Open board
                        </Link>
                      </div>
                    </SectionCard>
                    <SectionCard title="Team setup" description="Project roles and access summary.">
                      <div className="space-y-3">
                        <p className="text-3xl font-semibold text-slate-900">{workspace.members.length}</p>
                        <p className="text-sm text-[color:var(--text-muted)]">Members assigned to this project.</p>
                        <Link className="btn-secondary w-full" href={`/ess/projects/${workspace.project.id}/members`}>
                          Open members
                        </Link>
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
                          { setSettingsForm((current) => ({ ...current, name: event.target.value })); }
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
                          onClick={() => { setActiveProjectSettingHelp('sprint_duration'); }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)] focus:ring-offset-2"
                        >
                          ?
                        </button>
                      </div>
                      <select
                        className="input-field"
                        value={settingsForm.sprintDurationWeeks}
                        onChange={(event) =>
                          { setSettingsForm((current) => ({
                            ...current,
                            sprintDurationWeeks: Number(event.target.value)
                          })); }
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
                          onClick={() => { setActiveProjectSettingHelp('story_point_scale'); }}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-sm font-semibold text-[color:var(--brand-deep)] transition hover:border-[color:var(--brand)] hover:bg-[color:var(--brand-soft)] focus:outline-none focus:ring-2 focus:ring-[color:var(--brand)] focus:ring-offset-2"
                        >
                          ?
                        </button>
                      </div>
                      <select
                        className="input-field"
                        value={settingsForm.storyPointScale}
                        onChange={(event) =>
                          { setSettingsForm((current) => ({
                            ...current,
                            storyPointScale: event.target.value
                          })); }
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
                          onClick={() => { setActiveProjectSettingHelp('hours_per_day'); }}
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
                          { setSettingsForm((current) => ({
                            ...current,
                            defaultHoursPerDay: Number(event.target.value)
                          })); }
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
                          onClick={() => { setShowDefinitionOfDoneHelp(true); }}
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
                          { setSettingsForm((current) => ({
                            ...current,
                            definitionOfDone: event.target.value
                          })); }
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
                                  { setSettingsForm((current) => ({
                                    ...current,
                                    workingDays: event.target.checked
                                      ? [...current.workingDays, day]
                                      : current.workingDays.filter((value) => value !== day)
                                  })); }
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
                      <button
                        className="btn-primary min-w-40"
                        type="button"
                        disabled={pending || settingsSaveState === 'saving'}
                        onClick={submitProjectSettings}
                      >
                        {settingsSaveState === 'saving' ? 'Saving...' : 'Save settings'}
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
                      onClick={() => { setIsMemberEmployeePickerOpen((current) => !current); }}
                      className="input-field flex w-full items-center justify-between text-left"
                    >
                      <span className="truncate">{selectedMemberEmployeeLabel}</span>
                      <span aria-hidden="true" className="ml-3 shrink-0 text-xs text-[color:var(--text-muted)]">
                        {isMemberEmployeePickerOpen ? '^' : 'v'}
                      </span>
                    </button>
                    {isMemberEmployeePickerOpen ? (
                      <div className="absolute z-40 mt-2 w-full rounded-[1.1rem] border bg-white p-3 shadow-[0_16px_40px_rgba(15,23,42,0.12)]" style={{ borderColor: 'var(--border)' }}>
                        <input
                          autoFocus
                          className="input-field"
                          value={memberSearchQuery}
                          onChange={(event) => { setMemberSearchQuery(event.target.value); }}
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
                              { setMemberEditForm((current) => ({ ...current, role: event.target.value })); }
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
                                { setMemberEditForm((current) => ({
                                  ...current,
                                  allocationPercent: Number(event.target.value)
                                })); }
                              }
                            />
                            <input
                              className="input-field"
                              type="number"
                              min={1}
                              max={24}
                              value={memberEditForm.hoursPerDay}
                              onChange={(event) =>
                                { setMemberEditForm((current) => ({
                                  ...current,
                                  hoursPerDay: Number(event.target.value)
                                })); }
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
                            <button className="btn-secondary" type="button" onClick={() => { startEditMember(member); }}>
                              Edit
                            </button>
                            <button className="btn-secondary" type="button" onClick={() => { removeMember(member.id); }}>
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

            {((normalizedMode === 'backlog' &&
              workspace.permissions.canManageBacklog &&
              (isStoryComposerOpen || isEpicComposerOpen)) ||
              (normalizedMode === 'sprints' &&
                workspace.permissions.canManageBacklog &&
                isStoryComposerOpen) ||
              (normalizedMode === 'board' &&
                workspace.permissions.canManageBacklog &&
                isStoryComposerOpen)) ? (
              <>
                <button
                  type="button"
                  aria-label="Close backlog drawer"
                  className="app-drawer-backdrop"
                  onClick={closeComposerDrawer}
                />
                <aside className="story-composer-drawer">
                  <div className="story-composer-drawer-layout">
                    <div className="story-composer-drawer-header flex items-start justify-between gap-4">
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
                        onClick={closeComposerDrawer}
                      >
                        Close
                      </button>
                    </div>

                    <div className="story-composer-drawer-body">
                      {normalizedMode === 'backlog' && isEpicComposerOpen ? (
                        <div className="space-y-5">
                          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_11rem_11rem]">
                            <input
                              className="input-field"
                              value={epicForm.name}
                              onChange={(event) =>
                                { setEpicForm((current) => ({ ...current, name: event.target.value })); }
                              }
                              placeholder="Epic name"
                            />
                            <input
                              className="input-field"
                              value={epicForm.description}
                              onChange={(event) =>
                                { setEpicForm((current) => ({ ...current, description: event.target.value })); }
                              }
                              placeholder="Epic description"
                            />
                            <input
                              className="input-field"
                              type="date"
                              value={epicForm.startDate}
                              onChange={(event) =>
                                { setEpicForm((current) => ({ ...current, startDate: event.target.value })); }
                              }
                            />
                            <input
                              className="input-field"
                              type="date"
                              value={epicForm.targetDate}
                              onChange={(event) =>
                                { setEpicForm((current) => ({ ...current, targetDate: event.target.value })); }
                              }
                            />
                          </div>
                        </div>
                      ) : null}

                      {isStoryComposerOpen ? (
                        <div className="space-y-6">
                          {storyDrawerError ? <div className="status-pill-warning">{storyDrawerError}</div> : null}
                          <label className="space-y-2 text-sm font-medium">
                            <FormLabel required>Story title</FormLabel>
                            <input
                              className="input-field"
                              value={storyForm.title}
                              onChange={(event) =>
                                { setStoryForm((current) => ({ ...current, title: event.target.value })); }
                              }
                              placeholder="As an employee, I can apply for leave from mobile"
                            />
                          </label>

                          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                            <div className="space-y-6">
                              <RichTextEditor
                                label="Description"
                                value={storyForm.description}
                                onChange={(description) => {
                                  setStoryInlineError(null);
                                  setStoryForm((current) => ({ ...current, description }));
                                }}
                                placeholder="As a Candidate, I want to apply online through the career portal so that I can submit my profile for consideration."
                                helperText="Keep description outcome-focused and easy to scan."
                                minHeightClassName="min-h-[10rem]"
                                errorText={storyInlineError}
                                characterCount={storyDescriptionCount}
                                maxCharacters={5000}
                              />

                              <section className="story-composer-section">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="section-label">Acceptance criteria</p>
                                  <p className="text-xs text-[color:var(--text-muted)]">{acceptanceCriteriaLines.length}/10 saved lines</p>
                                </div>
                                <div className="mt-4">
                                  <RichTextEditor
                                    label=""
                                    value={storyForm.acceptanceCriteria}
                                    onChange={(acceptanceCriteria) =>
                                      { setStoryForm((current) => ({ ...current, acceptanceCriteria })); }
                                    }
                                    placeholder="Candidate can upload resume and enter profile details."
                                    helperText="Use bullets or numbered points. The first 10 clear lines are saved as acceptance criteria."
                                    minHeightClassName="min-h-[12rem]"
                                    errorText={
                                      acceptanceCriteriaInputLineCount > 10
                                        ? 'Only the first 10 lines are saved as acceptance criteria.'
                                        : null
                                    }
                                  />
                                </div>
                              </section>

                              <section className="story-composer-section">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <p className="section-label">Attachments</p>
                                  <div className="flex items-center gap-2">
                                    {storyComposerSectionsEnabled ? (
                                      <p className="text-xs text-[color:var(--text-muted)]">{composerAttachments.length} files</p>
                                    ) : null}
                                    <input
                                      ref={storyAttachmentInputRef}
                                      type="file"
                                      className="hidden"
                                      onChange={onStoryAttachmentFileSelected}
                                      disabled={!composerCanManageAttachments || storyAttachmentUploading}
                                    />
                                    <button
                                      className="btn-secondary !text-xs"
                                      type="button"
                                      onClick={() => storyAttachmentInputRef.current?.click()}
                                      disabled={!composerCanManageAttachments || storyAttachmentUploading}
                                    >
                                      {storyAttachmentUploading ? 'Uploading...' : 'Add attachment'}
                                    </button>
                                  </div>
                                </div>
                                {!storyComposerSectionsEnabled ? (
                                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">Save story first to enable this section.</p>
                                ) : isComposerStoryDetailLoading ? (
                                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">Loading story attachments...</p>
                                ) : composerAttachments.length ? (
                                  <div className="mt-4 overflow-hidden rounded-2xl border border-[color:var(--border)]">
                                    {composerAttachments.map((attachment) => (
                                      <div
                                        key={attachment.id}
                                        className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border)] px-3 py-3 first:border-t-0"
                                      >
                                        <div className="min-w-0 flex-1">
                                          <a
                                            href={attachment.fileUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="block truncate text-sm font-semibold text-slate-900 hover:underline"
                                            title={attachment.fileName}
                                          >
                                            {attachment.fileName}
                                          </a>
                                          <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                            {formatFileSize(attachment.fileSizeBytes)}
                                            {attachment.mimeType ? ` / ${attachment.mimeType}` : ''}
                                            {` / ${attachment.uploadedBy.displayName} / `}
                                            {new Date(attachment.createdAt).toLocaleString()}
                                          </p>
                                        </div>
                                        {attachment.permissions.canDelete ? (
                                          <button
                                            className="btn-secondary !py-2 !px-3 !text-xs"
                                            type="button"
                                            onClick={() => { removeStoryAttachment(attachment.id); }}
                                            disabled={storyAttachmentRemovingId === attachment.id}
                                          >
                                            {storyAttachmentRemovingId === attachment.id ? 'Removing...' : 'Remove'}
                                          </button>
                                        ) : null}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                                    No story attachments yet.
                                  </p>
                                )}
                              </section>
                            </div>

                            <div className="story-composer-details-panel lg:sticky lg:top-0 lg:self-start">
                              <p className="section-label">Details</p>
                              <div className="mt-4 space-y-4">
                                <label className="space-y-2 text-sm font-medium">
                                  <FormLabel>Status</FormLabel>
                                  <input className="input-field bg-slate-100" value={composerStatusLabel} disabled />
                                </label>
                                <label className="space-y-2 text-sm font-medium">
                                  <FormLabel>Assignee</FormLabel>
                                  <select
                                    className="input-field"
                                    value={storyForm.assignedProjectMemberId}
                                    onChange={(event) =>
                                      { setStoryForm((current) => ({
                                        ...current,
                                        assignedProjectMemberId: event.target.value
                                      })); }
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
                                  <FormLabel>Priority</FormLabel>
                                  <select
                                    className="input-field"
                                    value={storyForm.priority}
                                    onChange={(event) =>
                                      { setStoryForm((current) => ({ ...current, priority: event.target.value })); }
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
                                  <FormLabel>Story points</FormLabel>
                                  <input
                                    className="input-field"
                                    value={storyForm.storyPoints}
                                    onChange={(event) =>
                                      { setStoryForm((current) => ({ ...current, storyPoints: event.target.value })); }
                                    }
                                    placeholder="5"
                                  />
                                </label>
                                <label className="space-y-2 text-sm font-medium">
                                  <FormLabel>Epic</FormLabel>
                                  <select
                                    className="input-field"
                                    value={storyForm.epicId}
                                    onChange={(event) =>
                                      { setStoryForm((current) => ({ ...current, epicId: event.target.value })); }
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
                                      { setStoryForm((current) => ({ ...current, storyType: event.target.value })); }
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
                                  <FormLabel>Sprint</FormLabel>
                                  <input className="input-field bg-slate-100" value={composerSprintLabel} disabled />
                                </label>
                                <label className="space-y-2 text-sm font-medium">
                                  <FormLabel>Due date</FormLabel>
                                  <input className="input-field bg-slate-100" value="Available after story schema update" disabled />
                                </label>
                                <label className="space-y-2 text-sm font-medium">
                                  <FormLabel>Labels</FormLabel>
                                  <input
                                    className="input-field"
                                    value={storyForm.labels}
                                    onChange={(event) =>
                                      { setStoryForm((current) => ({ ...current, labels: event.target.value })); }
                                    }
                                    placeholder="mobile, leave, approval"
                                  />
                                </label>
                              </div>
                            </div>
                          </div>

                          <section className="story-composer-section">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <p className="section-label">Tasks</p>
                              <div className="flex items-center gap-2">
                                <p className="text-xs text-[color:var(--text-muted)]">{composerTasks.length} items</p>
                                <button
                                  className="btn-secondary !text-xs"
                                  type="button"
                                  disabled={!composerCanCreateTasks}
                                  onClick={() => {
                                    setIsStoryComposerTaskQuickAddOpen((current) => !current);
                                    if (editingStoryId) {
                                      setTaskForm((current) => ({ ...current, storyId: editingStoryId }));
                                    }
                                  }}
                                >
                                  {isStoryComposerTaskQuickAddOpen ? 'Hide add task' : '+ Add task'}
                                </button>
                              </div>
                            </div>
                            {!storyComposerSectionsEnabled ? (
                              <p className="mt-3 text-sm text-[color:var(--text-muted)]">Save story first to enable this section.</p>
                            ) : isComposerStoryDetailLoading ? (
                              <p className="mt-3 text-sm text-[color:var(--text-muted)]">Loading story tasks...</p>
                            ) : editingStoryId ? (
                              <div className="mt-4 space-y-4">
                                {isStoryComposerTaskQuickAddOpen ? (
                                  <div className="space-y-4 rounded-2xl border border-[color:var(--border)] p-4">
                                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_10rem_10rem]">
                                      <input
                                        className="input-field"
                                        value={taskForm.title}
                                        onChange={(event) =>
                                          { setTaskForm((current) => ({ ...current, title: event.target.value, storyId: editingStoryId })); }
                                        }
                                        placeholder="Task title"
                                        disabled={!composerCanCreateTasks}
                                      />
                                      <select
                                        className="input-field"
                                        value={taskForm.assigneeProjectMemberId}
                                        onChange={(event) =>
                                          { setTaskForm((current) => ({
                                            ...current,
                                            storyId: editingStoryId,
                                            assigneeProjectMemberId: event.target.value
                                          })); }
                                        }
                                        disabled={!composerCanCreateTasks}
                                      >
                                        <option value="">Unassigned</option>
                                        {workspace.members.map((member) => (
                                          <option key={member.id} value={member.id}>
                                            {member.employee.displayName}
                                          </option>
                                        ))}
                                      </select>
                                      <input
                                        className="input-field"
                                        value={taskForm.originalEstimateHours}
                                        onChange={(event) =>
                                          { setTaskForm((current) => ({
                                            ...current,
                                            storyId: editingStoryId,
                                            originalEstimateHours: event.target.value
                                          })); }
                                        }
                                        placeholder="Estimate (h)"
                                        disabled={!composerCanCreateTasks}
                                      />
                                      <input
                                        className="input-field"
                                        type="date"
                                        value={taskForm.dueDate}
                                        onChange={(event) =>
                                          { setTaskForm((current) => ({
                                            ...current,
                                            storyId: editingStoryId,
                                            dueDate: event.target.value
                                          })); }
                                        }
                                        disabled={!composerCanCreateTasks}
                                      />
                                      <select
                                        className="input-field"
                                        value={taskForm.priority}
                                        onChange={(event) =>
                                          { setTaskForm((current) => ({
                                            ...current,
                                            storyId: editingStoryId,
                                            priority: event.target.value
                                          })); }
                                        }
                                        disabled={!composerCanCreateTasks}
                                      >
                                        {priorityOptions.map((priority) => (
                                          <option key={priority} value={priority}>
                                            {labelize(priority)}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <textarea
                                      className="input-field min-h-24"
                                      value={taskForm.description}
                                      onChange={(event) =>
                                        { setTaskForm((current) => ({
                                          ...current,
                                          storyId: editingStoryId,
                                          description: event.target.value
                                        })); }
                                      }
                                      placeholder="Task description"
                                      disabled={!composerCanCreateTasks}
                                    />
                                    <div className="flex justify-end">
                                      <button
                                        className="btn-primary"
                                        type="button"
                                        onClick={submitTaskForActiveStory}
                                        disabled={pending || !composerCanCreateTasks}
                                      >
                                        Add task
                                      </button>
                                    </div>
                                  </div>
                                ) : null}
                                <div className="overflow-hidden rounded-2xl border border-[color:var(--border)]">
                                  <div className="hidden bg-slate-50 text-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--text-muted)] md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1fr)_9.5rem]">
                                    <p className="px-3 py-2.5">Work</p>
                                    <p className="px-3 py-2.5">Priority</p>
                                    <p className="px-3 py-2.5">Assignee</p>
                                    <p className="px-3 py-2.5">Status</p>
                                  </div>
                                  {composerTasks.length ? (
                                    composerTasks.map((task) => (
                                      <div
                                        key={task.id}
                                        className="grid border-t border-[color:var(--border)] bg-white first:border-t-0 md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1fr)_9.5rem]"
                                      >
                                        <button
                                          type="button"
                                          className="px-3 py-3 text-left hover:bg-slate-50"
                                          onClick={() => { openTaskDetailDrawer(task.id); }}
                                        >
                                          <p className="text-xs font-medium text-[color:var(--text-muted)]">{task.taskKey}</p>
                                          <p className="text-sm font-semibold text-slate-900">{task.title}</p>
                                        </button>
                                        <div className="px-3 py-3">
                                          <select
                                            className="input-field !h-9 !py-1 !text-xs"
                                            value={task.priority}
                                            onChange={(event) => { updateTaskPriority(task, event.target.value); }}
                                          >
                                            {priorityOptions.map((priority) => (
                                              <option key={priority} value={priority}>
                                                {labelize(priority)}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <div className="px-3 py-3">
                                          <select
                                            className="input-field !h-9 !py-1 !text-xs"
                                            value={task.assigneeProjectMemberId ?? ''}
                                            onChange={(event) => { assignTask(task.id, event.target.value); }}
                                          >
                                            <option value="">Unassigned</option>
                                            {workspace.members.map((member) => (
                                              <option key={member.id} value={member.id}>
                                                {member.employee.displayName}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <div className="px-3 py-3">
                                          <select
                                            className="input-field !h-9 !py-1 !text-xs"
                                            value={task.status}
                                            onChange={(event) => { updateTaskStatus(task.id, event.target.value); }}
                                          >
                                            {taskStatusOptions.map((status) => (
                                              <option key={status} value={status}>
                                                {labelize(status)}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      </div>
                                    ))
                                  ) : (
                                    <p className="px-3 py-4 text-sm text-[color:var(--text-muted)]">No tasks added yet.</p>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <p className="mt-3 text-sm text-[color:var(--text-muted)]">Story details are not available yet.</p>
                            )}
                          </section>

                          <section className="story-composer-section">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                              <p className="section-label">Activity</p>
                              <div className="story-composer-activity-tabs">
                                <button
                                  type="button"
                                  className={storyComposerActivityTab === 'all' ? 'btn-primary !py-2 !px-4 !text-xs' : 'btn-secondary !py-2 !px-4 !text-xs'}
                                  onClick={() => { setStoryComposerActivityTab('all'); }}
                                  disabled={!storyComposerSectionsEnabled}
                                >
                                  All
                                </button>
                                <button
                                  type="button"
                                  className={storyComposerActivityTab === 'comments' ? 'btn-primary !py-2 !px-4 !text-xs' : 'btn-secondary !py-2 !px-4 !text-xs'}
                                  onClick={() => { setStoryComposerActivityTab('comments'); }}
                                  disabled={!storyComposerSectionsEnabled}
                                >
                                  Comments
                                </button>
                                <button
                                  type="button"
                                  className={storyComposerActivityTab === 'history' ? 'btn-primary !py-2 !px-4 !text-xs' : 'btn-secondary !py-2 !px-4 !text-xs'}
                                  onClick={() => { setStoryComposerActivityTab('history'); }}
                                  disabled={!storyComposerSectionsEnabled}
                                >
                                  History
                                </button>
                                <button
                                  type="button"
                                  className={storyComposerActivityTab === 'work_log' ? 'btn-primary !py-2 !px-4 !text-xs' : 'btn-secondary !py-2 !px-4 !text-xs'}
                                  onClick={() => { setStoryComposerActivityTab('work_log'); }}
                                  disabled={!storyComposerSectionsEnabled}
                                >
                                  Work Log
                                </button>
                              </div>
                            </div>
                            {!storyComposerSectionsEnabled ? (
                              <p className="mt-3 text-sm text-[color:var(--text-muted)]">Save story first to enable this section.</p>
                            ) : isComposerStoryDetailLoading ? (
                              <p className="mt-3 text-sm text-[color:var(--text-muted)]">Loading story activity...</p>
                            ) : storyComposerActivityTab === 'comments' ? (
                              <div className="mt-4 space-y-3">
                                {composerStoryDetail?.comments.length ? (
                                  composerStoryDetail.comments.map((comment) => (
                                    <div key={comment.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                      <div className="flex items-center justify-between gap-3">
                                        <p className="font-semibold text-slate-900">{comment.author.displayName}</p>
                                        <p className="text-xs text-[color:var(--text-muted)]">
                                          {new Date(comment.updatedAt).toLocaleString()}
                                        </p>
                                      </div>
                                      {editingStoryCommentId === comment.id ? (
                                        <div className="mt-3 space-y-2">
                                          <textarea
                                            className="input-field min-h-24"
                                            value={editingStoryCommentBody}
                                            onChange={(event) => { setEditingStoryCommentBody(event.target.value); }}
                                          />
                                          <div className="flex gap-2">
                                            <button className="btn-primary !text-xs" type="button" onClick={saveStoryCommentEdit}>
                                              Save
                                            </button>
                                            <button
                                              className="btn-secondary !text-xs"
                                              type="button"
                                              onClick={() => {
                                                setEditingStoryCommentId(null);
                                                setEditingStoryCommentBody('');
                                              }}
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <>
                                          <p className="mt-2 text-[color:var(--text-muted)]">{comment.body}</p>
                                          {comment.permissions.canEdit ? (
                                            <button
                                              className="btn-secondary mt-2 !text-xs"
                                              type="button"
                                              onClick={() => {
                                                setEditingStoryCommentId(comment.id);
                                                setEditingStoryCommentBody(comment.body);
                                              }}
                                            >
                                              Edit
                                            </button>
                                          ) : null}
                                        </>
                                      )}
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-sm text-[color:var(--text-muted)]">No story comments yet.</p>
                                )}
                                <textarea
                                  className="input-field mt-3 min-h-24"
                                  value={storyCommentDraft}
                                  onChange={(event) => { setStoryCommentDraft(event.target.value); }}
                                  placeholder="Add a comment..."
                                  disabled={!composerStoryDetail?.permissions.canComment}
                                />
                                <div className="flex justify-end">
                                  <button
                                    className="btn-primary"
                                    type="button"
                                    onClick={submitStoryComment}
                                    disabled={!composerStoryDetail?.permissions.canComment}
                                  >
                                    Add comment
                                  </button>
                                </div>
                              </div>
                            ) : storyComposerActivityTab === 'all' ? (
                              <div className="mt-4 space-y-3">
                                {composerStoryDetail?.comments.length ? (
                                  composerStoryDetail.comments.slice(0, 3).map((comment) => (
                                    <div key={comment.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                      <div className="flex items-center justify-between gap-3">
                                        <p className="font-semibold text-slate-900">{comment.author.displayName}</p>
                                        <p className="text-xs text-[color:var(--text-muted)]">
                                          {new Date(comment.updatedAt).toLocaleString()}
                                        </p>
                                      </div>
                                      <p className="mt-2 text-[color:var(--text-muted)]">{comment.body}</p>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-sm text-[color:var(--text-muted)]">No story comments yet.</p>
                                )}
                                <div className="grid gap-3 md:grid-cols-2">
                                  <div className="rounded-2xl border border-[color:var(--border)] bg-white p-3 text-sm">
                                    <p className="text-[color:var(--text-muted)]">History events</p>
                                    <p className="mt-1 font-semibold text-slate-900">{composerActivity.length}</p>
                                  </div>
                                  <div className="rounded-2xl border border-[color:var(--border)] bg-white p-3 text-sm">
                                    <p className="text-[color:var(--text-muted)]">Logged time</p>
                                    <p className="mt-1 font-semibold text-slate-900">
                                      {composerWorkLogSummary.totalHours.toFixed(1)}h across {composerWorkLogSummary.entryCount} entries
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ) : storyComposerActivityTab === 'history' ? (
                              <div className="mt-4 space-y-3">
                                {composerActivity.length ? (
                                  composerActivity.map((entry) => (
                                    <div key={entry.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                      <div className="flex items-center justify-between gap-3">
                                        <p className="font-semibold text-slate-900">{entry.actor.displayName}</p>
                                        <p className="text-xs text-[color:var(--text-muted)]">
                                          {new Date(entry.createdAt).toLocaleString()}
                                        </p>
                                      </div>
                                      <p className="mt-2 text-[color:var(--text-muted)]">
                                        {labelize(entry.eventType.replace('scrum_', ''))}
                                      </p>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-sm text-[color:var(--text-muted)]">No story history recorded yet.</p>
                                )}
                              </div>
                            ) : (
                              <div className="mt-4 space-y-4">
                                <div className="grid gap-3 md:grid-cols-3">
                                  <div className="rounded-2xl bg-slate-50 p-3 text-sm">
                                    <p className="text-[color:var(--text-muted)]">Total logged</p>
                                    <p className="mt-1 font-semibold text-slate-900">
                                      {composerWorkLogSummary.totalHours.toFixed(1)}h
                                    </p>
                                  </div>
                                  <div className="rounded-2xl bg-slate-50 p-3 text-sm">
                                    <p className="text-[color:var(--text-muted)]">Entries</p>
                                    <p className="mt-1 font-semibold text-slate-900">{composerWorkLogSummary.entryCount}</p>
                                  </div>
                                  <div className="rounded-2xl bg-slate-50 p-3 text-sm">
                                    <p className="text-[color:var(--text-muted)]">Contributors</p>
                                    <p className="mt-1 font-semibold text-slate-900">{composerWorkLogSummary.contributors.length}</p>
                                  </div>
                                </div>
                                {composerWorkLogSummary.contributors.length ? (
                                  <div className="space-y-2">
                                    {composerWorkLogSummary.contributors.map((contributor) => (
                                      <div key={`${contributor.email}:${contributor.displayName}`} className="rounded-2xl border border-[color:var(--border)] bg-white p-3 text-sm">
                                        <div className="flex items-center justify-between gap-3">
                                          <p className="font-semibold text-slate-900">{contributor.displayName}</p>
                                          <p className="text-[color:var(--text-muted)]">{contributor.hours.toFixed(1)}h</p>
                                        </div>
                                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">{contributor.email}</p>
                                      </div>
                                    ))}
                                  </div>
                                ) : null}
                                {composerTimeLogs.length ? (
                                  <div className="space-y-2">
                                    {composerTimeLogs.map((entry) => (
                                      <div key={entry.id} className="rounded-2xl border border-[color:var(--border)] bg-white p-3 text-sm">
                                        <div className="flex items-center justify-between gap-3">
                                          <p className="font-semibold text-slate-900">{entry.employee.displayName}</p>
                                          <p className="text-[color:var(--text-muted)]">{entry.hours.toFixed(1)}h</p>
                                        </div>
                                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                          {new Date(entry.logDate).toLocaleDateString()} / {entry.description || 'No note added.'}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-sm text-[color:var(--text-muted)]">No work logs recorded for this story yet.</p>
                                )}
                              </div>
                            )}
                          </section>
                        </div>
                      ) : null}
                    </div>
                    <div className="story-composer-drawer-footer">
                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <button className="btn-secondary min-w-28" type="button" onClick={closeComposerDrawer}>
                          Cancel
                        </button>
                        {isStoryComposerOpen ? (
                          <button className="btn-primary min-w-40" type="button" disabled={pending} onClick={submitStory}>
                            {pending
                              ? 'Saving...'
                              : storyComposerMode === 'estimate'
                                ? 'Update story points'
                                : editingStoryId
                                  ? 'Update story'
                                  : 'Add story'}
                          </button>
                        ) : normalizedMode === 'backlog' && isEpicComposerOpen ? (
                          <button className="btn-primary min-w-40" type="button" disabled={pending} onClick={submitEpic}>
                            {pending ? 'Saving...' : editingEpicId ? 'Update epic' : 'Add epic'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </aside>
              </>
            ) : null}

            {normalizedMode === 'sprints' && workspace.permissions.canManageSprints ? (
              <SectionCard
                title="Sprint planning"
                description="Plan sprints and commit ready backlog items."
                actions={
                  <div className="flex flex-wrap items-center gap-2">
                    <Link className="btn-secondary" href={`/ess/projects/${workspace.project.id}/reports`}>
                      Report
                    </Link>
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
                  </div>
                }
              >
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
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-900">
                                {sprint.name} ({stories.length} work items)
                              </p>
                              {workspace.permissions.canManageSprints && sprint.status !== 'completed' ? (
                                <button className="btn-secondary" type="button" onClick={() => { startEditSprint(sprint); }}>
                                  Edit
                                </button>
                              ) : null}
                            </div>
                            <p className="text-sm text-[color:var(--text-muted)]">
                              Start: {formatDisplayDate(sprint.startDate)} / End: {formatDisplayDate(sprint.endDate)} / {labelize(sprint.status)}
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
                              <button className="btn-secondary" type="button" onClick={() => { startSprint(sprint.id); }}>
                                Start sprint
                              </button>
                            ) : null}
                            {workspace.permissions.canManageSprints && sprint.status === 'active' ? (
                              <button className="btn-secondary" type="button" onClick={() => { openSprintCompletionModal(sprint.id); }}>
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
                                    <button className="btn-secondary" type="button" onClick={() => { editStory(story); }}>
                                      Edit
                                    </button>
                                  ) : null}
                                  {workspace.permissions.canManageBacklog ? (
                                    <button className="btn-secondary" type="button" onClick={() => { estimateStory(story); }}>
                                      Estimate
                                    </button>
                                  ) : null}
                                  {workspace.permissions.canManageBacklog && story.sprintId ? (
                                    <button className="btn-secondary" type="button" onClick={() => { removeStoryFromSprintAction(story.id); }}>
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
                            { setSprintForm((current) => ({ ...current, startDate: event.target.value })); }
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
                            { setSprintForm((current) => ({ ...current, endDate: event.target.value })); }
                          }
                        />
                      </label>
                    </div>
                    <RichTextEditor
                      label="Sprint goal / planning notes"
                      value={sprintForm.goal}
                      onChange={(goal) =>
                        { setSprintForm((current) => ({ ...current, goal })); }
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

            {isMoveStorySprintPickerOpen ? (
              <>
                <button
                  type="button"
                  aria-label="Close move story drawer"
                  className="app-drawer-backdrop"
                  onClick={closeMoveStorySprintPicker}
                />
                <aside className="app-drawer-panel">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                        Move story to sprint
                      </h2>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Choose an active or upcoming sprint for this story.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary !px-4 !py-2"
                      onClick={closeMoveStorySprintPicker}
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-8 space-y-5">
                    <div className="rounded-[1.25rem] border bg-slate-50/70 p-4" style={{ borderColor: 'var(--border)' }}>
                      <p className="section-label">Story</p>
                      <p className="mt-2 font-semibold text-slate-900">
                        {movingStory ? `${movingStory.storyKey} / ${movingStory.title}` : 'Selected story'}
                      </p>
                    </div>
                    <label className="space-y-2 text-sm font-medium">
                      <FormLabel required>Target sprint</FormLabel>
                      <select
                        className="input-field"
                        value={moveStorySprintId}
                        onChange={(event) => { setMoveStorySprintId(event.target.value); }}
                      >
                        <option value="">Choose sprint</option>
                        {moveToSprintCandidates.map((sprint) => (
                          <option key={sprint.id} value={sprint.id}>
                            {sprint.name} / {labelize(sprint.status)} / {formatDisplayDate(sprint.startDate)} to {formatDisplayDate(sprint.endDate)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <button className="btn-secondary min-w-28" type="button" onClick={closeMoveStorySprintPicker}>
                        Cancel
                      </button>
                      <button
                        className="btn-primary min-w-40"
                        type="button"
                        disabled={pending || !moveStorySprintId}
                        onClick={confirmMoveStoryToSprint}
                      >
                        {pending ? 'Moving...' : 'Move to sprint'}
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
                        {formatDisplayDate(sprint.startDate)} to {formatDisplayDate(sprint.endDate)}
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
                          {(epic.startDate ? formatDisplayDate(epic.startDate) : 'No start date')} / {(epic.targetDate ? formatDisplayDate(epic.targetDate) : 'No target date')}
                        </p>
                        <p className="text-xs text-[color:var(--text-muted)]">{epic.description || 'No description'}</p>
                      </div>
                      {workspace.permissions.canManageBacklog ? (
                        <button className="btn-secondary" type="button" onClick={() => { editEpic(epic); }}>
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
                      setIsStoryComposerTaskQuickAddOpen(false);
                      setStoryComposerActivityTab('all');
                      setStoryDrawerError(null);
                      setStoryInlineError(null);
                      setEditingStoryId(null);
                      setStoryCommentDraft('');
                      setEditingStoryCommentId(null);
                      setEditingStoryCommentBody('');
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
                    }}
                  >
                    Add story
                  </button>
                ) : null
              }
            >
              {normalizedMode === 'backlog' ? (
                <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <input
                    className="input-field"
                    value={backlogFilters.search}
                    onChange={(event) =>
                      { setBacklogFilters((current) => ({ ...current, search: event.target.value })); }
                    }
                    placeholder="Search key, title, label, or assignee"
                  />
                  <select
                    className="input-field"
                    value={backlogFilters.epicId}
                    onChange={(event) =>
                      { setBacklogFilters((current) => ({ ...current, epicId: event.target.value })); }
                    }
                  >
                    <option value="all">All epics</option>
                    {workspace.epics.map((epic) => (
                      <option key={epic.id} value={epic.id}>
                        {epic.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input-field"
                    value={backlogFilters.assigneeProjectMemberId}
                    onChange={(event) =>
                      { setBacklogFilters((current) => ({
                        ...current,
                        assigneeProjectMemberId: event.target.value
                      })); }
                    }
                  >
                    <option value="all">All assignees</option>
                    <option value="">Unassigned</option>
                    {workspace.members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.employee.displayName}
                      </option>
                    ))}
                  </select>
                  <select
                    className="input-field"
                    value={backlogFilters.status}
                    onChange={(event) =>
                      { setBacklogFilters((current) => ({ ...current, status: event.target.value })); }
                    }
                  >
                    <option value="all">All statuses</option>
                    {backlogStatusOptions.map((status) => (
                      <option key={status} value={status}>
                        {labelize(status)}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="space-y-3">
                {(normalizedMode === 'sprints'
                  ? (activeSprintStories.length ? activeSprintStories : workspace.stories)
                  : filteredBacklogStories
                ).map((story) => (
                  <div
                    key={story.id}
                    className="surface-panel flex flex-wrap items-center justify-between gap-3 p-4"
                    draggable={normalizedMode === 'backlog' && workspace.permissions.canManageBacklog}
                    onDragStart={(event) => {
                      if (!(normalizedMode === 'backlog' && workspace.permissions.canManageBacklog)) {
                        return;
                      }
                      setDraggingStoryId(story.id);
                      event.dataTransfer.setData('text/plain', story.id);
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => { setDraggingStoryId(null); }}
                    onDragOver={(event) => {
                      if (normalizedMode === 'backlog' && workspace.permissions.canManageBacklog) {
                        event.preventDefault();
                      }
                    }}
                    onDrop={(event) => {
                      if (normalizedMode === 'backlog' && workspace.permissions.canManageBacklog) {
                        onBacklogStoryDrop(story.id, event);
                      }
                    }}
                  >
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
                          <button className="btn-secondary" type="button" onClick={() => { editStory(story); }}>
                            Edit
                          </button>
                        ) : null}
                        {normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                          <button className="btn-secondary" type="button" onClick={() => { estimateStory(story); }}>
                            Estimate
                          </button>
                        ) : null}
                        <button className="btn-secondary" type="button" onClick={() => { moveStoryToSprint(story.id); }}>
                          Move to sprint
                        </button>
                      </div>
                    ) : normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                      <div className="flex flex-wrap gap-2">
                        <button className="btn-secondary" type="button" onClick={() => { editStory(story); }}>
                          Edit
                        </button>
                        <button className="btn-secondary" type="button" onClick={() => { estimateStory(story); }}>
                          Estimate
                        </button>
                        {story.sprintId ? (
                          <button className="btn-secondary" type="button" onClick={() => { removeStoryFromSprintAction(story.id); }}>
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
            <SectionCard title="Story board" description="Active sprint stories only, with Jira-style status flow.">
              {!workspace.activeSprint ? (
                <div className="surface-panel space-y-3 p-5">
                  <p className="font-semibold text-slate-900">No active sprint is running.</p>
                  <p className="text-sm text-[color:var(--text-muted)]">
                    Start a sprint from Sprint planning to begin moving stories on this board.
                  </p>
                  <div>
                    <Link className="btn-secondary" href={`/ess/projects/${workspace.project.id}/sprints`}>
                      Open sprints tab
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="surface-panel p-4">
                    <p className="font-semibold text-slate-900">
                      {workspace.activeSprint.name} / {activeSprintBoardStories.length} stories
                    </p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Drag stories across columns or use the inline status selector. Click a story to open the Edit Story drawer.
                    </p>
                  </div>
                  <div className="surface-panel grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-6">
                    <input
                      className="input-field"
                      value={boardFilters.search}
                      onChange={(event) =>
                        { setBoardFilters((current) => ({ ...current, search: event.target.value })); }
                      }
                      placeholder="Search task, story, assignee"
                    />
                    <select
                      className="input-field"
                      value={boardFilters.ownership}
                      onChange={(event) =>
                        { setBoardFilters((current) => ({ ...current, ownership: event.target.value })); }
                      }
                    >
                      <option value="all">All ownership</option>
                      <option value="mine">My tasks</option>
                      <option value="unassigned">Unassigned</option>
                    </select>
                    <select
                      className="input-field"
                      value={boardFilters.assigneeProjectMemberId}
                      onChange={(event) =>
                        { setBoardFilters((current) => ({
                          ...current,
                          assigneeProjectMemberId: event.target.value
                        })); }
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
                      className="input-field"
                      value={boardFilters.priority}
                      onChange={(event) =>
                        { setBoardFilters((current) => ({ ...current, priority: event.target.value })); }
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
                      className="input-field"
                      value={boardFilters.blocked}
                      onChange={(event) =>
                        { setBoardFilters((current) => ({ ...current, blocked: event.target.value })); }
                      }
                    >
                      <option value="all">All blockers</option>
                      <option value="blocked">Blocked only</option>
                      <option value="unblocked">Unblocked only</option>
                    </select>
                    <select
                      className="input-field"
                      value={boardFilters.due}
                      onChange={(event) =>
                        { setBoardFilters((current) => ({ ...current, due: event.target.value })); }
                      }
                    >
                      <option value="all">All due dates</option>
                      <option value="today">Due today</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </div>
                  <div className="grid gap-4 xl:grid-cols-4">
                    {storyBoardColumns.map((column) => (
                      <div
                        key={column.id}
                        className="surface-panel min-h-40 p-4"
                        onDragOver={(event) => { event.preventDefault(); }}
                        onDrop={(event) => { onStoryCardDrop(column.id, event); }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <p className="section-label">{column.title}</p>
                            <div
                              className="relative"
                              onMouseEnter={() => { setOpenBoardColumnHelpId(column.id); }}
                              onMouseLeave={() =>
                                { setOpenBoardColumnHelpId((current) =>
                                  current === column.id ? null : current
                                ); }
                              }
                            >
                              <button
                                type="button"
                                aria-label={`Help for ${column.title}`}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[color:var(--border)] text-[10px] font-semibold text-[color:var(--text-muted)] transition hover:border-[color:var(--brand)] hover:text-[color:var(--brand-deep)]"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setOpenBoardColumnHelpId((current) =>
                                    current === column.id ? null : column.id
                                  );
                                }}
                              >
                                i
                              </button>
                              {openBoardColumnHelpId === column.id ? (
                                <div className="absolute left-0 top-7 z-20 w-64 rounded-xl border border-[color:var(--border)] bg-white p-3 text-xs leading-5 text-[color:var(--text-muted)] shadow-[0_16px_32px_rgba(15,23,42,0.12)]">
                                  <p className="font-semibold text-slate-900">{column.title}</p>
                                  <p className="mt-1">{column.help}</p>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                            {boardStoriesByColumn[column.id].length}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">{column.description}</p>
                        <div className="mt-4 space-y-3">
                          {boardStoriesByColumn[column.id].length ? (
                            boardStoriesByColumn[column.id].map((story) => (
                              <div
                                key={story.id}
                                className="cursor-pointer rounded-2xl border border-[color:var(--border)] bg-white p-3"
                                draggable={canMoveBoardStories}
                                onDragStart={(event) => {
                                  if (!canMoveBoardStories) {
                                    return;
                                  }
                                  setDraggingStoryId(story.id);
                                  event.dataTransfer.setData('text/plain', story.id);
                                  event.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragEnd={() => { setDraggingStoryId(null); }}
                                onClick={() => { editStory(story); }}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    editStory(story);
                                  }
                                }}
                                role="button"
                                tabIndex={0}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-semibold text-slate-900">{story.storyKey}</p>
                                  <span className={priorityPillClassName(story.priority)}>
                                    {labelize(story.priority)}
                                  </span>
                                </div>
                                <p className="mt-1 text-sm text-slate-900">{story.title}</p>
                                <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                  {story.storyPoints ?? 0} points / {story.taskCount} tasks / {story.assignee?.displayName ?? 'Unassigned'}
                                </p>
                                <div
                                  className="mt-3"
                                  onClick={(event) => { event.stopPropagation(); }}
                                  onKeyDown={(event) => { event.stopPropagation(); }}
                                >
                                  <select
                                    className="input-field !py-1.5 !text-xs"
                                    value={resolveStoryBoardColumn(story)}
                                    disabled={!canMoveBoardStories}
                                    onChange={(event) =>
                                      { updateStoryBoardStatus(story.id, event.target.value as StoryBoardColumn); }
                                    }
                                  >
                                    <option value="to_do">To Do</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="in_review">In Review</option>
                                    <option value="done">Done</option>
                                  </select>
                                </div>
                              </div>
                            ))
                          ) : (
                            <p className="rounded-2xl border border-dashed border-[color:var(--border)] bg-white/70 px-3 py-4 text-sm text-[color:var(--text-muted)]">
                              No stories in this column.
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="surface-panel p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <p className="section-label">Active sprint tasks</p>
                      <p className="text-xs text-[color:var(--text-muted)]">{filteredBoardTasks.length} tasks</p>
                    </div>
                    <div className="space-y-3">
                      {filteredBoardTasks.length ? (
                        filteredBoardTasks.map((task) => (
                          <div key={task.id} className="rounded-2xl border border-[color:var(--border)] bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900">{task.taskKey} / {task.title}</p>
                              <span className={priorityPillClassName(task.priority)}>{labelize(task.priority)}</span>
                            </div>
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              {labelize(task.status)} / {task.assignee?.displayName ?? 'Unassigned'} / {task.story?.storyKey ?? 'No story'}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button className="btn-secondary" type="button" onClick={() => { openTaskDetailDrawer(task.id); }}>
                                Open
                              </button>
                              {task.isBlocked || task.status === 'blocked' ? (
                                <button className="btn-secondary" type="button" onClick={() => { unblockTask(task.id); }}>
                                  Unblock
                                </button>
                              ) : (
                                <button className="btn-secondary" type="button" onClick={() => { blockTask(task.id); }}>
                                  Block
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-[color:var(--text-muted)]">
                          No tasks match the active board filters.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </SectionCard>
            ) : null}

            {isTaskDetailDrawerOpen ? (
              <>
                <button
                  type="button"
                  aria-label="Close task drawer"
                  className="app-drawer-backdrop"
                  onClick={closeTaskDetailDrawer}
                />
                <aside className="app-drawer-panel">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="section-label">Task details</p>
                      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                        {taskDetail ? `${taskDetail.task.taskKey} / ${taskDetail.task.title}` : 'Loading task'}
                      </h2>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn-secondary !px-4 !py-2" onClick={closeTaskDetailDrawer}>
                        Close
                      </button>
                    </div>
                  </div>

                  {!taskDetail ? (
                    <p className="mt-8 text-sm text-[color:var(--text-muted)]">Loading task details...</p>
                  ) : (
                    <div className="mt-8 space-y-6">
                      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                        <div className="space-y-6">
                          <label className="space-y-2 text-sm font-medium">
                            <FormLabel required>Task title</FormLabel>
                            <input
                              className="input-field"
                              value={taskEditForm.title}
                              onChange={(event) =>
                                { setTaskEditForm((current) => ({ ...current, title: event.target.value })); }
                              }
                              disabled={!taskDetail.permissions.canEdit}
                            />
                          </label>
                          <RichTextEditor
                            label="Description"
                            value={taskEditForm.description}
                            onChange={(description) => { setTaskEditForm((current) => ({ ...current, description })); }}
                            placeholder="Clarify the task scope, dependencies, and done criteria."
                            helperText="Keep it practical and action-oriented for the assignee."
                            minHeightClassName="min-h-[12rem]"
                            disabled={!taskDetail.permissions.canEdit}
                          />
                        </div>
                        <div className="story-composer-details-panel lg:sticky lg:top-0 lg:self-start">
                          <p className="section-label">Details</p>
                          <div className="mt-4 space-y-4">
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Status</FormLabel>
                              <select
                                className="input-field"
                                value={taskDetail.task.status}
                                onChange={(event) => { updateTaskStatus(taskDetail.task.id, event.target.value); }}
                              >
                                {taskStatusOptions.map((status) => (
                                  <option key={status} value={status}>
                                    {labelize(status)}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Assignee</FormLabel>
                              <select
                                className="input-field"
                                value={taskEditForm.assigneeProjectMemberId}
                                onChange={(event) => {
                                  setTaskEditForm((current) => ({
                                    ...current,
                                    assigneeProjectMemberId: event.target.value
                                  }));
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
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Priority</FormLabel>
                              <select
                                className="input-field"
                                value={taskEditForm.priority}
                                onChange={(event) =>
                                  { setTaskEditForm((current) => ({ ...current, priority: event.target.value })); }
                                }
                                disabled={!taskDetail.permissions.canEdit}
                              >
                                {priorityOptions.map((priority) => (
                                  <option key={priority} value={priority}>
                                    {labelize(priority)}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Story</FormLabel>
                              <input
                                className="input-field bg-slate-100"
                                value={`${taskDetail.task.story?.storyKey ?? 'No story'} / ${taskDetail.task.story?.title ?? ''}`}
                                disabled
                              />
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Due date</FormLabel>
                              <input
                                className="input-field"
                                type="date"
                                value={taskEditForm.dueDate}
                                onChange={(event) =>
                                  { setTaskEditForm((current) => ({ ...current, dueDate: event.target.value })); }
                                }
                                disabled={!taskDetail.permissions.canEdit}
                              />
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Original estimate (h)</FormLabel>
                              <input
                                className="input-field"
                                value={taskEditForm.originalEstimateHours}
                                onChange={(event) =>
                                  { setTaskEditForm((current) => ({
                                    ...current,
                                    originalEstimateHours: event.target.value
                                  })); }
                                }
                                disabled={!taskDetail.permissions.canEdit}
                              />
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                              <FormLabel>Remaining (h)</FormLabel>
                              <input
                                className="input-field"
                                value={taskEditForm.remainingEstimateHours}
                                onChange={(event) =>
                                  { setTaskEditForm((current) => ({
                                    ...current,
                                    remainingEstimateHours: event.target.value
                                  })); }
                                }
                                disabled={!taskDetail.permissions.canEdit}
                              />
                            </label>
                            {taskDetail.task.blockerDescription ? (
                              <p className="text-sm text-[color:var(--text-muted)]">
                                Blocker:{' '}
                                <span className="font-semibold text-red-600">{taskDetail.task.blockerDescription}</span>
                              </p>
                            ) : null}
                          </div>
                          <div className="mt-5 flex flex-wrap gap-3">
                            {taskDetail.task.isBlocked || taskDetail.task.status === 'blocked' ? (
                              <button className="btn-secondary" type="button" onClick={() => { unblockTask(taskDetail.task.id); }}>
                                Unblock task
                              </button>
                            ) : (
                              <button className="btn-secondary" type="button" onClick={() => { blockTask(taskDetail.task.id); }}>
                                Mark blocked
                              </button>
                            )}
                            <button
                              className="btn-primary min-w-40"
                              type="button"
                              onClick={saveTaskDetail}
                              disabled={!taskDetail.permissions.canEdit}
                            >
                              Save task
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="surface-panel p-4">
                        <div className="flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                          <p className="section-label">Activity</p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className={taskDrawerActivityTab === 'comments' ? 'btn-primary !py-2 !px-4' : 'btn-secondary !py-2 !px-4'}
                              onClick={() => { setTaskDrawerActivityTab('comments'); }}
                            >
                              Comments
                            </button>
                            <button
                              type="button"
                              className={taskDrawerActivityTab === 'history' ? 'btn-primary !py-2 !px-4' : 'btn-secondary !py-2 !px-4'}
                              onClick={() => { setTaskDrawerActivityTab('history'); }}
                            >
                              History
                            </button>
                            <button
                              type="button"
                              className={taskDrawerActivityTab === 'work_log' ? 'btn-primary !py-2 !px-4' : 'btn-secondary !py-2 !px-4'}
                              onClick={() => { setTaskDrawerActivityTab('work_log'); }}
                            >
                              Work log
                            </button>
                          </div>
                        </div>

                        {taskDrawerActivityTab === 'comments' ? (
                          <div className="mt-4 space-y-3">
                            {taskComments.length ? (
                              taskComments.map((comment) => (
                                <div key={comment.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="font-semibold text-slate-900">{comment.author.displayName}</p>
                                    <p className="text-xs text-[color:var(--text-muted)]">
                                      {new Date(comment.updatedAt).toLocaleString()}
                                    </p>
                                  </div>
                                  {editingTaskCommentId === comment.id ? (
                                    <div className="mt-3 space-y-2">
                                      <textarea
                                        className="input-field min-h-24"
                                        value={editingTaskCommentBody}
                                        onChange={(event) => { setEditingTaskCommentBody(event.target.value); }}
                                      />
                                      <div className="flex gap-2">
                                        <button className="btn-primary !text-xs" type="button" onClick={saveTaskCommentEdit}>
                                          Save
                                        </button>
                                        <button
                                          className="btn-secondary !text-xs"
                                          type="button"
                                          onClick={() => {
                                            setEditingTaskCommentId(null);
                                            setEditingTaskCommentBody('');
                                          }}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <p className="mt-2 text-[color:var(--text-muted)]">{comment.body}</p>
                                      {comment.permissions.canEdit ? (
                                        <button
                                          className="btn-secondary mt-2 !text-xs"
                                          type="button"
                                          onClick={() => {
                                            setEditingTaskCommentId(comment.id);
                                            setEditingTaskCommentBody(comment.body);
                                          }}
                                        >
                                          Edit
                                        </button>
                                      ) : null}
                                    </>
                                  )}
                                </div>
                              ))
                            ) : (
                              <p className="text-sm text-[color:var(--text-muted)]">No comments for this task yet.</p>
                            )}
                            <textarea
                              className="input-field mt-4 min-h-24"
                              value={taskCommentDraft}
                              onChange={(event) => { setTaskCommentDraft(event.target.value); }}
                              placeholder="Add task comment"
                            />
                            <div className="mt-2 flex justify-end">
                              <button className="btn-primary" type="button" onClick={submitTaskComment}>
                                Add comment
                              </button>
                            </div>
                          </div>
                        ) : null}

                        {taskDrawerActivityTab === 'history' ? (
                          <div className="mt-4 space-y-3">
                            {taskDetail.activity.length ? (
                              taskDetail.activity.map((entry) => (
                                <div key={entry.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                  <div className="flex items-center justify-between gap-3">
                                    <p className="font-semibold text-slate-900">{entry.actor.displayName}</p>
                                    <p className="text-[color:var(--text-muted)]">
                                      {entry.createdAt.slice(0, 16).replace('T', ' ')}
                                    </p>
                                  </div>
                                  <p className="mt-2 text-[color:var(--text-muted)]">
                                    {labelize(entry.eventType.replace('scrum_', ''))}
                                  </p>
                                </div>
                              ))
                            ) : (
                              <p className="text-sm text-[color:var(--text-muted)]">No activity recorded yet.</p>
                            )}
                          </div>
                        ) : null}

                        {taskDrawerActivityTab === 'work_log' ? (
                          <div className="mt-4 space-y-4">
                            <div className="grid gap-3 md:grid-cols-3">
                              <div className="rounded-2xl bg-slate-50 p-3 text-sm">
                                <p className="text-[color:var(--text-muted)]">Original estimate</p>
                                <p className="mt-1 font-semibold text-slate-900">{taskDetail.task.originalEstimateHours ?? 0}h</p>
                              </div>
                              <div className="rounded-2xl bg-slate-50 p-3 text-sm">
                                <p className="text-[color:var(--text-muted)]">Logged time</p>
                                <p className="mt-1 font-semibold text-slate-900">{taskDetail.task.timeLoggedHours}h</p>
                              </div>
                              <div className="rounded-2xl bg-slate-50 p-3 text-sm">
                                <p className="text-[color:var(--text-muted)]">Remaining</p>
                                <p className="mt-1 font-semibold text-slate-900">{taskDetail.task.remainingEstimateHours}h</p>
                              </div>
                            </div>
                            <div className="grid gap-3 md:grid-cols-[9rem_9rem_minmax(0,1fr)_auto]">
                              <input className="input-field" value={taskDetail.task.taskKey} readOnly />
                              <input
                                className="input-field"
                                value={timeLogForm.hours}
                                onChange={(event) =>
                                  { setTimeLogForm((current) => ({
                                    ...current,
                                    taskId: taskDetail.task.id,
                                    hours: event.target.value
                                  })); }
                                }
                                placeholder="Hours"
                              />
                              <input
                                className="input-field"
                                value={timeLogForm.description}
                                onChange={(event) =>
                                  { setTimeLogForm((current) => ({
                                    ...current,
                                    taskId: taskDetail.task.id,
                                    description: event.target.value
                                  })); }
                                }
                                placeholder="What did you work on?"
                              />
                              <button className="btn-primary" type="button" onClick={() => { submitTimeLog(taskDetail.task.id); }}>
                                Log work
                              </button>
                            </div>
                            <div className="space-y-3">
                              {taskDetail.timeLogs.length ? (
                                taskDetail.timeLogs.map((entry) => (
                                  <div key={entry.id} className="rounded-2xl bg-slate-50 p-3 text-sm">
                                    <div className="flex items-center justify-between gap-3">
                                      <p className="font-semibold text-slate-900">{entry.employee.displayName}</p>
                                      <p className="text-[color:var(--text-muted)]">
                                        {formatDisplayDate(entry.logDate)} / {entry.hours}h
                                      </p>
                                    </div>
                                    <p className="mt-2 text-[color:var(--text-muted)]">{entry.description || 'No note added.'}</p>
                                  </div>
                                ))
                              ) : (
                                <p className="text-sm text-[color:var(--text-muted)]">No work logs yet.</p>
                              )}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                </aside>
              </>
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
                      value={velocityReport ? `${String(velocityReport.velocity.predictability)}%` : '0%'}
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

            </div>
          </div>
        </div>
        ) : showProjectWorkspaceLoading ? (
          <SectionCard title="Loading project workspace" description="Fetching project data and permissions.">
            <p className="text-sm text-[color:var(--text-muted)]">Please wait while the workspace loads.</p>
          </SectionCard>
        ) : activeProjectId ? (
          <SectionCard title="Project not loaded" description="We could not bootstrap this project workspace.">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-[color:var(--text-muted)]">
                Refresh the workspace to retry loading this project.
              </p>
              <button className="btn-secondary" type="button" onClick={() => { loadWorkspace(activeProjectId); }}>
                Retry load
              </button>
            </div>
          </SectionCard>
        ) : (
          <SectionCard title="Choose a project" description="Select a project to open its backlog, sprint board, and reports.">
            <p className="text-sm text-[color:var(--text-muted)]">No project selected.</p>
          </SectionCard>
        )
      ) : null}
      {isArchiveModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-[1.5rem] border bg-white p-6 shadow-[var(--shadow-lg)]" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-xl font-semibold text-slate-900">Archive project</h3>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              Archiving hides this project from active delivery views. Please provide a reason for audit history.
            </p>
            <textarea
              className="input-field mt-4 min-h-24"
              value={archiveReason}
              onChange={(event) => { setArchiveReason(event.target.value); }}
              placeholder="Reason for archiving"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button className="btn-secondary" type="button" onClick={() => { setIsArchiveModalOpen(false); }}>
                Cancel
              </button>
              <button className="btn-primary" type="button" onClick={confirmArchiveProject} disabled={!archiveReason.trim() || pending}>
                {pending ? 'Archiving...' : 'Archive project'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {pendingRemoveMemberDialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-[1.5rem] border bg-white p-6 shadow-[var(--shadow-lg)]" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-xl font-semibold text-slate-900">Remove member</h3>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              Removing this member revokes their project access. Provide a reason for audit history.
            </p>
            <textarea
              className="input-field mt-4 min-h-24"
              value={pendingRemoveMemberDialog.reason}
              onChange={(event) =>
                { setPendingRemoveMemberDialog((current) =>
                  current ? { ...current, reason: event.target.value } : current
                ); }
              }
              placeholder="Reason for removing this member"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button className="btn-secondary" type="button" onClick={() => { setPendingRemoveMemberDialog(null); }}>
                Cancel
              </button>
              <button
                className="btn-primary"
                type="button"
                onClick={confirmRemoveMember}
                disabled={!pendingRemoveMemberDialog.reason.trim() || pending}
              >
                {pending ? 'Removing...' : 'Remove member'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {pendingTaskBlockDialog ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-[1.5rem] border bg-white p-6 shadow-[var(--shadow-lg)]" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-xl font-semibold text-slate-900">Block task</h3>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              Add a blocker reason so assignees and leads can triage quickly.
            </p>
            <textarea
              className="input-field mt-4 min-h-24"
              value={pendingTaskBlockDialog.reason}
              onChange={(event) =>
                { setPendingTaskBlockDialog((current) =>
                  current ? { ...current, reason: event.target.value } : current
                ); }
              }
              placeholder="What is blocking this task?"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button className="btn-secondary" type="button" onClick={() => { setPendingTaskBlockDialog(null); }}>
                Cancel
              </button>
              <button className="btn-primary" type="button" onClick={confirmTaskBlock} disabled={!pendingTaskBlockDialog.reason.trim() || pending}>
                {pending ? 'Saving...' : 'Mark blocked'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {isComposerDiscardModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-[1.5rem] border bg-white p-6 shadow-[var(--shadow-lg)]" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-xl font-semibold text-slate-900">Discard draft?</h3>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              You have unsaved content in this drawer. If you continue, your draft will be lost.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button className="btn-secondary" type="button" onClick={() => { setIsComposerDiscardModalOpen(false); }}>
                Keep editing
              </button>
              <button className="btn-primary" type="button" onClick={confirmDiscardComposer}>
                Discard draft
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {isSprintCompletionModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-[1.5rem] border bg-white p-6 shadow-[var(--shadow-lg)]" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-xl font-semibold text-slate-900">Complete sprint</h3>
            <p className="mt-2 text-sm text-[color:var(--text-muted)]">
              Decide what to do with unfinished stories before completing this sprint.
            </p>
            <div className="mt-4 space-y-3">
              <select
                className="input-field"
                value={sprintCompletionForm.incompleteAction}
                onChange={(event) =>
                  { setSprintCompletionForm((current) => ({
                    ...current,
                    incompleteAction: event.target.value
                  })); }
                }
              >
                <option value="move_to_backlog">Move unfinished stories to backlog</option>
                <option value="move_to_sprint">Move unfinished stories to another sprint</option>
              </select>
              {sprintCompletionForm.incompleteAction === 'move_to_sprint' ? (
                <select
                  className="input-field"
                  value={sprintCompletionForm.targetSprintId}
                  onChange={(event) =>
                    { setSprintCompletionForm((current) => ({
                      ...current,
                      targetSprintId: event.target.value
                    })); }
                  }
                >
                  <option value="">Choose target sprint</option>
                  {workspace?.sprints
                    .filter((sprint) => sprint.id !== sprintToCompleteId && sprint.status !== 'completed')
                    .map((sprint) => (
                      <option key={sprint.id} value={sprint.id}>
                        {sprint.name} / {labelize(sprint.status)}
                      </option>
                    ))}
                </select>
              ) : null}
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button className="btn-secondary" type="button" onClick={closeSprintCompletionModal}>
                Cancel
              </button>
              <button
                className="btn-primary"
                type="button"
                disabled={
                  pending ||
                  !sprintToCompleteId ||
                  (sprintCompletionForm.incompleteAction === 'move_to_sprint' && !sprintCompletionForm.targetSprintId)
                }
                onClick={() => {
                  if (sprintToCompleteId) {
                    completeSprint(sprintToCompleteId);
                  }
                }}
              >
                {pending ? 'Completing...' : 'Complete sprint'}
              </button>
            </div>
          </div>
        </div>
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
                  onClick={() => { setShowDefinitionOfDoneHelp(false); }}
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
            onClick={() => { setShowDefinitionOfDoneHelp(false); }}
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
                  onClick={() => { setActiveProjectSettingHelp(null); }}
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
            onClick={() => { setActiveProjectSettingHelp(null); }}
            className="absolute inset-0 -z-10"
          />
        </div>
      ) : null}
    </div>
  );
}
