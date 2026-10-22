'use client';

import type { ReactNode } from 'react';
import { WorkManagementModal } from '@/components/ess/work-management/work-management-modal';

type TaskDetailContainerProps = {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
};

export function TaskDetailContainer({ title, description, onClose, children }: TaskDetailContainerProps) {
  return (
    <WorkManagementModal title={title} description={description} onClose={onClose}>
      <div className="space-y-6">{children}</div>
    </WorkManagementModal>
  );
}
