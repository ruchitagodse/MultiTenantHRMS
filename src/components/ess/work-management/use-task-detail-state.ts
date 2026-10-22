'use client';

import { useState } from 'react';

export function useTaskDetailState<T>() {
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<T | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [taskDetailOpen, setTaskDetailOpen] = useState(false);

  return {
    selectedTaskId,
    setSelectedTaskId,
    taskDetail,
    setTaskDetail,
    taskDetailLoading,
    setTaskDetailLoading,
    taskDetailOpen,
    setTaskDetailOpen,
  };
}
