'use client';

import {
  archiveCategory as archiveCategoryRequest,
  archiveTaskRequest,
  createTimeLog,
  decideReviewRequest,
  deleteTimeLogRequest,
  postReviewCommentRequest,
  reassignTask as reassignTaskRequest,
  submitTaskReview,
  updateTaskStatus,
  updateTimeLog,
} from '@/components/ess/work-management/work-management.actions';

type MutationRunner = (operation: () => Promise<unknown>, options: { errorMessage: string }) => Promise<unknown | undefined>;

type MutationCallbacks = {
  runMutation: MutationRunner;
  loadWorkspace: (force?: boolean) => Promise<void>;
  loadTaskDetail: (taskId: string, openModal?: boolean) => Promise<void>;
  selectedTaskId: string | null;
  setTaskDetailOpen: (open: boolean) => void;
  setTaskDetail: (detail: null) => void;
  setSelectedTaskId: (id: string | null) => void;
};

export function useWorkManagementMutations({ runMutation, loadWorkspace, loadTaskDetail, selectedTaskId, setTaskDetailOpen, setTaskDetail, setSelectedTaskId }: MutationCallbacks) {
  const archiveCategory = async (categoryId: string) => {
    const result = await runMutation(() => archiveCategoryRequest(categoryId), { errorMessage: 'Unable to archive category' });
    if (result !== undefined) await loadWorkspace();
  };

  const archiveTask = async (taskId: string) => {
    if (!window.confirm('Are you sure you want to remove/archive this task?')) return;
    const result = await runMutation(() => archiveTaskRequest(taskId), { errorMessage: 'Unable to archive task' });
    if (result === undefined) return;
    if (selectedTaskId === taskId) { setTaskDetailOpen(false); setTaskDetail(null); setSelectedTaskId(null); }
    await loadWorkspace();
  };

  const updateStatus = async (taskId: string, status: string, payload: Record<string, unknown> = {}) => {
    const result = await runMutation(() => updateTaskStatus(taskId, { status, ...payload }), { errorMessage: 'Unable to update status' });
    if (result === undefined) return false;
    await loadWorkspace();
    if (selectedTaskId === taskId) await loadTaskDetail(taskId, false);
    return true;
  };

  const saveTimeLog = async (taskId: string, timeLogId: string | null, payload: { logDate: string; minutesSpent: number; notes: string }) => {
    const result = await runMutation(() => timeLogId ? updateTimeLog(taskId, timeLogId, payload) : createTimeLog(taskId, payload), { errorMessage: timeLogId ? 'Unable to update time log' : 'Unable to log time' });
    if (result === undefined) return false;
    await loadWorkspace();
    await loadTaskDetail(taskId);
    return true;
  };

  const deleteTimeLog = async (taskId: string, timeLogId: string) => {
    if (!window.confirm('Delete this work log entry?')) return false;
    const result = await runMutation(() => deleteTimeLogRequest(taskId, timeLogId), { errorMessage: 'Unable to delete time log' });
    if (result === undefined) return false;
    await loadWorkspace();
    await loadTaskDetail(taskId);
    return true;
  };

  const reassignTask = async (taskId: string, employeeId: string) => {
    const result = await runMutation(() => reassignTaskRequest(taskId, employeeId), { errorMessage: 'Unable to reassign task' });
    if (result === undefined) return false;
    await loadWorkspace();
    if (selectedTaskId === taskId) await loadTaskDetail(taskId, false);
    return true;
  };

  const submitReview = async (taskId: string, reviewerId: string, note: string) => {
    const result = await runMutation(() => submitTaskReview(taskId, reviewerId, note), { errorMessage: 'Unable to send task for review' });
    if (result === undefined) return false;
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
    return true;
  };

  const postReviewComment = async (taskId: string, reviewId: string, body: string) => {
    const result = await runMutation(() => postReviewCommentRequest(taskId, reviewId, body), { errorMessage: 'Unable to post review comment' });
    if (result === undefined) return false;
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
    return true;
  };

  const decideReview = async (taskId: string, reviewId: string, action: 'approve' | 'request-changes', note: string | null) => {
    const result = await runMutation(() => decideReviewRequest(taskId, reviewId, action, note), { errorMessage: 'Unable to update review' });
    if (result === undefined) return false;
    await Promise.all([loadTaskDetail(taskId, false), loadWorkspace()]);
    return true;
  };

  return { archiveCategory, archiveTask, updateStatus, saveTimeLog, deleteTimeLog, reassignTask, submitReview, postReviewComment, decideReview };
}
