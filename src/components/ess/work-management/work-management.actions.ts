import { requestJson } from '@/components/ess/work-management/work-management.api';

export const updateCategory = (id: string, body: unknown) => requestJson(`/api/ess/work-management/categories/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const archiveCategory = (id: string) => requestJson(`/api/ess/work-management/categories/${id}`, { method: 'DELETE', body: JSON.stringify({}) });
export const createTask = <T = unknown>(body: unknown) => requestJson<T>('/api/ess/work-management/tasks', { method: 'POST', body: JSON.stringify(body) });
export const updateTask = (id: string, body: unknown) => requestJson(`/api/ess/work-management/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const archiveTaskRequest = (id: string) => requestJson(`/api/ess/work-management/tasks/${id}`, { method: 'DELETE', body: JSON.stringify({ id }) });
export const updateTaskStatus = (id: string, body: unknown) => requestJson(`/api/ess/work-management/tasks/${id}/status`, { method: 'POST', body: JSON.stringify(body) });
export const createTimeLog = (taskId: string, body: unknown) => requestJson(`/api/ess/work-management/tasks/${taskId}/time-logs`, { method: 'POST', body: JSON.stringify(body) });
export const updateTimeLog = (taskId: string, logId: string, body: unknown) => requestJson(`/api/ess/work-management/tasks/${taskId}/time-logs/${logId}`, { method: 'PATCH', body: JSON.stringify(body) });
export const deleteTimeLogRequest = (taskId: string, logId: string) => requestJson(`/api/ess/work-management/tasks/${taskId}/time-logs/${logId}`, { method: 'DELETE' });
export const reassignTask = (taskId: string, employeeId: string) => requestJson(`/api/ess/work-management/tasks/${taskId}/reassign`, { method: 'POST', body: JSON.stringify({ assigneeEmployeeId: employeeId }) });
export const submitTaskReview = (taskId: string, reviewerEmployeeId: string, submissionNote: string) => requestJson(`/api/ess/work-management/tasks/${taskId}/reviews`, { method: 'POST', body: JSON.stringify({ reviewerEmployeeId, submissionNote }) });
export const completeTask = (taskId: string, body: unknown) => requestJson(`/api/ess/work-management/tasks/${taskId}/complete`, { method: 'POST', body: JSON.stringify(body) });
export const postReviewCommentRequest = (taskId: string, reviewId: string, body: string) => requestJson(`/api/ess/work-management/tasks/${taskId}/${reviewId}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
export const decideReviewRequest = (taskId: string, reviewId: string, action: string, decisionNote: string | null) => requestJson(`/api/ess/work-management/tasks/${taskId}/${reviewId}/${action}`, { method: 'POST', body: JSON.stringify({ decisionNote }) });
