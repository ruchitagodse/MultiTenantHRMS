'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FormLabel, PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import { RichTextEditor } from './workspace/RichTextEditor';
import { useScrumWorkspace } from './workspace/use-scrum-workspace';
import {
  definitionOfDoneHelpItems,
  formatFileSize,
  labelize,
  priorityOptions,
  priorityPillClassName,
  projectSettingsHelpCopy,
  roleOptions,
  boardTaskStatusFilterOptions,
  storyBoardColumns,
  storyTypeOptions,
  stripHtml,
  taskStatusOptions,
  workingDayOptions
} from './workspace/scrum-workspace.utils';
import type {
  ActivityEntry,
  ScrumProjectsWorkspaceProps,
  StoryBoardColumn,
} from './workspace/scrum-workspace.types';

const projectSidebarItems = [
  { mode: 'detail', label: 'Overview', suffix: '', shortLabel: 'OV' },
  { mode: 'settings', label: 'Settings', suffix: '/settings', shortLabel: 'ST' },
  { mode: 'members', label: 'Members', suffix: '/members', shortLabel: 'MB' },
  { mode: 'backlog', label: 'Backlog', suffix: '/backlog', shortLabel: 'BL' },
  { mode: 'sprints', label: 'Sprints', suffix: '/sprints', shortLabel: 'SP' },
  { mode: 'board', label: 'Board', suffix: '/board', shortLabel: 'BD' },
  { mode: 'reports', label: 'Reports', suffix: '/reports', shortLabel: 'RP' }
] as const;

const readActivityString = (entry: ActivityEntry, key: string) => {
  const value = entry.metadata[key];
  return typeof value === 'string' && value.trim().length ? value : null;
};

const readActivityNumber = (entry: ActivityEntry, key: string) => {
  const value = entry.metadata[key];
  return typeof value === 'number' ? value : null;
};

const formatStoryActivityMessage = (entry: ActivityEntry) => {
  switch (entry.eventType) {
    case 'scrum_story_created':
      return 'Story created';
    case 'scrum_story_updated':
      return 'Story details updated';
    case 'scrum_story_estimated': {
      const storyPoints = readActivityNumber(entry, 'storyPoints');
      return storyPoints === null ? 'Story points updated' : `Story points updated to ${String(storyPoints)}`;
    }
    case 'scrum_story_status_updated': {
      const fromStatus = readActivityString(entry, 'fromStatus');
      const toStatus = readActivityString(entry, 'toStatus');
      if (fromStatus && toStatus) {
        return `Story status changed from ${labelize(fromStatus)} to ${labelize(toStatus)}`;
      }
      if (toStatus) {
        return `Story status changed to ${labelize(toStatus)}`;
      }
      return 'Story status updated';
    }
    case 'scrum_story_reordered':
      return 'Story moved on the board';
    case 'scrum_story_removed_from_sprint':
      return 'Story removed from sprint';
    case 'scrum_story_comment_added':
      return 'Comment added to the story';
    case 'scrum_story_comment_updated':
      return 'Story comment updated';
    case 'scrum_story_attachment_added': {
      const fileName = readActivityString(entry, 'fileName');
      return fileName ? `Attachment added: ${fileName}` : 'Attachment added to the story';
    }
    case 'scrum_story_attachment_removed': {
      const fileName = readActivityString(entry, 'fileName');
      return fileName ? `Attachment removed: ${fileName}` : 'Attachment removed from the story';
    }
    case 'scrum_task_created':
      return 'Task created';
    case 'scrum_task_updated':
      return 'Task details updated';
    case 'scrum_task_status_changed': {
      const status = readActivityString(entry, 'status');
      return status ? `Task status changed to ${labelize(status)}` : 'Task status changed';
    }
    case 'scrum_task_blocked': {
      const blockerDescription = readActivityString(entry, 'blockerDescription');
      return blockerDescription ? `Task blocked: ${blockerDescription}` : 'Task marked as blocked';
    }
    case 'scrum_task_unblocked':
      return 'Task unblocked';
    case 'scrum_task_assignee_changed':
      return 'Task assignee updated';
    case 'scrum_task_comment_added':
      return 'Comment added to a task';
    case 'scrum_task_comment_updated':
      return 'Task comment updated';
    case 'scrum_task_time_logged': {
      const hours = readActivityNumber(entry, 'hours');
      return hours === null ? 'Time logged on the task' : `${String(hours)}h logged on the task`;
    }
    default:
      return labelize(entry.eventType.replace('scrum_', ''));
  }
};

const getStoryTypeVisual = (storyType?: string | null) => {
  switch (storyType) {
    case 'user_story':
      return { icon: '👤', label: 'User story' };
    case 'technical_story':
      return { icon: '⚙️', label: 'Technical story' };
    case 'bug':
      return { icon: '🐞', label: 'Bug' };
    case 'spike':
      return { icon: '🧪', label: 'Spike' };
    default:
      return { icon: '📝', label: 'Story' };
  }
};

export function ScrumProjectsWorkspaceView({
  initialProjectId,
  mode = 'list'
}: ScrumProjectsWorkspaceProps) {
  const [isProjectSidebarCollapsed, setIsProjectSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') {
      return false;
    }

    const storageKey = `scrum-project-sidebar-collapsed:${initialProjectId ?? 'global'}`;
    try {
      return window.localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });
  const {
    acceptanceCriteriaInputLineCount,
    acceptanceCriteriaLines,
    activeProjectId,
    activeProjectSettingHelp,
    activeSprintBoardStories,
    activeSprintStories,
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
    cancelSprintEdit,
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
    editEpic,
    editStory,
    editingEpicId,
    editingMemberId,
    editingSprintId,
    editingStoryCommentBody,
    editingStoryCommentId,
    editingStoryId,
    editingTaskCommentBody,
    editingTaskCommentId,
    effectiveMode,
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
    isStoryComposerOpen,
    isStoryComposerTaskQuickAddOpen,
    isTaskDetailDrawerOpen,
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
    projectForm,
    projects,
    removeMember,
    removeStoryAttachment,
    removeStoryFromSprintAction,
    resolveStoryBoardColumn,
    saveSprintEdit,
    saveStoryCommentEdit,
    saveTaskCommentEdit,
    saveTaskDetail,
    selectedMemberEmployeeLabel,
    setActiveProjectSettingHelp,
    setArchiveReason,
    setBacklogFilters,
    setBoardFilters,
    setDraggingStoryId,
    setEditingEpicId,
    setEditingSprintId,
    setEditingStoryCommentBody,
    setEditingStoryCommentId,
    setEditingStoryId,
    setEditingTaskCommentBody,
    setEditingTaskCommentId,
    setEpicForm,
    setIsArchiveModalOpen,
    setIsComposerDiscardModalOpen,
    setIsEpicComposerOpen,
    setIsMemberEmployeePickerOpen,
    setIsStoryComposerOpen,
    setIsStoryComposerTaskQuickAddOpen,
    setMemberEditForm,
    setMemberForm,
    setMemberFormMessage,
    setMemberSearchQuery,
    setMoveStorySprintId,
    setOpenBoardColumnHelpId,
    setPendingRemoveMemberDialog,
    setPendingTaskBlockDialog,
    setProjectForm,
    setSettingsForm,
    setSettingsInlineError,
    setShowDefinitionOfDoneHelp,
    setSprintCompletionForm,
    setSprintForm,
    setStoryCommentDraft,
    setStoryComposerActivityTab,
    setStoryComposerMode,
    setStoryDrawerError,
    setStoryForm,
    setStoryInlineError,
    setTaskCommentDraft,
    setTaskDrawerActivityTab,
    setTaskEditForm,
    setTaskForm,
    setTimeLogInlineError,
    setTimeLogForm,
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
    velocityReport,
    workspace
  } = useScrumWorkspace({ initialProjectId, mode });

  const canOpenStoryDrawer = Boolean(
    workspace &&
      (workspace.permissions.canManageBacklog ||
        workspace.permissions.canManageSprints ||
        workspace.currentMember)
  );
  const boardStatusFilterLabel =
    boardFilters.status === 'all' ? 'All statuses' : labelize(boardFilters.status);
  const composerCanEditStory = editingStoryId
    ? (composerStoryDetail?.permissions.canEditStory ??
      Boolean(workspace?.permissions.canManageBacklog))
    : Boolean(workspace?.permissions.canManageBacklog);

  useEffect(() => {
    const storageKey = `scrum-project-sidebar-collapsed:${initialProjectId ?? 'global'}`;
    try {
      window.localStorage.setItem(storageKey, String(isProjectSidebarCollapsed));
    } catch {
      // Ignore storage failures and keep the UI functional.
    }
  }, [initialProjectId, isProjectSidebarCollapsed]);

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
              <article
                key={project.id}
                className="group rounded-[1.5rem] border bg-white p-5 transition hover:-translate-y-0.5 hover:border-[color:var(--brand)] hover:shadow-[var(--shadow-md)]"
              >
                <Link href={`/ess/projects/${project.id}`} className="block">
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
                </Link>
                <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold">
                  <Link className="text-[color:var(--brand-deep)]" href={`/ess/projects/${project.id}`}>
                    Open workspace
                  </Link>
                  <Link className="text-[color:var(--brand-deep)]" href={`/ess/projects/${project.id}/reports`}>
                    Open reports
                  </Link>
                </div>
              </article>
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

            <div
              className={`grid gap-6 transition-[grid-template-columns] duration-300 ease-in-out ${
                isProjectSidebarCollapsed
                  ? 'xl:grid-cols-[5.5rem_minmax(0,1fr)]'
                  : 'xl:grid-cols-[18rem_minmax(0,1fr)]'
              }`}
            >
              <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
                <div
                  className={`surface-card overflow-hidden transition-all duration-300 ease-in-out ${
                    isProjectSidebarCollapsed ? 'p-3' : 'p-6'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="hidden xl:flex xl:justify-start">
                      <button
                        type="button"
                        className={`btn-secondary text-xs ${isProjectSidebarCollapsed ? 'w-10 px-0' : ''}`}
                        aria-expanded={!isProjectSidebarCollapsed}
                        aria-label={
                          isProjectSidebarCollapsed
                            ? 'Expand project navigation'
                            : 'Collapse project navigation'
                        }
                        onClick={() => {
                          setIsProjectSidebarCollapsed((current) => !current);
                        }}
                      >
                        <span aria-hidden="true">{isProjectSidebarCollapsed ? '>' : '<'}</span>
                        <span className={isProjectSidebarCollapsed ? 'xl:hidden' : ''}>
                          {isProjectSidebarCollapsed ? 'Expand' : 'Collapse'}
                        </span>
                      </button>
                    </div>
                    {projectSidebarItems.map((item) => (
                      isProjectSidebarCollapsed ? (
                        <Link
                          key={item.mode}
                          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border transition ${
                            activeTabMode === item.mode
                              ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                              : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:bg-slate-50'
                          }`}
                          href={`/ess/projects/${workspace.project.id}${item.suffix}`}
                          title={item.label}
                          aria-label={item.label}
                        >
                          <span
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border text-[11px] font-bold tracking-[0.12em] ${
                              activeTabMode === item.mode
                                ? 'border-[color:var(--brand)] bg-white text-[color:var(--brand-deep)]'
                                : 'border-[color:var(--border)] bg-slate-50 text-slate-600'
                            }`}
                          >
                            {item.shortLabel}
                          </span>
                        </Link>
                      ) : (
                        <Link
                          key={item.mode}
                          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                            activeTabMode === item.mode
                              ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-deep)]'
                              : 'border-[color:var(--border)] bg-white text-[color:var(--text-muted)] hover:bg-slate-50'
                          } justify-between`}
                          href={`/ess/projects/${workspace.project.id}${item.suffix}`}
                        >
                          <span
                            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-[11px] font-bold tracking-[0.12em] ${
                              activeTabMode === item.mode
                                ? 'border-[color:var(--brand)] bg-white text-[color:var(--brand-deep)]'
                                : 'border-[color:var(--border)] bg-slate-50 text-slate-600'
                            }`}
                          >
                            {item.shortLabel}
                          </span>
                          <span>{item.label}</span>
                          <span aria-hidden="true">&gt;</span>
                        </Link>
                      )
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
                description="Product Owner space for shaping, estimating, and prioritizing backlog stories before sprint commitment."
              >
                <></>
              </SectionCard>
            ) : null}

            {normalizedMode === 'backlog' && !workspace.permissions.canManageBacklog ? (
              <SectionCard title="Backlog" description="You can view stories, but cannot change backlog planning.">
                <p className="text-sm text-[color:var(--text-muted)]">
                  Ask the Product Owner if a story needs to be added, edited, estimated, or reprioritized.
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
                canOpenStoryDrawer &&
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
                            ? !composerCanEditStory && editingStoryId
                              ? 'Story details'
                              : storyComposerMode === 'estimate'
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
                          {!composerCanEditStory && editingStoryId ? (
                            <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm text-[color:var(--text-muted)]">
                              You can open this story for context, tasks, comments, attachments, and activity, but only Product Owner or backlog managers can edit story fields during delivery.
                            </div>
                          ) : null}
                          <label className="space-y-2 text-sm font-medium">
                            <FormLabel required>Story title</FormLabel>
                            <input
                              className="input-field"
                              value={storyForm.title}
                              onChange={(event) =>
                                { setStoryForm((current) => ({ ...current, title: event.target.value })); }
                              }
                              placeholder="As an employee, I can apply for leave from mobile"
                              disabled={!composerCanEditStory}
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
                                disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                    disabled={!composerCanEditStory}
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
                                        {formatStoryActivityMessage(entry)}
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
                          <button
                            className="btn-primary min-w-40"
                            type="button"
                            disabled={pending || !composerCanEditStory}
                            onClick={submitStory}
                          >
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
                description="Scrum Master space for sprint lifecycle actions, with the team committing ready backlog items during planning."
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
                                <div className="space-y-2">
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
                                    {workspace.permissions.canPlanSprintScope && story.sprintId ? (
                                      <button className="btn-secondary" type="button" onClick={() => { removeStoryFromSprintAction(story.id); }}>
                                        Remove
                                      </button>
                                    ) : null}
                                  </div>
                                  {workspace.permissions.canPlanSprintScope && story.sprintId ? (
                                    <p className="text-xs text-[color:var(--text-muted)] lg:text-right">
                                      Sprint scope changes should reflect team planning decisions.
                                    </p>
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
                    Scrum Master permissions are required for sprint lifecycle actions. Project members can still move ready stories into sprint scope from the backlog during planning.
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
                ).map((story) => {
                  const storyTypeVisual = getStoryTypeVisual(story.storyType);
                  return (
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
                        <span
                          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-sm"
                          title={storyTypeVisual.label}
                          aria-label={storyTypeVisual.label}
                        >
                          {storyTypeVisual.icon}
                        </span>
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
                    {(workspace.permissions.canPlanSprintScope || (normalizedMode === 'backlog' && workspace.permissions.canManageBacklog)) && !story.sprintId ? (
                      <div className="space-y-2">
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
                        <p className="text-xs text-[color:var(--text-muted)]">
                          Sprint scope is committed during planning by the team.
                        </p>
                      </div>
                    ) : normalizedMode === 'backlog' && workspace.permissions.canManageBacklog ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <button className="btn-secondary" type="button" onClick={() => { editStory(story); }}>
                            Edit
                          </button>
                          <button className="btn-secondary" type="button" onClick={() => { estimateStory(story); }}>
                            Estimate
                          </button>
                          {story.sprintId && workspace.permissions.canPlanSprintScope ? (
                            <button className="btn-secondary" type="button" onClick={() => { removeStoryFromSprintAction(story.id); }}>
                              Remove from sprint
                            </button>
                          ) : null}
                        </div>
                        {story.sprintId && workspace.permissions.canPlanSprintScope ? (
                          <p className="text-xs text-[color:var(--text-muted)]">
                            Adjust sprint scope during planning when the team agrees.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
                })}
              </div>
            </SectionCard>
            ) : null}

            {normalizedMode === 'board' ? (
            <SectionCard
              title={`Story board / ${workspace.activeSprint?.name ?? 'Active sprint'} : ${String(activeSprintBoardStories.length)} stories`}
            >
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
                    <p className="text-sm text-[color:var(--text-muted)]">
                      Drag stories across columns or use the inline status selector. Click a story to open the story drawer.
                    </p>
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
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--border)] bg-white/80 px-4 py-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                          Matching tasks
                        </p>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-2xl font-semibold tracking-tight text-slate-900">
                            {filteredBoardTasks.length}
                          </span>
                          <span className="text-sm text-[color:var(--text-muted)]">tasks</span>
                        </div>
                      </div>
                      <span
                        className={
                          boardFilters.status === 'all'
                            ? 'status-pill-neutral'
                            : 'status-pill-brand'
                        }
                      >
                        {boardStatusFilterLabel}
                      </span>
                    </div>
                    <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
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
                    <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
                      <select
                        className="input-field xl:col-span-1"
                        value={boardFilters.status}
                        onChange={(event) =>
                          { setBoardFilters((current) => ({ ...current, status: event.target.value })); }
                        }
                      >
                        <option value="all">All statuses</option>
                        {boardTaskStatusFilterOptions.map((status) => (
                          <option key={status} value={status}>
                            {labelize(status)}
                          </option>
                        ))}
                      </select>
                    </div>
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
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              Due: {task.dueDate ? formatDisplayDate(task.dueDate) : 'No due date'} / Original estimate: {task.originalEstimateHours ?? 0}h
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
                              <div>
                                <input
                                  className={`input-field ${timeLogInlineError ? '!border-red-500 !ring-1 !ring-red-200' : ''}`}
                                  value={timeLogForm.hours}
                                  onChange={(event) =>
                                    { setTimeLogInlineError(null);
                                      setTimeLogForm((current) => ({
                                      ...current,
                                      taskId: taskDetail.task.id,
                                      hours: event.target.value
                                    })); }
                                  }
                                  placeholder="Hours"
                                  inputMode="decimal"
                                  aria-invalid={Boolean(timeLogInlineError)}
                                  aria-describedby={timeLogInlineError ? 'task-time-log-hours-error' : undefined}
                                />
                                {timeLogInlineError ? (
                                  <p id="task-time-log-hours-error" className="mt-2 text-xs text-red-600">
                                    {timeLogInlineError}
                                  </p>
                                ) : null}
                              </div>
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

