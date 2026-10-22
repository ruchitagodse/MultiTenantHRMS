'use client';

import { TaskListItem, type TaskListItemTask } from '@/components/ess/work-management/task-list-item';

type Task = TaskListItemTask;
type Project = { id: string; projectCode: string; name: string };

type TaskQueueItemsProps = {
  tasks: Task[];
  selectedTaskId: string | null;
  isArchivedView: boolean;
  isBucketView: boolean;
  timeZone: string;
  projects: Project[];
  latestWorkLogDate: (task: Task) => string | null;
  getFriendlyDueDate: (date: string | null, timeZone: string, completionDate: string | null) => string;
  workedMinutesForSelectedDate: (task: Task) => number;
  getLatestReviewOutcome: (task: Task) => string | null;
  getRibbonStyles: (task: Task) => { borderClass: string; ribbonClass: string };
  getStatusClassName: (status: string) => string;
  getStatusText: (status: string) => string;
  onSelect: (taskId: string) => void;
};

export function TaskQueueItems({ tasks, selectedTaskId, isArchivedView, isBucketView, timeZone, projects, latestWorkLogDate, getFriendlyDueDate, workedMinutesForSelectedDate, getLatestReviewOutcome, getRibbonStyles, getStatusClassName, getStatusText, onSelect }: TaskQueueItemsProps) {
  return <>
    {tasks.map((task) => {
      const latestLogDate = latestWorkLogDate(task);
      const project = task.workspaceProjectId ? projects.find((item) => item.id === task.workspaceProjectId) : null;
      return <TaskListItem key={task.id} task={task} isSelected={selectedTaskId === task.id} isArchivedView={isArchivedView} isBucketView={isBucketView} friendlyDue={getFriendlyDueDate(task.dueDate, timeZone, task.status === 'completed' ? latestLogDate : task.completedAt)} isOverdue={Boolean(task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'completed')} displayedTimeMinutes={workedMinutesForSelectedDate(task)} latestReviewOutcome={getLatestReviewOutcome(task)} projectLabel={project ? project.projectCode + ' | ' + project.name : 'No project'} ribbonStyles={getRibbonStyles(task)} statusClassName={getStatusClassName(task.status)} statusText={getStatusText(task.status)} onSelect={onSelect} />;
    })}
  </>;
}
