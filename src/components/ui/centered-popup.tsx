'use client';

import { useEffect, useId, type ReactNode } from 'react';

export function CenteredPopup({
  open,
  title,
  onClose,
  children,
  dialogId
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  dialogId?: string;
}) {
  const generatedId = useId();
  const resolvedDialogId = dialogId ?? generatedId;

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center px-4 py-6">
      <button
        type="button"
        aria-label={`Close ${title}`}
        className="absolute inset-0 bg-slate-950/30"
        onClick={onClose}
      />
      <div
        id={resolvedDialogId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${resolvedDialogId}-title`}
        className="relative z-[91] w-full max-w-md rounded-2xl border border-[color:var(--border)] bg-white p-6 text-sm leading-6 text-[color:var(--text-muted)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${resolvedDialogId}-title`} className="text-lg font-semibold text-slate-900">
            {title}
          </h2>
          <button type="button" className="btn-secondary !px-3 !py-1.5 text-xs" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
