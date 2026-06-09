// Pure helpers, constants, and copy for the ESS Scrum project workspace. Extracted from
// scrum-projects-workspace.tsx so the container can focus on state and composition.

import type { Story, StoryBoardColumn, WorkspaceMode } from './scrum-workspace.types';

export const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    cache: 'no-store',
    credentials: 'include',
    headers
  });
  const data = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

export const roleOptions = ['product_owner', 'scrum_master', 'developer', 'qa', 'designer'];
export const storyTypeOptions = ['user_story', 'technical_story', 'bug', 'spike'];
export const priorityOptions = ['critical', 'high', 'medium', 'low'];
export const taskStatusOptions = ['to_do', 'in_progress', 'in_review', 'done', 'blocked'];
export const boardTaskStatusFilterOptions = ['to_do', 'in_progress', 'in_review', 'done'];
export const workingDayOptions = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
];
export const definitionOfDoneHelpItems = [
  'Development completed',
  'Code reviewed and approved',
  'Unit & QA testing passed',
  'No critical bugs open',
  'Documentation updated',
  'Successfully deployed on UAT',
  'Accepted by Product Owner'
];
export const projectSettingsHelpCopy = {
  sprint_duration: {
    title: 'Sprint duration',
    whatIsThis:
      'This is the default sprint length used when your team creates new sprints for the project.',
    howItWorks:
      'If this is set to 2 weeks, new sprint windows and planning cadence follow that rhythm. Teams can estimate backlog slices, set realistic goals, and review progress in predictable cycles.'
  },
  story_point_scale: {
    title: 'Story point scale',
    whatIsThis: 'This defines the estimation method your project uses for story effort.',
    howItWorks:
      'Fibonacci is better for uncertainty and complexity spread, while Linear works for simpler, more uniform work. The selected scale guides planning conversations, sprint commitment, and velocity trends throughout execution.'
  },
  hours_per_day: {
    title: 'Hours per day',
    whatIsThis: 'This sets the default daily capacity per person for sprint planning.',
    howItWorks:
      'The project uses this value to calculate available effort and help balance workload. For example, 6 hours/day leaves room for meetings and interruptions, which makes sprint commitments more realistic during delivery.'
  }
} as const;
export const projectTabs = [
  ['detail', 'Overview', ''],
  ['settings', 'Settings', '/settings'],
  ['members', 'Members', '/members'],
  ['backlog', 'Backlog', '/backlog'],
  ['sprints', 'Sprints', '/sprints'],
  ['board', 'Board', '/board'],
  ['reports', 'Reports', '/reports']
] as const;

export const storyBoardColumns: Array<{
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

export const pageCopy: Record<WorkspaceMode, { title: string; subtitle: string }> = {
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
    subtitle: 'Product Owner-owned backlog for creating, estimating, prioritizing, and preparing stories for sprint work.'
  },
  sprints: {
    title: 'Sprint planning',
    subtitle: 'Scrum Master-led sprint lifecycle with team commitment of ready backlog items.'
  },
  board: {
    title: 'Sprint board',
    subtitle: 'Track active sprint stories in To Do, In Progress, In Review, and Done as the team executes sprint work.'
  },
  reports: {
    title: 'Project reports',
    subtitle: 'Review delivery health, velocity, blockers, workload, and sprint progress.'
  }
};

export const labelize = (value?: string | null) =>
  (value ?? '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .trim() || 'Unknown';

export const formatFileSize = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
};

export const mapStoryStatusToBoardColumn = (status?: string | null): StoryBoardColumn => {
  if (status === 'in_review') {
    return 'in_review';
  }
  if (status === 'in_sprint') {
    return 'in_progress';
  }
  if (status === 'done') {
    return 'done';
  }
  return 'to_do';
};

export const mapBoardColumnToStoryStatus = (
  column: StoryBoardColumn
): 'sprint_ready' | 'in_sprint' | 'done' => {
  if (column === 'in_progress' || column === 'in_review') {
    return 'in_sprint';
  }
  if (column === 'done') {
    return 'done';
  }
  return 'sprint_ready';
};

export const priorityPillClassName = (priority: string) => {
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

export const escapeHtml = (input: string) =>
  input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const stripHtml = (value?: string | null) =>
  value
    ? value
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : '';

export const richTextToLines = (value: string) => {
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

export const richTextToPlainText = (value: string) => {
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

export const plainTextToRichText = (value: string) => {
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

export const sanitizeStoryComposerContent = (story: Story) => {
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
