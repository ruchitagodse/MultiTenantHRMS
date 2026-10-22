'use client';

import { useState } from 'react';

type WorkManagementUiStateOptions<TTask, TCategory, TTimeLog> = { today: string };

export function useWorkManagementUiState<TTask, TCategory, TTimeLog>({ today }: WorkManagementUiStateOptions<TTask, TCategory, TTimeLog>) {
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskCloseConfirmationOpen, setTaskCloseConfirmationOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [timeLogModalOpen, setTimeLogModalOpen] = useState(false);
  const [reassignModalOpen, setReassignModalOpen] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [completionLogDate, setCompletionLogDate] = useState(today);
  const [completionTimeMinutes, setCompletionTimeMinutes] = useState('60');
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionTask, setCompletionTask] = useState<TTask | null>(null);
  const [bucketStartTask, setBucketStartTask] = useState<TTask | null>(null);
  const [bucketStartCategoryId, setBucketStartCategoryId] = useState('');
  const [editingCategory, setEditingCategory] = useState<TCategory | null>(null);
  const [editingTask, setEditingTask] = useState<TTask | null>(null);
  const [editingTimeLogId, setEditingTimeLogId] = useState<string | null>(null);
  const [viewingTimeLog, setViewingTimeLog] = useState<TTimeLog | null>(null);
  const [activeKebabTaskId, setActiveKebabTaskId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [loadingMoreTasks, setLoadingMoreTasks] = useState(false);

  return { categoryModalOpen, setCategoryModalOpen, taskModalOpen, setTaskModalOpen, taskCloseConfirmationOpen, setTaskCloseConfirmationOpen, statusModalOpen, setStatusModalOpen, holdModalOpen, setHoldModalOpen, timeLogModalOpen, setTimeLogModalOpen, reassignModalOpen, setReassignModalOpen, completionModalOpen, setCompletionModalOpen, completionLogDate, setCompletionLogDate, completionTimeMinutes, setCompletionTimeMinutes, completionNotes, setCompletionNotes, completionTask, setCompletionTask, bucketStartTask, setBucketStartTask, bucketStartCategoryId, setBucketStartCategoryId, editingCategory, setEditingCategory, editingTask, setEditingTask, editingTimeLogId, setEditingTimeLogId, viewingTimeLog, setViewingTimeLog, activeKebabTaskId, setActiveKebabTaskId, showFilters, setShowFilters, reviewModalOpen, setReviewModalOpen, loadingMoreTasks, setLoadingMoreTasks };
}
